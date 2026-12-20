"""Andaaz Se - single Lambda behind a Function URL.

POST JSON {"action": ...}
  upload_url {title, cook?, ext, contentType} -> {id, url}
  start      {id}                             -> {id, status}
  status     {id}                             -> {id, status, item?, error?}
  list                                        -> {items: [...]}
  get        {id}                             -> {item}
  dish_info  {slug, name, state}              -> {dish}            (Bedrock, cached in DynamoDB)
  speak      {text, lang: hi|en}              -> {audio (base64 mp3)}  (Amazon Polly, Kajal)
  translate  {id | slug, target}              -> {recipe}          (Amazon Translate, cached)
  listen     {id | slug, lang}                -> hi/en: {mode: audio, url} (Translate -> Polly Kajal, MP3 cached in S3)
                                                 bn/ta/mr/pa: {mode: text, lines} (spoken by the browser)
  share      {recipe_id, name, state, city?, note?} -> {post}
  feed       {state?}                         -> {items}
  post       {id}                             -> {post, comments}
  comment    {post_id, name, text}            -> {comment}
  react      {post_id}                        -> {tried_count}
  media_upload_url {id, kind: cover|video, ext, size} -> {url, contentType}  (presigned PUT to cover/{id}.* or video/{id}.*)
  media_set  {id, kind, ext} | {id, kind: video, youtube} -> {item}     (verifies the upload, saves it on the recipe)
  media_remove {id, kind}                     -> {item}
"""
import base64
import json
import logging
import os
import re
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

import auth
import fallback
from fallback import FallbackError

log = logging.getLogger()
log.setLevel(logging.INFO)

REGION = os.environ.get("AWS_REGION", "ap-south-1")
BUCKET = os.environ["BUCKET_NAME"]
TABLE = os.environ["TABLE_NAME"]
COMMUNITY_TABLE = os.environ.get("COMMUNITY_TABLE", "AndaazSeCommunity")
MODEL_ID = os.environ.get("MODEL_ID", "apac.amazon.nova-lite-v1:0")

s3 = boto3.client(
    "s3",
    region_name=REGION,
    endpoint_url=f"https://s3.{REGION}.amazonaws.com",
    config=Config(signature_version="s3v4", s3={"addressing_style": "virtual"}),
)
transcribe = boto3.client("transcribe", region_name=REGION)
bedrock = boto3.client(
    "bedrock-runtime", region_name=REGION, config=Config(read_timeout=50, retries={"max_attempts": 2})
)
_ddb = boto3.resource("dynamodb", region_name=REGION)
table = _ddb.Table(TABLE)
community = _ddb.Table(COMMUNITY_TABLE)
polly = boto3.client("polly", region_name=REGION)
translate_client = boto3.client("translate", region_name=REGION)
cognito_idp = boto3.client("cognito-idp", region_name=REGION)

ALLOWED_EXT = {
    "webm": "webm", "mp4": "mp4", "m4a": "m4a", "mp3": "mp3",
    "wav": "wav", "ogg": "ogg", "flac": "flac", "amr": "amr",
}
WRITING_STALE_SECONDS = 90


# AWS AI services refuse calls on AWS Free-plan accounts. Remember that per container,
# so we go straight to the free fallback instead of paying the failed round-trip every time.
BLOCKED_CODES = {"SubscriptionRequiredException", "AccessDeniedException", "ValidationException",
                 "UnrecognizedClientException", "OptInRequired", "ResourceNotFoundException"}
_blocked_until = {}


def aws_blocked(service):
    return _blocked_until.get(service, 0) > time.time()


def mark_blocked(service, err):
    code = err.response["Error"]["Code"] if isinstance(err, ClientError) else ""
    if code in BLOCKED_CODES:
        _blocked_until[service] = time.time() + 600
        log.warning("%s unavailable (%s); using free fallback", service, code)
        return True
    return False


class ApiError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


# ---------------------------------------------------------------- helpers
def _json_default(o):
    if isinstance(o, Decimal):
        return int(o) if o == o.to_integral_value() else float(o)
    raise TypeError(f"Not serializable: {type(o)}")


def respond(status, body):
    return {
        "statusCode": status,
        "headers": {"content-type": "application/json"},
        "body": json.dumps(body, default=_json_default, ensure_ascii=False),
    }


def to_dynamo(obj):
    """Floats are not allowed in DynamoDB - round-trip through Decimal."""
    return json.loads(json.dumps(obj), parse_float=Decimal)


def now_ms():
    return int(time.time() * 1000)


def require_id(body):
    rid = str(body.get("id") or "").strip()
    if not re.fullmatch(r"[a-f0-9]{32}", rid):
        raise ApiError("A valid recipe id is required.")
    return rid


def current_user(body):
    """The verified Cognito username for this request, or None for a guest."""
    claims = body.get("_auth")
    return claims["cognito:username"] if claims else None


def require_user(body):
    user = current_user(body)
    if not user:
        raise ApiError(body.get("_auth_error") or "Please log in to do that.", 401)
    return user


def require_recipe_owner(body, item):
    """Recipes recorded while logged in can only be changed by their owner. Older guest recipes stay open."""
    owner = item.get("owner")
    if owner and owner != current_user(body):
        raise ApiError("Only the cook who added this recipe can change it.", 403)


def load_item(rid):
    item = table.get_item(Key={"id": rid}).get("Item")
    if not item:
        raise ApiError("Recipe not found. It may have been removed.", 404)
    return item


def signed_get(key, expires=3600):
    try:
        return s3.generate_presigned_url("get_object", Params={"Bucket": BUCKET, "Key": key}, ExpiresIn=expires)
    except ClientError:
        return None


def public_item(item):
    hidden = ("audio_key", "translations", "cover_key", "video_key")
    out = {k: v for k, v in item.items() if k not in hidden}
    for key_field, url_field in (("audio_key", "audio_url"), ("cover_key", "cover_url"), ("video_key", "video_url")):
        if item.get(key_field):
            url = signed_get(item[key_field], 4 * 3600 if key_field == "video_key" else 3600)
            if url:
                out[url_field] = url
    return out


# ---------------------------------------------------------------- actions
def action_upload_url(body):
    title = str(body.get("title") or "").strip()[:120]
    cook = str(body.get("cook") or "").strip()[:80]
    ext = str(body.get("ext") or "webm").lower().lstrip(".")
    content_type = str(body.get("contentType") or "").strip()[:100]
    if not title:
        raise ApiError("Please give the dish a name first.")
    if ext not in ALLOWED_EXT:
        raise ApiError(f"Unsupported audio type '.{ext}'. Use webm, mp4, m4a, mp3, wav, ogg or flac.")
    if not content_type:
        content_type = f"audio/{ext}"

    rid = uuid.uuid4().hex
    key = f"audio/{rid}.{ext}"
    url = s3.generate_presigned_url(
        "put_object",
        Params={"Bucket": BUCKET, "Key": key, "ContentType": content_type},
        ExpiresIn=900,
    )
    new_item = {
        "id": rid, "title": title, "cook": cook, "status": "UPLOADING",
        "audio_key": key, "ext": ext, "created_at": now_ms(),
    }
    if current_user(body):
        new_item["owner"] = current_user(body)
    table.put_item(Item=new_item)
    return {"id": rid, "url": url, "contentType": content_type}


def action_start(body):
    rid = require_id(body)
    item = load_item(rid)
    if item["status"] not in ("UPLOADING", "FAILED"):
        return {"id": rid, "status": item["status"]}

    try:
        s3.head_object(Bucket=BUCKET, Key=item["audio_key"])
    except ClientError:
        raise ApiError("We couldn't find the uploaded audio. Please try uploading again.")

    job = f"andaaz-{rid}"
    params = {
        "TranscriptionJobName": job,
        "Media": {"MediaFileUri": f"s3://{BUCKET}/{item['audio_key']}"},
        "IdentifyLanguage": True,
        "LanguageOptions": ["hi-IN", "en-IN"],
        "OutputBucketName": BUCKET,
        "OutputKey": f"transcripts/{rid}.json",
    }
    fmt = ALLOWED_EXT.get(item.get("ext", ""))
    if fmt:
        params["MediaFormat"] = fmt
    transcriber = "transcribe"
    try:
        if aws_blocked("transcribe"):
            raise ClientError({"Error": {"Code": "SubscriptionRequiredException", "Message": "cached"}}, "StartTranscriptionJob")
        transcribe.start_transcription_job(**params)
    except ClientError as e:
        code = e.response["Error"]["Code"]
        if code == "ConflictException":  # job already exists -> fine
            pass
        elif mark_blocked("transcribe", e) and fallback.gemini_enabled():
            transcriber = "gemini"
        else:
            log.exception("start_transcription_job failed")
            raise ApiError("Speech-to-text could not start. Please try again.", 502)

    table.update_item(
        Key={"id": rid},
        UpdateExpression="SET #s = :s, job_name = :j, error_message = :e, transcriber = :t",
        ExpressionAttributeNames={"#s": "status"},
        ExpressionAttributeValues={":s": "TRANSCRIBING", ":j": job, ":e": "", ":t": transcriber},
    )
    return {"id": rid, "status": "TRANSCRIBING"}


MIME = {"webm": "audio/webm", "mp4": "audio/mp4", "m4a": "audio/mp4", "mp3": "audio/mp3", "wav": "audio/wav",
        "ogg": "audio/ogg", "flac": "audio/flac", "amr": "audio/amr"}


def transcribe_with_gemini(rid, item):
    """Fallback speech-to-text: send the audio from S3 to Gemini (free tier)."""
    stale = now_ms() - 120_000
    try:
        table.update_item(
            Key={"id": rid},
            UpdateExpression="SET stt_started = :n",
            ConditionExpression="#s = :tr AND (attribute_not_exists(stt_started) OR stt_started < :stale)",
            ExpressionAttributeNames={"#s": "status"},
            ExpressionAttributeValues={":n": now_ms(), ":tr": "TRANSCRIBING", ":stale": stale},
        )
    except ClientError as e:
        if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
            return {"id": rid, "status": "TRANSCRIBING"}
        raise
    obj = s3.get_object(Bucket=BUCKET, Key=item["audio_key"])
    audio = obj["Body"].read()
    if len(audio) > 19 * 1024 * 1024:
        msg = "This recording is too long for the free transcriber. Please keep it under about 15 minutes."
        mark_failed(rid, msg)
        return {"id": rid, "status": "FAILED", "error": msg}
    try:
        transcript = fallback.gemini_transcribe(audio, MIME.get(item.get("ext", ""), "audio/webm"))
    except FallbackError:
        log.exception("Gemini transcription failed")
        table.update_item(Key={"id": rid}, UpdateExpression="REMOVE stt_started")
        return {"id": rid, "status": "TRANSCRIBING"}
    if len(transcript) < 15:
        msg = "The recording was too short or silent. Please describe the recipe in a bit more detail."
        mark_failed(rid, msg)
        return {"id": rid, "status": "FAILED", "error": msg}
    lang = "hi-IN" if fallback_is_hindi(transcript) else "en-IN"
    table.update_item(
        Key={"id": rid},
        UpdateExpression="SET #s = :s, transcript = :t, #lang = :l",
        ExpressionAttributeNames={"#s": "status", "#lang": "language"},
        ExpressionAttributeValues={":s": "TRANSCRIBED", ":t": transcript, ":l": lang},
    )
    return {"id": rid, "status": "WRITING"}


def fallback_is_hindi(text):
    dev = len(re.findall(r"[\u0900-\u097F]", text))
    return dev > len(text) * 0.2


def mark_failed(rid, message):
    table.update_item(
        Key={"id": rid},
        UpdateExpression="SET #s = :s, error_message = :e",
        ExpressionAttributeNames={"#s": "status"},
        ExpressionAttributeValues={":s": "FAILED", ":e": message},
    )


def action_status(body):
    rid = require_id(body)
    item = load_item(rid)
    st = item["status"]

    if st == "DONE":
        return {"id": rid, "status": "DONE", "item": public_item(item)}
    if st == "FAILED":
        return {"id": rid, "status": "FAILED", "error": item.get("error_message") or "Something went wrong."}
    if st == "UPLOADING":
        return {"id": rid, "status": "UPLOADING"}

    if st == "TRANSCRIBING" and item.get("transcriber") == "gemini":
        return transcribe_with_gemini(rid, item)

    if st == "TRANSCRIBING":
        job = transcribe.get_transcription_job(TranscriptionJobName=f"andaaz-{rid}")["TranscriptionJob"]
        js = job["TranscriptionJobStatus"]
        if js == "FAILED":
            reason = job.get("FailureReason", "")
            log.warning("Transcribe failed for %s: %s", rid, reason)
            msg = "We couldn't understand this recording. Try a clearer recording of at least a few seconds."
            mark_failed(rid, msg)
            return {"id": rid, "status": "FAILED", "error": msg}
        if js != "COMPLETED":
            return {"id": rid, "status": "TRANSCRIBING"}

        obj = s3.get_object(Bucket=BUCKET, Key=f"transcripts/{rid}.json")
        data = json.loads(obj["Body"].read())
        transcript = " ".join(t.get("transcript", "") for t in data["results"].get("transcripts", [])).strip()
        if len(transcript) < 15:
            msg = "The recording was too short or silent. Please describe the recipe in a bit more detail."
            mark_failed(rid, msg)
            return {"id": rid, "status": "FAILED", "error": msg}
        table.update_item(
            Key={"id": rid},
            UpdateExpression="SET #s = :s, transcript = :t, #lang = :l",
            ExpressionAttributeNames={"#s": "status", "#lang": "language"},
            ExpressionAttributeValues={
                ":s": "TRANSCRIBED", ":t": transcript, ":l": job.get("LanguageCode", ""),
            },
        )
        # Return now so the UI can show the "Writing recipe" stage; the next poll runs Bedrock.
        return {"id": rid, "status": "WRITING"}

    if st in ("TRANSCRIBED", "WRITING"):
        return write_recipe(rid, item)

    return {"id": rid, "status": st}


# ---------------------------------------------------------------- Bedrock
SYSTEM_PROMPT = """You are "Andaaz Se", a careful Indian home-cooking archivist.
You receive a transcript of a family elder explaining a recipe out loud, in Hindi, English or Hinglish.
The speaker uses vague amounts like "andaaz se", "thoda", "ek mutthi", "chutki bhar", "ek katori".
Turn it into a clean, faithful recipe in English (Indian kitchen terms are fine).

Rules:
- Use only what the speaker said. Do not invent ingredients or steps; you may add obvious implied basics (e.g. water) only if clearly needed.
- For every ingredient, estimate a practical metric/household quantity (e.g. "1 tsp (~5 g)", "2 tbsp", "500 g", "1 cup (240 ml)") for the stated servings.
- "original_phrase" keeps the speaker's own words for the amount, transliterated in Roman script (e.g. "andaaz se", "thoda sa", "ek mutthi"). Use "" if they gave none.
- "title_hindi" is the dish name in Devanagari.
- "servings" is a short string like "4 people"; "total_time" a short string like "45 min".
- "steps": clear, numbered-in-order imperative sentences (no numbers in the text).
- "tips": the elder's secrets, warnings and wisdom (2-5 short items).
- "story": ONE warm line capturing the spirit of the recipe or the person, under 25 words.

Respond with ONLY a JSON object, no markdown, no commentary, exactly this shape:
{"title": "", "title_hindi": "", "servings": "", "total_time": "",
 "ingredients": [{"name": "", "quantity": "", "original_phrase": ""}],
 "steps": [""], "tips": [""], "story": ""}"""


def parse_recipe(text):
    start, end = text.find("{"), text.rfind("}")
    if start == -1 or end <= start:
        raise ValueError("No JSON object in model output")
    raw = text[start:end + 1]
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        # Common slips: trailing commas, smart quotes
        cleaned = re.sub(r",\s*([}\]])", r"\1", raw).replace("\u201c", '"').replace("\u201d", '"')
        data = json.loads(cleaned)
    if not isinstance(data, dict):
        raise ValueError("Model output is not an object")

    def s(v, n=400):
        return str(v if v is not None else "").strip()[:n]

    ingredients = []
    for ing in data.get("ingredients") or []:
        if isinstance(ing, dict) and s(ing.get("name")):
            ingredients.append({
                "name": s(ing.get("name"), 120),
                "quantity": s(ing.get("quantity"), 80),
                "original_phrase": s(ing.get("original_phrase"), 120),
            })
        elif isinstance(ing, str) and ing.strip():
            ingredients.append({"name": s(ing, 120), "quantity": "", "original_phrase": ""})
    steps = [s(x, 600) for x in (data.get("steps") or []) if s(x)]
    if not ingredients or not steps:
        raise ValueError("Recipe is missing ingredients or steps")
    return {
        "title": s(data.get("title"), 120),
        "title_hindi": s(data.get("title_hindi"), 120),
        "servings": s(data.get("servings"), 40),
        "total_time": s(data.get("total_time"), 40),
        "ingredients": ingredients,
        "steps": steps,
        "tips": [s(x, 300) for x in (data.get("tips") or []) if s(x)],
        "story": s(data.get("story"), 300),
    }


def ai_text(system, user, max_tokens=2500, temperature=0.3):
    """Amazon Bedrock first; Google Gemini (free tier) if Bedrock refuses. Returns (text, engine)."""
    if not aws_blocked("bedrock"):
        try:
            return bedrock_text(system, user, max_tokens, temperature), "bedrock"
        except ClientError as e:
            if not (mark_blocked("bedrock", e) and fallback.gemini_enabled()):
                raise
    if not fallback.gemini_enabled():
        raise ApiError("The AI model isn't available for this AWS account yet (Bedrock access).", 503)
    return fallback.gemini_generate([{"text": user}], system=system, max_tokens=max(max_tokens, 4096), temperature=temperature), "gemini"


def call_bedrock(title, cook, transcript):
    user = (
        f"Dish name given by the family: {title}\n"
        f"Who is cooking: {cook or 'a family elder'}\n\n"
        f"Transcript:\n\"\"\"\n{transcript[:12000]}\n\"\"\""
    )
    last_err = None
    for attempt in range(2):
        text, engine = ai_text(SYSTEM_PROMPT, user, 2500, 0.3 if attempt == 0 else 0.1)
        try:
            return parse_recipe(text), engine
        except (ValueError, json.JSONDecodeError) as e:
            last_err = e
            log.warning("Could not parse model output (attempt %d): %s | %s", attempt + 1, e, text[:500])
    raise ValueError(f"Model returned an unreadable recipe: {last_err}")


def write_recipe(rid, item):
    # Claim the work so two overlapping polls don't both call Bedrock.
    stale_before = now_ms() - WRITING_STALE_SECONDS * 1000
    try:
        table.update_item(
            Key={"id": rid},
            UpdateExpression="SET #s = :w, writing_started = :now",
            ConditionExpression="#s = :t OR (#s = :w AND writing_started < :stale)",
            ExpressionAttributeNames={"#s": "status"},
            ExpressionAttributeValues={":w": "WRITING", ":t": "TRANSCRIBED", ":now": now_ms(), ":stale": stale_before},
        )
    except ClientError as e:
        if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
            return {"id": rid, "status": "WRITING"}
        raise

    try:
        recipe, engine = call_bedrock(item.get("title", ""), item.get("cook", ""), item.get("transcript", ""))
    except ApiError as e:
        mark_failed(rid, str(e))
        return {"id": rid, "status": "FAILED", "error": str(e)}
    except ClientError as e:
        code = e.response["Error"]["Code"]
        log.exception("Bedrock error %s", code)
        if code == "AccessDeniedException":
            msg = "The AI model isn't enabled for this AWS account yet (Bedrock model access)."
        elif code == "ThrottlingException":
            # Let the next poll retry
            table.update_item(
                Key={"id": rid}, UpdateExpression="SET #s = :t",
                ExpressionAttributeNames={"#s": "status"}, ExpressionAttributeValues={":t": "TRANSCRIBED"},
            )
            return {"id": rid, "status": "WRITING"}
        else:
            msg = "The AI chef had trouble writing this recipe. Please try again."
        mark_failed(rid, msg)
        return {"id": rid, "status": "FAILED", "error": msg}
    except Exception:
        log.exception("Recipe generation failed")
        msg = "The AI chef couldn't turn this recording into a recipe. Try describing ingredients and steps more clearly."
        mark_failed(rid, msg)
        return {"id": rid, "status": "FAILED", "error": msg}

    # Keep the family's own dish name as the main title if they gave one.
    if item.get("title"):
        recipe["title"] = item["title"]
    updated = table.update_item(
        Key={"id": rid},
        UpdateExpression="SET #s = :d, recipe = :r, completed_at = :c, error_message = :e, ai_engine = :g",
        ExpressionAttributeNames={"#s": "status"},
        ExpressionAttributeValues={":d": "DONE", ":r": to_dynamo(recipe), ":c": now_ms(), ":e": "", ":g": engine},
        ReturnValues="ALL_NEW",
    )["Attributes"]
    return {"id": rid, "status": "DONE", "item": public_item(updated)}


# ---------------------------------------------------------------- list / get
def action_list(_body):
    items, kwargs = [], {
        "FilterExpression": "#s = :d",
        "ExpressionAttributeNames": {"#s": "status"},
        "ExpressionAttributeValues": {":d": "DONE"},
    }
    while True:
        page = table.scan(**kwargs)
        items.extend(page.get("Items", []))
        if "LastEvaluatedKey" not in page:
            break
        kwargs["ExclusiveStartKey"] = page["LastEvaluatedKey"]
    items.sort(key=lambda x: x.get("completed_at") or x.get("created_at") or 0, reverse=True)
    out = []
    for it in items:
        r = it.get("recipe") or {}
        out.append({
            "id": it["id"], "title": it.get("title") or r.get("title"), "cook": it.get("cook", ""),
            "created_at": it.get("created_at"), "completed_at": it.get("completed_at"),
            "title_hindi": r.get("title_hindi", ""), "servings": r.get("servings", ""),
            "total_time": r.get("total_time", ""), "story": r.get("story", ""),
            "ingredient_count": len(r.get("ingredients") or []),
            "cover_url": signed_get(it["cover_key"]) if it.get("cover_key") else None,
            "has_video": bool(it.get("video_key") or it.get("youtube_id")),
        })
    return {"items": out}


def action_get(body):
    rid = require_id(body)
    item = load_item(rid)
    return {"item": public_item(item)}


# ---------------------------------------------------------------- optional cover photo / video
# Both are optional and can be added at creation time or any time later.
# Flow: media_upload_url -> browser PUTs the file straight to S3 -> media_set (verifies + saves).
MEDIA = {
    "cover": {"ext": {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp"},
              "max": 8 * 1024 * 1024, "field": "cover_key", "label": "photo"},
    "video": {"ext": {"mp4": "video/mp4", "webm": "video/webm"},
              "max": 100 * 1024 * 1024, "field": "video_key", "label": "video"},
}
YOUTUBE_RE = re.compile(
    r"^(?:https?://)?(?:www\.|m\.|music\.)?(?:youtube\.com/(?:watch\?(?:.*&)?v=|shorts/|embed/|live/|v/)"
    r"|youtube-nocookie\.com/embed/|youtu\.be/)([A-Za-z0-9_-]{11})(?:[?&#/].*)?$"
)


def media_spec(body):
    kind = str(body.get("kind") or "").strip()
    if kind not in MEDIA:
        raise ApiError("kind must be 'cover' or 'video'.")
    spec = MEDIA[kind]
    ext = str(body.get("ext") or "").lower().lstrip(".")
    if ext not in spec["ext"]:
        names = ", ".join(sorted({e.upper() for e in spec["ext"] if e != "jpeg"}))
        raise ApiError(f"Unsupported {spec['label']} type '.{ext}'. Use {names}.")
    return kind, spec, ext


def youtube_id(url):
    m = YOUTUBE_RE.match(str(url or "").strip())
    return m.group(1) if m else None


def delete_quietly(key):
    try:
        s3.delete_object(Bucket=BUCKET, Key=key)
    except ClientError:
        log.warning("could not delete %s", key)


def action_media_upload_url(body):
    rid = require_id(body)
    kind, spec, ext = media_spec(body)
    size = int(body.get("size") or 0)
    if size <= 0:
        raise ApiError("File size is required.")
    if size > spec["max"]:
        raise ApiError(f"That {spec['label']} is over {spec['max'] // (1024 * 1024)} MB. Please pick a smaller one.")
    require_recipe_owner(body, load_item(rid))
    content_type = spec["ext"][ext]
    url = s3.generate_presigned_url(
        "put_object",
        Params={"Bucket": BUCKET, "Key": f"{kind}/{rid}.{ext}", "ContentType": content_type},
        ExpiresIn=1800,
    )
    return {"url": url, "contentType": content_type}


def action_media_set(body):
    """Attach an uploaded cover/video (kind+ext), or a YouTube link (kind=video, youtube=url)."""
    rid = require_id(body)
    item = load_item(rid)
    require_recipe_owner(body, item)
    if str(body.get("kind") or "") == "video" and body.get("youtube"):
        yt = youtube_id(body["youtube"])
        if not yt:
            raise ApiError("That doesn't look like a YouTube link. Paste a youtube.com or youtu.be link.")
        if item.get("video_key"):
            delete_quietly(item["video_key"])
        updated = table.update_item(
            Key={"id": rid}, UpdateExpression="SET youtube_id = :y REMOVE video_key",
            ExpressionAttributeValues={":y": yt}, ReturnValues="ALL_NEW",
        )["Attributes"]
        return {"item": public_item(updated)}

    kind, spec, ext = media_spec(body)
    key = f"{kind}/{rid}.{ext}"
    try:
        head = s3.head_object(Bucket=BUCKET, Key=key)
    except ClientError:
        raise ApiError(f"We couldn't find the uploaded {spec['label']}. Please upload it again.")
    if head.get("ContentLength", 0) > spec["max"]:
        delete_quietly(key)
        raise ApiError(f"That {spec['label']} is over {spec['max'] // (1024 * 1024)} MB. Please pick a smaller one.")
    old = item.get(spec["field"])
    if old and old != key:
        delete_quietly(old)
    expr = f"SET {spec['field']} = :k, media_updated_at = :t" + (" REMOVE youtube_id" if kind == "video" else "")
    updated = table.update_item(
        Key={"id": rid}, UpdateExpression=expr,
        ExpressionAttributeValues={":k": key, ":t": now_ms()}, ReturnValues="ALL_NEW",
    )["Attributes"]
    return {"item": public_item(updated)}


def action_media_remove(body):
    rid = require_id(body)
    kind = str(body.get("kind") or "")
    if kind not in MEDIA:
        raise ApiError("kind must be 'cover' or 'video'.")
    item = load_item(rid)
    require_recipe_owner(body, item)
    field = MEDIA[kind]["field"]
    if item.get(field):
        delete_quietly(item[field])
    expr = f"REMOVE {field}" + (", youtube_id" if kind == "video" else "")
    updated = table.update_item(Key={"id": rid}, UpdateExpression=expr, ReturnValues="ALL_NEW")["Attributes"]
    return {"item": public_item(updated)}

# ---------------------------------------------------------------- shared helpers
def clean(v, n):
    return re.sub(r"\s+", " ", str(v if v is not None else "")).strip()[:n]


def bedrock_text(system, user, max_tokens=2500, temperature=0.3):
    resp = bedrock.converse(
        modelId=MODEL_ID,
        system=[{"text": system}],
        messages=[{"role": "user", "content": [{"text": user}]}],
        inferenceConfig={"maxTokens": max_tokens, "temperature": temperature},
    )
    return "".join(c.get("text", "") for c in resp["output"]["message"]["content"])


def bedrock_error_message(e):
    code = e.response["Error"]["Code"] if isinstance(e, ClientError) else ""
    if code in ("AccessDeniedException", "ValidationException"):
        return "The AI model isn't available for this AWS account yet (Bedrock access)."
    if code == "ThrottlingException":
        return "The AI chef is busy right now. Please try again in a few seconds."
    return "The AI chef couldn't write this right now. Please try again."


# ---------------------------------------------------------------- dish_info (Explore India)
DISH_PROMPT = """You are a warm Indian food historian and home cook.
Given a regional Indian dish and its state, respond with ONLY a JSON object:
{"story": "2-3 sentences on the dish's origin, when families make it (festivals/winter), and what makes it special",
 "recipe": {"title": "", "title_hindi": "dish name in Devanagari", "servings": "e.g. 4 people", "total_time": "e.g. 45 min",
   "ingredients": [{"name": "", "quantity": "metric/household amount", "original_phrase": ""}],
   "steps": ["clear imperative steps, no numbering"], "tips": ["2-4 home-cook tips"], "story": "one warm line"}}
Keep it authentic to the region, practical for a home kitchen, and in simple English. No markdown."""


def slugify(s):
    return re.sub(r"[^a-z0-9]+", "-", str(s).lower()).strip("-")[:80]


def action_dish_info(body):
    name = clean(body.get("name"), 80)
    state = clean(body.get("state"), 60)
    slug = slugify(body.get("slug") or name)
    if not name or not slug:
        raise ApiError("Which dish? Please pass a dish name.")
    key = {"pk": f"DISH#{slug}", "sk": "META"}
    cached = community.get_item(Key=key).get("Item")
    if cached:
        return {"dish": cached}

    last_err = None
    for attempt in range(2):
        try:
            text, engine = ai_text(DISH_PROMPT, f"Dish: {name}\nState/region: {state or 'India'}", 2200, 0.4 if attempt == 0 else 0.2)
        except ClientError as e:
            log.exception("Bedrock dish_info failed")
            raise ApiError(bedrock_error_message(e), 503)
        except FallbackError:
            log.exception("Gemini dish_info failed")
            raise ApiError("The AI chef is busy right now. Please try again in a few seconds.", 503)
        try:
            start, end = text.find("{"), text.rfind("}")
            data = json.loads(re.sub(r",\s*([}\]])", r"\1", text[start:end + 1]))
            recipe = parse_recipe(json.dumps(data.get("recipe") or {}))
            story = clean(data.get("story"), 700)
            break
        except Exception as e:  # noqa: BLE001
            last_err = e
            log.warning("dish_info parse failed (%s): %s", e, text[:400])
    else:
        raise ApiError(f"The AI chef couldn't describe {name} right now. Please try again.", 502)

    recipe["title"] = recipe.get("title") or name
    item = {**key, "slug": slug, "name": name, "state": state, "story": story,
            "recipe": to_dynamo(recipe), "created_at": now_ms(), "ai_engine": engine}
    community.put_item(Item=item)
    return {"dish": item}


# ---------------------------------------------------------------- speak (Polly)
DEVANAGARI = re.compile(r"[\u0900-\u097F]")


def translate_text(text, target, source="en"):
    """Amazon Translate first; MyMemory (free) then Gemini if Translate refuses."""
    if not text or not text.strip():
        return text
    if not aws_blocked("translate"):
        try:
            return translate_client.translate_text(
                Text=text[:9000], SourceLanguageCode=source, TargetLanguageCode=target
            )["TranslatedText"]
        except ClientError as e:
            if not mark_blocked("translate", e):
                raise
    try:
        return fallback.mymemory_translate(text[:3000], target, source)
    except FallbackError as e:
        log.warning("MyMemory failed: %s", e)
    if fallback.gemini_enabled():
        return fallback.gemini_translate_json({"t": text[:3000]}, target)["t"]
    raise ApiError("Translation is busy right now. Please try again shortly.", 503)


def action_speak(body):
    text = clean(body.get("text"), 1500)
    lang = "hi" if body.get("lang") == "hi" else "en"
    if not text:
        raise ApiError("Nothing to read aloud.")
    try:
        if lang == "hi" and not DEVANAGARI.search(text):
            text = translate_text(text, "hi")
        out = polly.synthesize_speech(
            Text=text, VoiceId="Kajal", Engine="neural", OutputFormat="mp3",
            LanguageCode="hi-IN" if lang == "hi" else "en-IN",
        )
        audio = out["AudioStream"].read()
    except (ClientError, FallbackError):
        log.exception("speak failed")
        raise ApiError("Couldn't read this step aloud right now.", 502)
    return {"audio": base64.b64encode(audio).decode(), "contentType": "audio/mpeg", "text": text}


# ---------------------------------------------------------------- translate (Amazon Translate)
LANGS = {"hi": "Hindi", "en": "English", "bn": "Bengali", "ta": "Tamil", "mr": "Marathi", "pa": "Punjabi"}


def translate_recipe(recipe, target):
    if aws_blocked("translate") and fallback.gemini_enabled():
        try:
            src = json.loads(json.dumps(recipe, default=_json_default))
            slim = {k: src.get(k) for k in ("title", "servings", "total_time", "story", "steps", "tips")}
            slim["ingredients"] = [{"name": i.get("name", ""), "quantity": i.get("quantity", "")} for i in src.get("ingredients", [])]
            tr = fallback.gemini_translate_json(slim, target)
            out = {**src, **{k: tr.get(k, src.get(k)) for k in ("title", "servings", "total_time", "story", "steps", "tips")}}
            out["ingredients"] = [
                {**orig, "name": (tr.get("ingredients") or [{}] * 999)[i].get("name", orig.get("name")),
                 "quantity": (tr.get("ingredients") or [{}] * 999)[i].get("quantity", orig.get("quantity"))}
                for i, orig in enumerate(src.get("ingredients", []))
            ]
            out["language"] = target
            return out
        except Exception:  # noqa: BLE001
            log.warning("Gemini whole-recipe translation failed; falling back per string", exc_info=True)
    jobs = []  # (setter, text)
    out = json.loads(json.dumps(recipe, default=_json_default))

    def add(container, key):
        if container.get(key):
            jobs.append((container, key, container[key]))

    for k in ("title", "servings", "total_time", "story"):
        add(out, k)
    for ing in out.get("ingredients", []):
        add(ing, "name")
        add(ing, "quantity")
    steps = out.get("steps", [])
    tips = out.get("tips", [])
    list_jobs = [(steps, i, t) for i, t in enumerate(steps)] + [(tips, i, t) for i, t in enumerate(tips)]
    all_jobs = jobs + list_jobs
    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(lambda j: translate_text(j[2], target), all_jobs))
    for (container, key, _), res in zip(all_jobs, results):
        container[key] = res
    out["language"] = target
    return out


def load_recipe_ref(body):
    """A family recipe ({id}) or an Explore dish ({slug}) -> (item, table, key, cache id)."""
    if body.get("slug"):
        slug = slugify(body["slug"])
        key = {"pk": f"DISH#{slug}", "sk": "META"}
        item = community.get_item(Key=key).get("Item")
        tbl, tkey, cache_id = community, key, f"dish-{slug}"
    else:
        rid = require_id(body)
        item = table.get_item(Key={"id": rid}).get("Item")
        tbl, tkey, cache_id = table, {"id": rid}, rid
    if not item or not item.get("recipe"):
        raise ApiError("Recipe not found.", 404)
    return item, tbl, tkey, cache_id


def translated_recipe(item, tbl, tkey, target):
    """The recipe in `target`, translated once and cached on the item."""
    if target == "en":
        return item["recipe"]
    cached = (item.get("translations") or {}).get(target)
    if cached:
        return cached
    try:
        recipe = translate_recipe(item["recipe"], target)
    except (ClientError, FallbackError, ApiError):
        log.exception("translate failed")
        raise ApiError(f"Couldn't translate to {LANGS[target]} right now. Please try again.", 502)
    try:
        if "translations" in item:
            tbl.update_item(Key=tkey, UpdateExpression="SET translations.#l = :r",
                            ExpressionAttributeNames={"#l": target}, ExpressionAttributeValues={":r": to_dynamo(recipe)})
        else:
            tbl.update_item(Key=tkey, UpdateExpression="SET translations = :m",
                            ExpressionAttributeValues={":m": {target: to_dynamo(recipe)}})
    except ClientError:
        log.warning("could not cache translation", exc_info=True)
    return recipe


def action_translate(body):
    target = str(body.get("target") or "")
    if target not in LANGS:
        raise ApiError(f"Choose one of: {', '.join(LANGS.values())}.")
    item, tbl, tkey, _ = load_recipe_ref(body)
    return {"recipe": translated_recipe(item, tbl, tkey, target), "language": target}


# ---------------------------------------------------------------- listen (audio-to-audio)
# Polly has Indian voices only for Hindi and English (Kajal speaks both). The other
# languages come back as translated lines that the browser speaks with speechSynthesis.
POLLY_LANGS = {"hi": "hi-IN", "en": "en-IN"}
SPEECH_LANGS = {"hi": "hi-IN", "en": "en-IN", "bn": "bn-IN", "ta": "ta-IN", "mr": "mr-IN", "pa": "pa-IN"}
# (intro, ingredients heading, method heading, step label, closing), written natively per language
LISTEN_WORDS = {
    "hi": ("आज की रेसिपी है: {t}", "सामग्री", "बनाने का तरीका", "स्टेप {n}", "रेसिपी पूरी हुई"),
    "en": ("Today's recipe is {t}", "Ingredients", "How to make it", "Step {n}", "That's the whole recipe"),
    "bn": ("আজকের রেসিপি: {t}", "উপকরণ", "প্রণালী", "ধাপ {n}", "রেসিপি শেষ"),
    "ta": ("இன்றைய சமையல்: {t}", "தேவையான பொருட்கள்", "செய்முறை", "படி {n}", "செய்முறை முடிந்தது"),
    "mr": ("आजची रेसिपी आहे: {t}", "साहित्य", "कृती", "पायरी {n}", "रेसिपी पूर्ण झाली"),
    "pa": ("ਅੱਜ ਦੀ ਰੈਸਿਪੀ ਹੈ: {t}", "ਸਮੱਗਰੀ", "ਵਿਧੀ", "ਕਦਮ {n}", "ਰੈਸਿਪੀ ਪੂਰੀ ਹੋਈ"),
}
POLLY_CHUNK = 1400  # neural SynthesizeSpeech caps at 3000 billed characters per call


def _sentence(text, lang):
    text = re.sub(r"\s+", " ", str(text or "")).strip()
    if not text:
        return ""
    return text if re.search(r"[.!?।:]$", text) else text + ("।" if lang in ("hi", "bn", "pa") else ".")


SCRIPT_OFFSET = {"bn": 0x80, "pa": 0x100}  # Unicode lays Indic scripts out in parallel 128-char blocks
SCRIPT_FIX = {"bn": {"\u0935": "\u09AC", "\u0933": "\u09B2"}, "pa": {"\u0933": "\u0A33"}}  # va->ba, lla->la


def transliterate(text, lang):
    """Devanagari -> Bengali/Gurmukhi; '' if any letter has no counterpart in the target script."""
    import unicodedata
    out = []
    for ch in text or "":
        if "\u0900" <= ch <= "\u097F" and ch not in "\u0964\u0965":  # dandas are shared
            ch = SCRIPT_FIX[lang].get(ch) or chr(ord(ch) + SCRIPT_OFFSET[lang])
            if unicodedata.name(ch, None) is None:
                return ""
        out.append(ch)
    return "".join(out)


def listen_script(recipe, lang, item):
    """Title, ingredients with quantities, then numbered steps: one spoken line each."""
    intro, ing_head, method_head, step_label, closing = LISTEN_WORDS[lang]
    orig = item.get("recipe") or {}
    hindi_title = orig.get("title_hindi") or ""
    # A dish name is a proper noun: Translate turns "Gajar ka halwa" into Bengali "market or light".
    # Say it as written instead: Devanagari for hi/mr, letter-for-letter script conversion for bn/pa.
    title = hindi_title if lang in ("hi", "mr") else transliterate(hindi_title, lang) if lang in ("bn", "pa") else ""
    title = title or recipe.get("title") or item.get("title") or item.get("name") or ""
    lines = [_sentence(intro.format(t=title), lang)]
    ings = [i for i in recipe.get("ingredients") or [] if isinstance(i, dict) and i.get("name")]
    if ings:
        lines.append(_sentence(ing_head, lang))
        lines += [_sentence(f"{i.get('quantity') or ''} {i['name']}", lang) for i in ings]
    steps = [s for s in recipe.get("steps") or [] if str(s).strip()]
    if steps:
        lines.append(_sentence(method_head, lang))
        lines += [_sentence(f"{step_label.format(n=n)}. {s}", lang) for n, s in enumerate(steps, 1)]
    lines.append(_sentence(closing, lang))
    return [ln for ln in lines if ln]


def polly_chunks(lines):
    chunks, cur = [], ""
    for ln in lines:
        while len(ln) > POLLY_CHUNK:  # a very long step: split at the last space
            cut = ln.rfind(" ", 0, POLLY_CHUNK)
            cut = cut if cut > 0 else POLLY_CHUNK
            if cur:
                chunks.append(cur)
                cur = ""
            chunks.append(ln[:cut])
            ln = ln[cut:].strip()
        if cur and len(cur) + 1 + len(ln) > POLLY_CHUNK:
            chunks.append(cur)
            cur = ln
        else:
            cur = f"{cur}\n{ln}" if cur else ln
    if cur:
        chunks.append(cur)
    return chunks


def polly_mp3(lines, lang):
    def synth(text):
        return polly.synthesize_speech(
            Text=text, VoiceId="Kajal", Engine="neural", OutputFormat="mp3", LanguageCode=POLLY_LANGS[lang],
        )["AudioStream"].read()

    with ThreadPoolExecutor(max_workers=4) as pool:
        return b"".join(pool.map(synth, polly_chunks(lines)))  # MP3 frames concatenate cleanly


def s3_has(key):
    try:
        s3.head_object(Bucket=BUCKET, Key=key)
        return True
    except ClientError as e:
        if e.response["Error"]["Code"] in ("404", "403", "NoSuchKey", "NotFound"):
            return False
        raise


def listen_url(key):
    return s3.generate_presigned_url("get_object", Params={"Bucket": BUCKET, "Key": key}, ExpiresIn=3600)


def action_listen(body):
    lang = str(body.get("lang") or "")
    if lang not in LANGS:
        raise ApiError(f"Choose one of: {', '.join(LANGS.values())}.")
    item, tbl, tkey, cache_id = load_recipe_ref(body)
    out = {"lang": lang, "speech_lang": SPEECH_LANGS[lang]}
    key = f"listen/{cache_id}/{lang}.mp3"
    if lang in POLLY_LANGS and s3_has(key):
        return {**out, "mode": "audio", "url": listen_url(key), "voice": "Kajal", "cached": True}
    lines = listen_script(translated_recipe(item, tbl, tkey, lang), lang, item)
    if lang not in POLLY_LANGS:
        return {**out, "mode": "text", "lines": lines, "text": "\n".join(lines)}
    try:
        audio = polly_mp3(lines, lang)
        s3.put_object(Bucket=BUCKET, Key=key, Body=audio, ContentType="audio/mpeg", CacheControl="max-age=86400")
    except ClientError:
        log.exception("listen synth failed")
        raise ApiError("Couldn't make the recipe audio right now. Please try again.", 502)
    return {**out, "mode": "audio", "url": listen_url(key), "voice": "Kajal", "cached": False,
            "lines": lines, "text": "\n".join(lines)}


# ---------------------------------------------------------------- Community Kitchen
def require_post_id(body, field="post_id"):
    pid = str(body.get(field) or "").strip()
    if not re.fullmatch(r"[a-f0-9]{32}", pid):
        raise ApiError("A valid post id is required.")
    return pid


def display_name(user):
    """Public name for a user: their profile's display name, else the username."""
    prof = community.get_item(Key={"pk": f"USER#{user}", "sk": "PROFILE"}).get("Item") or {}
    return prof.get("display_name") or user


def action_share(body):
    user = require_user(body)
    rid = require_id({"id": body.get("recipe_id")})
    name = display_name(user)
    state = clean(body.get("state"), 60)
    city = clean(body.get("city"), 60)
    note = clean(body.get("note"), 500)
    if not state:
        raise ApiError("Please pick your state.")
    item = load_item(rid)
    if item.get("status") != "DONE":
        raise ApiError("Only finished recipes can be shared.")
    r = item.get("recipe") or {}
    pid = uuid.uuid4().hex
    post = {
        "pk": f"POST#{pid}", "sk": "META", "id": pid, "feed_pk": "FEED", "created_at": now_ms(),
        "recipe_id": rid, "author": user, "name": name, "state": state, "city": city, "note": note,
        "title": item.get("title") or r.get("title", ""), "title_hindi": r.get("title_hindi", ""),
        "cook": item.get("cook", ""), "story": r.get("story", ""), "total_time": r.get("total_time", ""),
        "servings": r.get("servings", ""), "ingredient_count": len(r.get("ingredients") or []),
        "tried_count": 0, "comment_count": 0,
    }
    community.put_item(Item=post)
    return {"post": post}


def action_feed(body):
    state = clean(body.get("state"), 60)
    from boto3.dynamodb.conditions import Key
    if body.get("following"):
        items = following_feed(require_user(body))
        if state:
            items = [p for p in items if p.get("state") == state]
        return {"items": with_authors(visible_to(current_user(body), items))}
    if state:
        from boto3.dynamodb.conditions import Attr
        res = community.query(IndexName="byState", KeyConditionExpression=Key("state").eq(state),
                              FilterExpression=Attr("feed_pk").eq("FEED"), ScanIndexForward=False, Limit=60)
    else:
        res = community.query(IndexName="feed", KeyConditionExpression=Key("feed_pk").eq("FEED"),
                              ScanIndexForward=False, Limit=60)
    return {"items": with_authors(visible_to(current_user(body), res.get("Items", [])))}


def action_post(body):
    pid = require_post_id(body, "id")
    from boto3.dynamodb.conditions import Key
    res = community.query(KeyConditionExpression=Key("pk").eq(f"POST#{pid}"))
    post, comments = None, []
    for it in res.get("Items", []):
        if it["sk"] == "META":
            post = it
        elif it["sk"].startswith("COMMENT#"):
            comments.append(it)
    if not post:
        raise ApiError("This post was not found.", 404)
    comments.sort(key=lambda c: c.get("created_at", 0))
    post, *comments = with_authors([post, *comments])
    return {"post": post, "comments": comments}


def action_comment(body):
    user = require_user(body)
    pid = require_post_id(body)
    name = display_name(user)
    text = clean(body.get("text"), 600)
    if not text:
        raise ApiError("Please write a comment first.")
    ts = now_ms()
    try:
        community.update_item(
            Key={"pk": f"POST#{pid}", "sk": "META"},
            UpdateExpression="ADD comment_count :one",
            ConditionExpression="attribute_exists(pk)",
            ExpressionAttributeValues={":one": 1},
        )
    except ClientError as e:
        if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
            raise ApiError("This post was not found.", 404)
        raise
    comment = {"pk": f"POST#{pid}", "sk": f"COMMENT#{ts}#{uuid.uuid4().hex[:6]}",
               "author": user, "name": name, "text": text, "created_at": ts}
    community.put_item(Item=comment)
    return {"comment": comment}


def action_react(body):
    user = require_user(body)
    pid = require_post_id(body)
    try:
        community.put_item(
            Item={"pk": f"USER#{user}", "sk": f"LIKE#{pid}", "created_at": now_ms()},
            ConditionExpression="attribute_not_exists(pk)",
        )
    except ClientError as e:
        if e.response["Error"]["Code"] != "ConditionalCheckFailedException":
            raise
        post = community.get_item(Key={"pk": f"POST#{pid}", "sk": "META"}).get("Item")
        if not post:
            raise ApiError("This post was not found.", 404)
        return {"tried_count": post.get("tried_count", 0), "liked": True, "already": True}
    try:
        res = community.update_item(
            Key={"pk": f"POST#{pid}", "sk": "META"},
            UpdateExpression="ADD tried_count :one",
            ConditionExpression="attribute_exists(pk)",
            ExpressionAttributeValues={":one": 1},
            ReturnValues="UPDATED_NEW",
        )
    except ClientError as e:
        if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
            raise ApiError("This post was not found.", 404)
        raise
    return {"tried_count": res["Attributes"]["tried_count"], "liked": True}


def action_me(body):
    user = require_user(body)
    claims = body["_auth"]
    return {"username": user, "email": claims.get("email", ""), "email_verified": claims.get("email_verified", False),
            "profile": public_profile(user, load_profile(user))}


# ---------------------------------------------------------------- blocking (hooks)
def check_not_blocked(me, other):
    """Raises if either user has blocked the other."""
    return None


def visible_to(viewer, items):
    """Hides content from users the viewer has blocked."""
    return items


# ---------------------------------------------------------------- public profiles
PROFILE_FIELDS = {"display_name": 60, "bio": 300, "state": 60, "city": 60}
AVATAR_MAX = 2 * 1024 * 1024


def require_username(body, field="username"):
    user = str(body.get(field) or "").strip().lower()
    if not re.fullmatch(r"[a-z0-9_.@+-]{1,128}", user):
        raise ApiError("A valid username is required.")
    return user


def load_profile(user):
    return community.get_item(Key={"pk": f"USER#{user}", "sk": "PROFILE"}).get("Item") or {}


def batch_profiles(users):
    """{username: PROFILE item} for many users at once (BatchGetItem, 100 keys per call)."""
    users, out = sorted({u for u in users if u}), {}
    for i in range(0, len(users), 100):
        keys = [{"pk": f"USER#{u}", "sk": "PROFILE"} for u in users[i:i + 100]]
        req = {COMMUNITY_TABLE: {"Keys": keys}}
        for _ in range(5):
            res = _ddb.batch_get_item(RequestItems=req)
            for it in res.get("Responses", {}).get(COMMUNITY_TABLE, []):
                out[it["pk"][5:]] = it
            req = res.get("UnprocessedKeys") or {}
            if not req:
                break
    return out


def avatar_url(prof):
    return signed_get(prof["avatar_key"], 6 * 3600) if prof.get("avatar_key") else None


def with_authors(items):
    """Current display name + avatar of each item's author (posts and comments by logged-in users)."""
    profs = batch_profiles(it.get("author") for it in items)
    out = []
    for it in items:
        it = dict(it)
        p = profs.get(it.get("author"))
        if p:
            it["name"] = p.get("display_name") or it.get("name")
            url = avatar_url(p)
            if url:
                it["author_avatar_url"] = url
        out.append(it)
    return out


def public_profile(user, prof):
    return {
        "username": user, "display_name": prof.get("display_name") or user,
        "bio": prof.get("bio", ""), "state": prof.get("home_state", ""), "city": prof.get("city", ""),
        "avatar_url": avatar_url(prof), "created_at": prof.get("created_at"),
        "follower_count": max(0, int(prof.get("follower_count", 0))),
        "following_count": max(0, int(prof.get("following_count", 0))),
    }


def user_exists(user):
    try:
        cognito_idp.admin_get_user(UserPoolId=auth.POOL_ID, Username=user)
        return True
    except ClientError as e:
        if e.response["Error"]["Code"] == "UserNotFoundException":
            return False
        log.warning("admin_get_user failed: %s", e)
        return True  # don't hide a profile because of a transient error


def posts_by(user, limit=100):
    """A user's shared recipes, newest first. (Comments carry `author` too, so keep only post META items.)"""
    from boto3.dynamodb.conditions import Attr, Key
    posts, kwargs = [], {"IndexName": "byAuthor", "KeyConditionExpression": Key("author").eq(user),
                         "FilterExpression": Attr("sk").eq("META"), "ScanIndexForward": False}
    while len(posts) < limit:
        res = community.query(**kwargs)
        posts.extend(res.get("Items", []))
        if "LastEvaluatedKey" not in res:
            break
        kwargs["ExclusiveStartKey"] = res["LastEvaluatedKey"]
    return posts[:limit]


def action_profile(body):
    """Public profile: details, shared recipes, total likes/comments, follower/following counts."""
    user = require_username(body)
    prof = load_profile(user)
    posts = posts_by(user)
    if not prof and not posts and not user_exists(user):
        raise ApiError("No cook with that username.", 404)
    posts = with_authors(posts)
    out = {
        "profile": public_profile(user, prof),
        "posts": posts,
        "totals": {
            "posts": len(posts),
            "likes": sum(int(p.get("tried_count", 0)) for p in posts),
            "comments": sum(int(p.get("comment_count", 0)) for p in posts),
        },
    }
    viewer = current_user(body)
    out["is_me"] = viewer == user
    out["viewer"] = viewer_state(viewer, user) if viewer and viewer != user else {}
    return out


def viewer_state(viewer, user):
    """What the logged-in viewer sees on someone's profile."""
    keys = [{"pk": f"USER#{viewer}", "sk": f"FOLLOWING#{user}"}, {"pk": f"USER#{user}", "sk": f"FOLLOWING#{viewer}"}]
    res = _ddb.batch_get_item(RequestItems={COMMUNITY_TABLE: {"Keys": keys}})
    found = {(i["pk"], i["sk"]) for i in res.get("Responses", {}).get(COMMUNITY_TABLE, [])}
    return {
        "is_following": (f"USER#{viewer}", f"FOLLOWING#{user}") in found,
        "follows_you": (f"USER#{user}", f"FOLLOWING#{viewer}") in found,
    }


# ---------------------------------------------------------------- follow
def follow_target(body):
    me = require_user(body)
    user = require_username(body)
    if user == me:
        raise ApiError("You can't follow yourself.")
    return me, user


def bump(user, field, delta):
    community.update_item(
        Key={"pk": f"USER#{user}", "sk": "PROFILE"},
        UpdateExpression=f"ADD {field} :d SET created_at = if_not_exists(created_at, :now)",
        ExpressionAttributeValues={":d": delta, ":now": now_ms()},
    )


def action_follow(body):
    me, user = follow_target(body)
    if not load_profile(user) and not user_exists(user):
        raise ApiError("No cook with that username.", 404)
    check_not_blocked(me, user)
    ts = now_ms()
    try:
        community.put_item(Item={"pk": f"USER#{me}", "sk": f"FOLLOWING#{user}", "user": user, "created_at": ts},
                           ConditionExpression="attribute_not_exists(pk)")
    except ClientError as e:
        if e.response["Error"]["Code"] != "ConditionalCheckFailedException":
            raise
        return {"following": True, "already": True}
    community.put_item(Item={"pk": f"USER#{user}", "sk": f"FOLLOWER#{me}", "user": me, "created_at": ts})
    bump(me, "following_count", 1)
    bump(user, "follower_count", 1)
    return {"following": True}


def action_unfollow(body):
    me, user = follow_target(body)
    unfollow_pair(me, user)
    return {"following": False}


def unfollow_pair(me, user):
    """me stops following user (no-op if not following)."""
    try:
        community.delete_item(Key={"pk": f"USER#{me}", "sk": f"FOLLOWING#{user}"},
                              ConditionExpression="attribute_exists(pk)")
    except ClientError as e:
        if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
            return False
        raise
    community.delete_item(Key={"pk": f"USER#{user}", "sk": f"FOLLOWER#{me}"})
    bump(me, "following_count", -1)
    bump(user, "follower_count", -1)
    return True


def list_edges(user, prefix, limit=500):
    from boto3.dynamodb.conditions import Key
    items, kwargs = [], {"KeyConditionExpression": Key("pk").eq(f"USER#{user}") & Key("sk").begins_with(prefix)}
    while len(items) < limit:
        res = community.query(**kwargs)
        items.extend(res.get("Items", []))
        if "LastEvaluatedKey" not in res:
            break
        kwargs["ExclusiveStartKey"] = res["LastEvaluatedKey"]
    return items[:limit]


def action_follows(body):
    """followers / following list of a user, with display names, avatars and whether the viewer follows each."""
    user = require_username(body)
    kind = str(body.get("kind") or "followers")
    if kind not in ("followers", "following"):
        raise ApiError("kind must be 'followers' or 'following'.")
    edges = list_edges(user, "FOLLOWER#" if kind == "followers" else "FOLLOWING#")
    edges.sort(key=lambda e: e.get("created_at", 0), reverse=True)
    names = [e["sk"].split("#", 1)[1] for e in edges]
    profs = batch_profiles(names)
    viewer = current_user(body)
    mine = {e["sk"].split("#", 1)[1] for e in list_edges(viewer, "FOLLOWING#")} if viewer else set()
    users = []
    for n in names:
        p = public_profile(n, profs.get(n, {}))
        users.append({k: p[k] for k in ("username", "display_name", "avatar_url", "state", "city")} | {"is_following": n in mine})
    return {"users": users}


def following_feed(viewer):
    """Latest posts from everyone the viewer follows (byAuthor per followee, merged)."""
    followees = [e["sk"].split("#", 1)[1] for e in list_edges(viewer, "FOLLOWING#", 200)]
    if not followees:
        return []
    with ThreadPoolExecutor(max_workers=8) as pool:
        lists = list(pool.map(lambda u: posts_by(u, 20), followees))
    posts = [p for lst in lists for p in lst]
    posts.sort(key=lambda p: p.get("created_at", 0), reverse=True)
    return posts[:60]


def action_profile_update(body):
    user = require_user(body)
    vals = {k: clean(body.get(k), n) for k, n in PROFILE_FIELDS.items()}
    if not vals["display_name"]:
        vals["display_name"] = user
    # Stored as home_state: a `state` attribute would put the profile into the sparse byState feed index.
    vals["home_state"] = vals.pop("state")
    names = {f"#{k}": k for k in vals}
    values = {f":{k}": v for k, v in vals.items()}
    values[":now"] = now_ms()
    expr = "SET " + ", ".join(f"#{k} = :{k}" for k in vals) + ", updated_at = :now, created_at = if_not_exists(created_at, :now)"
    prof = community.update_item(
        Key={"pk": f"USER#{user}", "sk": "PROFILE"}, UpdateExpression=expr,
        ExpressionAttributeNames=names, ExpressionAttributeValues=values, ReturnValues="ALL_NEW",
    )["Attributes"]
    return {"profile": public_profile(user, prof)}


def action_avatar_upload_url(body):
    user = require_user(body)
    size = int(body.get("size") or 0)
    if size <= 0:
        raise ApiError("File size is required.")
    if size > AVATAR_MAX:
        raise ApiError("That photo is over 2 MB. Please pick a smaller one.")
    url = s3.generate_presigned_url(
        "put_object", Params={"Bucket": BUCKET, "Key": f"avatar/{user}.jpg", "ContentType": "image/jpeg"}, ExpiresIn=900,
    )
    return {"url": url, "contentType": "image/jpeg"}


def action_avatar_set(body):
    user = require_user(body)
    key = f"avatar/{user}.jpg"
    try:
        head = s3.head_object(Bucket=BUCKET, Key=key)
    except ClientError:
        raise ApiError("We couldn't find the uploaded photo. Please upload it again.")
    if head.get("ContentLength", 0) > AVATAR_MAX:
        delete_quietly(key)
        raise ApiError("That photo is over 2 MB. Please pick a smaller one.")
    prof = community.update_item(
        Key={"pk": f"USER#{user}", "sk": "PROFILE"},
        UpdateExpression="SET avatar_key = :k, updated_at = :now, created_at = if_not_exists(created_at, :now)",
        ExpressionAttributeValues={":k": key, ":now": now_ms()}, ReturnValues="ALL_NEW",
    )["Attributes"]
    return {"profile": public_profile(user, prof)}


def action_avatar_remove(body):
    user = require_user(body)
    delete_quietly(f"avatar/{user}.jpg")
    prof = community.update_item(
        Key={"pk": f"USER#{user}", "sk": "PROFILE"}, UpdateExpression="REMOVE avatar_key", ReturnValues="ALL_NEW",
    ).get("Attributes", {})
    return {"profile": public_profile(user, prof)}


ACTIONS = {
    "upload_url": action_upload_url,
    "start": action_start,
    "status": action_status,
    "list": action_list,
    "get": action_get,
    "dish_info": action_dish_info,
    "speak": action_speak,
    "translate": action_translate,
    "listen": action_listen,
    "share": action_share,
    "feed": action_feed,
    "post": action_post,
    "comment": action_comment,
    "react": action_react,
    "media_upload_url": action_media_upload_url,
    "media_set": action_media_set,
    "media_remove": action_media_remove,
    "me": action_me,
    "profile": action_profile,
    "profile_update": action_profile_update,
    "avatar_upload_url": action_avatar_upload_url,
    "avatar_set": action_avatar_set,
    "avatar_remove": action_avatar_remove,
    "follow": action_follow,
    "unfollow": action_unfollow,
    "follows": action_follows,
}


def handler(event, _context):
    method = (event.get("requestContext", {}).get("http", {}).get("method") or "POST").upper()
    if method == "OPTIONS":
        return respond(204, {})
    if method != "POST":
        return respond(405, {"error": "Use POST with a JSON body."})
    try:
        raw = event.get("body") or "{}"
        if event.get("isBase64Encoded"):
            raw = base64.b64decode(raw).decode("utf-8")
        try:
            body = json.loads(raw)
        except json.JSONDecodeError:
            raise ApiError("Request body must be valid JSON.")
        if not isinstance(body, dict):
            raise ApiError("Request body must be a JSON object.")
        # Identity comes only from a verified Cognito ID token, never from the body.
        body.pop("_auth", None)
        body.pop("_auth_error", None)
        token = auth.token_from_event(event)
        if token:
            try:
                body["_auth"] = auth.verify_id_token(token)
            except auth.AuthError as e:
                body["_auth_error"] = str(e)  # reads carry on as a guest; writes get a 401
            except Exception:
                log.exception("token verification failed")
                body["_auth_error"] = "We couldn't check your login. Please try again."
        action = body.get("action")
        fn = ACTIONS.get(action)
        if not fn:
            raise ApiError(f"Unknown action '{action}'. Use one of: {', '.join(ACTIONS)}.")
        return respond(200, fn(body))
    except ApiError as e:
        return respond(e.status, {"error": str(e)})
    except Exception:
        log.exception("Unhandled error")
        return respond(500, {"error": "Something went wrong on our side. Please try again in a moment."})

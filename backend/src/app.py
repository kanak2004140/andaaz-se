"""Andaaz Se - single Lambda behind a Function URL.

POST JSON {"action": ...}
  upload_url {title, cook?, ext, contentType} -> {id, url}
  start      {id}                             -> {id, status}
  status     {id}                             -> {id, status, item?, error?}
  list                                        -> {items: [...]}
  get        {id}                             -> {item}
"""
import base64
import json
import logging
import os
import re
import time
import uuid
from decimal import Decimal

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

log = logging.getLogger()
log.setLevel(logging.INFO)

REGION = os.environ.get("AWS_REGION", "us-east-1")
BUCKET = os.environ["BUCKET_NAME"]
TABLE = os.environ["TABLE_NAME"]
MODEL_ID = os.environ.get("MODEL_ID", "amazon.nova-lite-v1:0")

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
table = boto3.resource("dynamodb", region_name=REGION).Table(TABLE)

ALLOWED_EXT = {
    "webm": "webm", "mp4": "mp4", "m4a": "m4a", "mp3": "mp3",
    "wav": "wav", "ogg": "ogg", "flac": "flac", "amr": "amr",
}
WRITING_STALE_SECONDS = 90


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


def load_item(rid):
    item = table.get_item(Key={"id": rid}).get("Item")
    if not item:
        raise ApiError("Recipe not found. It may have been removed.", 404)
    return item


def public_item(item):
    out = {k: v for k, v in item.items() if k not in ("audio_key",)}
    if item.get("audio_key"):
        try:
            out["audio_url"] = s3.generate_presigned_url(
                "get_object", Params={"Bucket": BUCKET, "Key": item["audio_key"]}, ExpiresIn=3600
            )
        except ClientError:
            pass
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
    table.put_item(Item={
        "id": rid, "title": title, "cook": cook, "status": "UPLOADING",
        "audio_key": key, "ext": ext, "created_at": now_ms(),
    })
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
    try:
        transcribe.start_transcription_job(**params)
    except ClientError as e:
        if e.response["Error"]["Code"] != "ConflictException":  # job already exists -> fine
            log.exception("start_transcription_job failed")
            raise ApiError("Amazon Transcribe could not start. Please try again.", 502)

    table.update_item(
        Key={"id": rid},
        UpdateExpression="SET #s = :s, job_name = :j, error_message = :e",
        ExpressionAttributeNames={"#s": "status"},
        ExpressionAttributeValues={":s": "TRANSCRIBING", ":j": job, ":e": ""},
    )
    return {"id": rid, "status": "TRANSCRIBING"}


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
            UpdateExpression="SET #s = :s, transcript = :t, language = :l",
            ExpressionAttributeNames={"#s": "status"},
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


def call_bedrock(title, cook, transcript):
    user = (
        f"Dish name given by the family: {title}\n"
        f"Who is cooking: {cook or 'a family elder'}\n\n"
        f"Transcript:\n\"\"\"\n{transcript[:12000]}\n\"\"\""
    )
    last_err = None
    for attempt in range(2):
        resp = bedrock.converse(
            modelId=MODEL_ID,
            system=[{"text": SYSTEM_PROMPT}],
            messages=[{"role": "user", "content": [{"text": user}]}],
            inferenceConfig={"maxTokens": 2500, "temperature": 0.3 if attempt == 0 else 0.1},
        )
        text = "".join(c.get("text", "") for c in resp["output"]["message"]["content"])
        try:
            return parse_recipe(text)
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
        recipe = call_bedrock(item.get("title", ""), item.get("cook", ""), item.get("transcript", ""))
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
        UpdateExpression="SET #s = :d, recipe = :r, completed_at = :c, error_message = :e",
        ExpressionAttributeNames={"#s": "status"},
        ExpressionAttributeValues={":d": "DONE", ":r": to_dynamo(recipe), ":c": now_ms(), ":e": ""},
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
        })
    return {"items": out}


def action_get(body):
    rid = require_id(body)
    item = load_item(rid)
    return {"item": public_item(item)}


ACTIONS = {
    "upload_url": action_upload_url,
    "start": action_start,
    "status": action_status,
    "list": action_list,
    "get": action_get,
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

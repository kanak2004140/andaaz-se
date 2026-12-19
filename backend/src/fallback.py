"""Free fallbacks used only when the AWS AI services refuse the call
(e.g. an AWS Free-plan account, where Transcribe/Translate/Bedrock are not available).

- Google Gemini API (free tier key in GEMINI_API_KEY): audio transcription, recipe JSON, translation
- MyMemory (no key): sentence translation

Pure stdlib (urllib) so the Lambda needs no extra dependencies.
"""
import base64
import json
import logging
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request

log = logging.getLogger()

GEMINI_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "").strip() or "gemini-3.5-flash-lite"
GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta"
_model_cache = {"name": None, "pinned_failed": False}


class FallbackError(Exception):
    pass


def gemini_enabled():
    return bool(GEMINI_KEY)


def _http_json(url, payload=None, timeout=50, headers=None):
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(
        url, data=data, method="POST" if data else "GET",
        headers={"content-type": "application/json", "user-agent": "andaaz-se/1.0", **(headers or {})},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")[:500]
        raise FallbackError(f"HTTP {e.code}: {body}") from None
    except (urllib.error.URLError, TimeoutError) as e:
        raise FallbackError(f"network error: {e}") from None


def _version_key(name):
    nums = [float(x) for x in re.findall(r"\d+(?:\.\d+)?", name.split("/")[-1])[:1]] or [0.0]
    return nums[0]


def gemini_model():
    if GEMINI_MODEL and not _model_cache["pinned_failed"]:
        return GEMINI_MODEL
    if _model_cache["name"]:
        return _model_cache["name"]
    data = _http_json(f"{GEMINI_BASE}/models?pageSize=200", headers={"x-goog-api-key": GEMINI_KEY}, timeout=15)
    names = [
        m["name"].split("/")[-1] for m in data.get("models", [])
        if "generateContent" in m.get("supportedGenerationMethods", [])
    ]
    # Flash-Lite: fast (seconds, not tens of seconds) and fully capable for transcripts + JSON.
    bad = ("image", "tts", "live", "audio", "embedding", "exp", "preview", "thinking", "robotics", "computer", "8b", "latest")
    lite = [n for n in names if "flash-lite" in n and not any(b in n for b in bad)]
    flash = [n for n in names if "flash" in n and not any(b in n for b in bad)]
    pool = lite or flash or [n for n in names if "flash" in n] or names
    if not pool:
        raise FallbackError("No Gemini model available for this key")
    pool.sort(key=lambda n: (_version_key(n), "latest" not in n), reverse=True)
    _model_cache["name"] = pool[0]
    log.info("Gemini fallback model: %s", pool[0])
    return pool[0]


def gemini_generate(parts, system=None, json_mode=True, max_tokens=4096, temperature=0.3, retries=2):
    if not GEMINI_KEY:
        raise FallbackError("GEMINI_API_KEY not configured")
    body = {
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {"temperature": temperature, "maxOutputTokens": max_tokens},
    }
    if json_mode:
        body["generationConfig"]["responseMimeType"] = "application/json"
    if system:
        body["systemInstruction"] = {"parts": [{"text": system}]}
    last = None
    for attempt in range(retries + 1):
        try:
            data = _http_json(f"{GEMINI_BASE}/models/{gemini_model()}:generateContent", body, timeout=55,
                              headers={"x-goog-api-key": GEMINI_KEY})
            cands = data.get("candidates") or []
            text = "".join(p.get("text", "") for c in cands for p in (c.get("content") or {}).get("parts", []) if not p.get("thought"))
            if text.strip():
                return text
            last = FallbackError(f"empty Gemini response: {json.dumps(data)[:300]}")
        except FallbackError as e:
            last = e
            if "HTTP 404" in str(e) and not _model_cache["pinned_failed"]:
                _model_cache["pinned_failed"] = True  # model retired: auto-pick another and retry
                _model_cache["name"] = None
                continue
            if "HTTP 4" in str(e) and "HTTP 429" not in str(e):
                break
        time.sleep(1.5 * (attempt + 1))
    raise last


def gemini_transcribe(audio_bytes, mime_type):
    prompt = (
        "Transcribe this audio recording exactly as spoken. The speaker is explaining an Indian recipe, "
        "in Hindi, English or a Hinglish mix. Write Hindi in Devanagari script and English words in Latin script, "
        "keep vague amounts exactly as said (e.g. 'thoda sa', 'andaaz se', 'ek mutthi'). "
        "Output only the transcript text, no labels or commentary."
    )
    return gemini_generate(
        [{"inline_data": {"mime_type": mime_type, "data": base64.b64encode(audio_bytes).decode()}}, {"text": prompt}],
        json_mode=False, max_tokens=8192, temperature=0.0,
    ).strip()


LANG_NAMES = {"hi": "Hindi", "en": "English", "bn": "Bengali", "ta": "Tamil", "mr": "Marathi", "pa": "Punjabi"}


def gemini_translate_json(obj, target):
    system = (
        f"Translate every string value in the given JSON from English into {LANG_NAMES.get(target, target)}, "
        "using the native script and natural, simple home-cooking language. Keep numbers, units and JSON keys unchanged. "
        "Return ONLY the translated JSON with the exact same structure."
    )
    text = gemini_generate([{"text": json.dumps(obj, ensure_ascii=False)}], system=system, temperature=0.1)
    s, e = text.find("{"), text.rfind("}")
    return json.loads(text[s:e + 1])


def mymemory_translate(text, target, source="en"):
    """Free, keyless; 500 bytes per query, so long text is split by sentence."""
    chunks, cur = [], ""
    for part in re.split(r"(?<=[.!?।])\s+", text):
        if len((cur + " " + part).encode()) > 450 and cur:
            chunks.append(cur)
            cur = part
        else:
            cur = (cur + " " + part).strip()
    if cur:
        chunks.append(cur)
    out = []
    for c in chunks:
        q = urllib.parse.urlencode({"q": c, "langpair": f"{source}|{target}"})
        data = _http_json(f"https://api.mymemory.translated.net/get?{q}", timeout=15)
        if data.get("quotaFinished") or str(data.get("responseStatus")) not in ("200",):
            raise FallbackError(f"MyMemory: {data.get('responseDetails') or data.get('responseStatus')}")
        out.append(data["responseData"]["translatedText"])
    return " ".join(out)

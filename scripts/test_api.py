#!/usr/bin/env python3
"""End-to-end test for the Andaaz Se API (stdlib only + AWS CLI for Polly).

1. Generates a spoken Hindi recipe with Amazon Polly (unless the mp3 exists)
2. upload_url -> PUT to S3 -> start -> poll status until DONE
3. Checks list + get, prints the recipe.

Usage:
  python scripts/test_api.py                      # gajar ka halwa (default)
  python scripts/test_api.py --recipe sarson-ka-saag
  python scripts/test_api.py --all                # seed every recipe in recipes_voice.py
  python scripts/test_api.py --api https://...    # override API URL (default: frontend/.env)
  python scripts/test_api.py --listen RECIPE_ID   # only the listen (audio-to-audio) tests
  python scripts/test_api.py --media RECIPE_ID    # only the optional cover photo / video tests
"""
import argparse
import base64
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
from recipes_voice import RECIPES  # noqa: E402

AUDIO_DIR = ROOT / "scripts" / "audio"


def api_url_from_env():
    env = ROOT / "frontend" / ".env"
    if env.exists():
        for line in env.read_text(encoding="utf-8").splitlines():
            if line.startswith("VITE_API_URL="):
                return line.split("=", 1)[1].strip()
    return os.environ.get("VITE_API_URL", "")


def aws_cli():
    exe = shutil.which("aws")
    if exe:
        return exe
    for p in [
        Path(os.environ.get("LOCALAPPDATA", "")) / "Programs/Amazon/AWSCLIV2/aws.exe",
        Path("C:/Program Files/Amazon/AWSCLIV2/aws.exe"),
    ]:
        if p.exists():
            return str(p)
    sys.exit("AWS CLI not found")


def synthesize(recipe):
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    out = AUDIO_DIR / f"{recipe['slug']}.mp3"
    if out.exists() and out.stat().st_size > 1000:
        return out
    print(f"  Polly ({recipe['voice']}, hi-IN) -> {out.name}")
    subprocess.run(
        [
            aws_cli(), "polly", "synthesize-speech",
            "--region", "ap-south-1",
            "--engine", "neural",
            "--voice-id", recipe["voice"],
            "--language-code", "hi-IN",
            "--output-format", "mp3",
            "--text", recipe["text"],
            str(out),
        ],
        check=True, stdout=subprocess.DEVNULL,
    )
    return out


def call(api, action, **payload):
    req = urllib.request.Request(
        api, data=json.dumps({"action": action, **payload}).encode(),
        headers={"content-type": "application/json"}, method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=70) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        body = e.read().decode(errors="replace")
        raise RuntimeError(f"{action} -> HTTP {e.code}: {body}") from None


def put_s3(url, path, content_type):
    req = urllib.request.Request(url, data=path.read_bytes(), headers={"Content-Type": content_type}, method="PUT")
    with urllib.request.urlopen(req, timeout=120) as r:
        if r.status not in (200, 204):
            raise RuntimeError(f"S3 PUT failed: {r.status}")


def run_one(api, recipe):
    print(f"\n=== {recipe['title']} (by {recipe['cook']}) ===")
    audio = synthesize(recipe)
    t0 = time.time()
    up = call(api, "upload_url", title=recipe["title"], cook=recipe["cook"], ext="mp3", contentType="audio/mpeg")
    rid = up["id"]
    print(f"  id={rid}")
    put_s3(up["url"], audio, up.get("contentType", "audio/mpeg"))
    print("  uploaded to S3")
    print("  start ->", call(api, "start", id=rid)["status"])
    last = None
    while True:
        time.sleep(4)
        s = call(api, "status", id=rid)
        if s["status"] != last:
            print(f"  [{time.time() - t0:5.1f}s] {s['status']}")
            last = s["status"]
        if s["status"] == "DONE":
            item = s["item"]
            break
        if s["status"] == "FAILED":
            raise RuntimeError(f"FAILED: {s.get('error')}")
        if time.time() - t0 > 600:
            raise RuntimeError("Timed out")

    r = item["recipe"]
    print(f"\n  {r['title']}  |  {r.get('title_hindi')}  |  {r.get('servings')}  |  {r.get('total_time')}")
    print(f"  \"{r.get('story')}\"")
    for ing in r["ingredients"]:
        phrase = f'  ("{ing["original_phrase"]}")' if ing.get("original_phrase") else ""
        print(f"   - {ing['quantity']:<22} {ing['name']}{phrase}")
    for i, st in enumerate(r["steps"], 1):
        print(f"   {i}. {st}")
    for t in r.get("tips", []):
        print(f"   * {t}")
    print(f"  transcript ({item.get('language')}): {item.get('transcript', '')[:160]}...")

    got = call(api, "get", id=rid)["item"]
    assert got["status"] == "DONE" and got["recipe"]["ingredients"], "get returned incomplete item"
    listed = call(api, "list")["items"]
    assert any(x["id"] == rid for x in listed), "recipe missing from list"
    print(f"  get OK, list OK ({len(listed)} recipes in cookbook). Total {time.time() - t0:.0f}s")
    return rid


def test_features(api, rid):
    """Exercise every v2 action against a finished recipe id."""
    print("\n=== v2 features ===")
    a = call(api, "speak", text="Gajar ko achhe se dho lo.", lang="hi")
    assert len(a["audio"]) > 1000, "speak returned no audio"
    print(f"  speak (Polly, hi) OK: {len(a['audio']) * 3 // 4} bytes mp3, text={a['text'][:40]}")
    a = call(api, "speak", text="Grate the carrots.", lang="en")
    assert len(a["audio"]) > 1000
    print("  speak (Polly, en) OK")

    d = call(api, "dish_info", slug="litti-chokha", name="Litti Chokha", state="Bihar")["dish"]
    assert d["recipe"]["ingredients"] and d["story"], "dish_info incomplete"
    print(f"  dish_info OK: {d['recipe']['title']} | {len(d['recipe']['ingredients'])} ingredients | story: {d['story'][:70]}...")
    d2 = call(api, "dish_info", slug="litti-chokha", name="Litti Chokha", state="Bihar")["dish"]
    assert d2["created_at"] == d["created_at"], "dish_info cache miss"
    print("  dish_info cache OK")

    for lang in ("hi", "ta"):
        t = call(api, "translate", id=rid, target=lang)["recipe"]
        assert t["steps"] and t["language"] == lang
        print(f"  translate -> {lang} OK: {t['steps'][0][:50]}")
    t = call(api, "translate", slug="litti-chokha", target="bn")["recipe"]
    print(f"  translate dish -> bn OK: {t['title']}")

    test_listen(api, rid)

    post = call(api, "share", recipe_id=rid, name="Test Cook", state="Bihar", city="Patna", note="Automated test post")["post"]
    pid = post["id"]
    c = call(api, "comment", post_id=pid, name="Tester", text="Made it, loved it!")["comment"]
    n = call(api, "react", post_id=pid)["tried_count"]
    got = call(api, "post", id=pid)
    assert got["post"]["comment_count"] == 1 and len(got["comments"]) == 1 and n == 1
    feed = call(api, "feed", state="Bihar")["items"]
    assert any(p["id"] == pid for p in feed), "post missing from state feed"
    print(f"  share/comment/react/post/feed OK (post {pid})")
    return pid


SCRIPTS = {"bn": r"[\u0980-\u09FF]", "ta": r"[\u0B80-\u0BFF]", "mr": r"[\u0900-\u097F]", "pa": r"[\u0A00-\u0A7F]"}


def test_listen(api, rid):
    """listen: Polly MP3 (cached in S3) for hi/en, translated spoken lines for bn/ta/mr/pa."""
    import re
    for lang in ("hi", "en"):
        t0 = time.time()
        a = call(api, "listen", id=rid, lang=lang)
        assert a["mode"] == "audio" and a["url"].startswith("https://"), a
        with urllib.request.urlopen(a["url"], timeout=60) as r:
            mp3 = r.read()
        assert len(mp3) > 5000 and (mp3[:3] == b"ID3" or mp3[0] == 0xFF), "listen URL is not an mp3"
        print(f"  listen {lang} OK: {len(mp3) // 1024} KB mp3, cached={a['cached']}, {time.time() - t0:.1f}s")
        b = call(api, "listen", id=rid, lang=lang)
        assert b["cached"] is True, "second listen call should come from the S3 cache"
    for lang, script in SCRIPTS.items():
        a = call(api, "listen", id=rid, lang=lang)
        assert a["mode"] == "text" and a["speech_lang"] == f"{lang}-IN" and len(a["lines"]) >= 4, a
        assert re.search(script, a["text"]), f"listen {lang} text is not in the {lang} script"
        print(f"  listen {lang} OK (browser speech): {a['lines'][0][:50]}")
    try:
        call(api, "listen", id=rid, lang="xx")
        raise SystemExit("listen accepted an unknown language")
    except RuntimeError as e:
        assert "HTTP 400" in str(e), e
    print("  listen bad language -> 400 OK")


# 1x1 white JPEG: a real image, so a browser could render it.
TINY_JPEG = base64.b64decode(
    "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////"
    "////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA="
)


def expect_400(api, action, **payload):
    try:
        call(api, action, **payload)
    except RuntimeError as e:
        assert "HTTP 400" in str(e), e
        return
    raise SystemExit(f"{action} {payload} should have been refused")


def put_bytes(url, data, content_type):
    req = urllib.request.Request(url, data=data, headers={"Content-Type": content_type}, method="PUT")
    with urllib.request.urlopen(req, timeout=120) as r:
        assert r.status in (200, 204), r.status


def test_media(api, rid):
    """Optional cover photo + video: presigned PUT, attach, YouTube link, replace, remove."""
    item = call(api, "get", id=rid)["item"]
    if item.get("cover_url") or item.get("video_url") or item.get("youtube_id"):
        print("  media tests skipped: this recipe already has a photo/video (the test would remove it)")
        return
    expect_400(api, "media_upload_url", id=rid, kind="poster", ext="jpg", size=10)
    expect_400(api, "media_upload_url", id=rid, kind="cover", ext="gif", size=10)
    expect_400(api, "media_upload_url", id=rid, kind="video", ext="mp4", size=101 * 1024 * 1024)
    expect_400(api, "media_upload_url", id=rid, kind="video", ext="mov", size=10)
    expect_400(api, "media_set", id=rid, kind="cover", ext="png")  # never uploaded
    expect_400(api, "media_set", id=rid, kind="video", youtube="https://example.com/watch?v=dQw4w9WgXcQ")
    print("  media validation -> 400 OK")

    up = call(api, "media_upload_url", id=rid, kind="cover", ext="jpg", size=len(TINY_JPEG))
    assert up["contentType"] == "image/jpeg" and "/cover/" in up["url"], up
    put_bytes(up["url"], TINY_JPEG, up["contentType"])
    it = call(api, "media_set", id=rid, kind="cover", ext="jpg")["item"]
    assert "cover_key" not in it and it["cover_url"].startswith("https://"), it.keys()
    with urllib.request.urlopen(it["cover_url"], timeout=30) as r:
        assert r.read() == TINY_JPEG, "cover bytes differ"
    row = next(x for x in call(api, "list")["items"] if x["id"] == rid)
    assert row["cover_url"], "list has no cover_url"
    print("  cover photo upload -> get/list OK")

    it = call(api, "media_set", id=rid, kind="video", youtube="https://youtu.be/dQw4w9WgXcQ?si=test")["item"]
    assert it["youtube_id"] == "dQw4w9WgXcQ" and not it.get("video_url")
    assert next(x for x in call(api, "list")["items"] if x["id"] == rid)["has_video"]
    print("  YouTube link OK")

    fake_video = b"\x00\x00\x00\x18ftypmp42" + b"\x00" * 2048
    up = call(api, "media_upload_url", id=rid, kind="video", ext="mp4", size=len(fake_video))
    assert up["contentType"] == "video/mp4" and "/video/" in up["url"]
    put_bytes(up["url"], fake_video, up["contentType"])
    it = call(api, "media_set", id=rid, kind="video", ext="mp4")["item"]
    assert it["video_url"].startswith("https://") and not it.get("youtube_id"), "file video should replace YouTube"
    req = urllib.request.Request(it["video_url"], headers={"Range": "bytes=0-11"})
    with urllib.request.urlopen(req, timeout=30) as r:
        assert r.status == 206 and r.read() == fake_video[:12], "video range request failed"
    print("  video upload replaces YouTube, range requests OK")

    call(api, "media_remove", id=rid, kind="video")
    it = call(api, "media_remove", id=rid, kind="cover")["item"]
    assert not (it.get("cover_url") or it.get("video_url") or it.get("youtube_id")), it.keys()
    row = next(x for x in call(api, "list")["items"] if x["id"] == rid)
    assert not row["cover_url"] and not row["has_video"]
    print("  media_remove OK (recipe back to the default look)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--api", default=api_url_from_env())
    ap.add_argument("--recipe", default="gajar-ka-halwa")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--features", metavar="RECIPE_ID", help="only run v2 feature tests against an existing recipe id")
    ap.add_argument("--listen", metavar="RECIPE_ID", help="only run the listen (audio-to-audio) tests against an existing recipe id")
    ap.add_argument("--media", metavar="RECIPE_ID", help="only run the cover photo / video tests against an existing recipe id")
    ap.add_argument("--skip-features", action="store_true")
    args = ap.parse_args()
    if not args.api:
        sys.exit("No API URL. Pass --api or create frontend/.env with VITE_API_URL=...")
    sys.stdout.reconfigure(encoding="utf-8")
    print("API:", args.api)

    # Error-path checks
    for bad, expect in [({"action": "nope"}, 400), ({"action": "get", "id": "x"}, 400)]:
        try:
            call(args.api, **bad)
            raise SystemExit(f"Expected HTTP {expect} for {bad}")
        except RuntimeError as e:
            assert f"HTTP {expect}" in str(e), e
    print("error handling OK")

    if args.listen:
        print("\n=== listen ===")
        test_listen(args.api, args.listen)
        print("\nALL TESTS PASSED")
        return
    if args.media:
        print("\n=== media ===")
        test_media(args.api, args.media)
        print("\nALL TESTS PASSED")
        return
    if args.features:
        test_features(args.api, args.features)
        print("\nALL TESTS PASSED")
        return
    todo = RECIPES if args.all else [r for r in RECIPES if r["slug"] == args.recipe]
    if not todo:
        sys.exit(f"Unknown recipe {args.recipe}")
    ids = [run_one(args.api, r) for r in todo]
    if not args.skip_features:
        test_features(args.api, ids[0])
        print("\n=== media ===")
        test_media(args.api, ids[0])
    print("\nALL TESTS PASSED")


if __name__ == "__main__":
    main()

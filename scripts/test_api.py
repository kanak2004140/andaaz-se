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
"""
import argparse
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
            "--region", "us-east-1",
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


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--api", default=api_url_from_env())
    ap.add_argument("--recipe", default="gajar-ka-halwa")
    ap.add_argument("--all", action="store_true")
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

    todo = RECIPES if args.all else [r for r in RECIPES if r["slug"] == args.recipe]
    if not todo:
        sys.exit(f"Unknown recipe {args.recipe}")
    for r in todo:
        run_one(args.api, r)
    print("\nALL TESTS PASSED")


if __name__ == "__main__":
    main()

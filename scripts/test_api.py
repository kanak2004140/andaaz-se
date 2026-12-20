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
  python scripts/test_api.py --auth [RECIPE_ID]   # only the account tests (Cognito test users, deleted afterwards)
"""
import argparse
import base64
import json
import os
import shutil
import subprocess
import sys
import secrets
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


def call(api, action, token=None, **payload):
    headers = {"content-type": "application/json"}
    if token:
        headers["authorization"] = f"Bearer {token}"
    req = urllib.request.Request(
        api, data=json.dumps({"action": action, **payload}).encode(), headers=headers, method="POST",
    )
    for attempt in range(4):  # retry flaky connections, never HTTP errors
        try:
            with urllib.request.urlopen(req, timeout=70) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            body = e.read().decode(errors="replace")
            raise RuntimeError(f"{action} -> HTTP {e.code}: {body}") from None
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            if attempt == 3:
                raise
            time.sleep(3)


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
    test_auth(api, rid)


# ---------------------------------------------------------------- accounts (Amazon Cognito)
def aws_json(*args, tries=4):
    for i in range(tries):  # retry transient connect timeouts
        r = subprocess.run([aws_cli(), *args, "--region", "ap-south-1", "--output", "json"],
                           capture_output=True, text=True)
        if r.returncode == 0:
            return json.loads(r.stdout) if r.stdout.strip() else {}
        if "timeout" not in r.stderr.lower() or i == tries - 1:
            raise subprocess.CalledProcessError(r.returncode, args[:2], r.stdout, r.stderr)
        time.sleep(2)


def stack_outputs():
    outs = aws_json("cloudformation", "describe-stacks", "--stack-name", "andaaz-se")["Stacks"][0]["Outputs"]
    return {o["OutputKey"]: o["OutputValue"] for o in outs}


class TestUsers:
    """Creates confirmed Cognito users through the admin API; deletes them (and their test data) on exit."""

    def __init__(self):
        o = stack_outputs()
        self.pool, self.client, self.table = o["UserPoolId"], o["UserPoolClientId"], o["CommunityTableName"]
        self.users, self.posts = [], []

    def create(self, prefix="test"):
        name = f"{prefix}_{secrets.token_hex(4)}"
        password = "Tt-" + secrets.token_urlsafe(12)
        aws_json("cognito-idp", "admin-create-user", "--user-pool-id", self.pool, "--username", name,
                 "--user-attributes", f"Name=email,Value={name}@example.com", "Name=email_verified,Value=true",
                 "--message-action", "SUPPRESS")
        self.users.append(name)
        aws_json("cognito-idp", "admin-set-user-password", "--user-pool-id", self.pool, "--username", name,
                 "--password", password, "--permanent")
        res = aws_json("cognito-idp", "initiate-auth", "--client-id", self.client, "--auth-flow", "USER_PASSWORD_AUTH",
                       "--auth-parameters", f"USERNAME={name},PASSWORD={password}")
        return name, res["AuthenticationResult"]["IdToken"]

    def _delete_pk(self, pk):
        items = aws_json("dynamodb", "query", "--table-name", self.table, "--key-condition-expression", "pk = :p",
                         "--expression-attribute-values", json.dumps({":p": {"S": pk}}),
                         "--projection-expression", "pk, sk").get("Items", [])
        for it in items:
            aws_json("dynamodb", "delete-item", "--table-name", self.table, "--key", json.dumps(it))

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        for pid in self.posts:
            self._delete_pk(f"POST#{pid}")
        for name in self.users:
            self._delete_pk(f"USER#{name}")
            try:
                aws_json("cognito-idp", "admin-delete-user", "--user-pool-id", self.pool, "--username", name)
            except subprocess.CalledProcessError:
                print(f"  WARNING: could not delete test user {name}")
        print(f"  cleanup OK: deleted {len(self.users)} test user(s) and {len(self.posts)} test post(s)")


def expect_status(api, status, action, token=None, **payload):
    try:
        call(api, action, token=token, **payload)
    except RuntimeError as e:
        assert f"HTTP {status}" in str(e), e
        return
    raise SystemExit(f"{action} should have returned HTTP {status}")


def test_auth(api, rid):
    print("\n=== accounts (Amazon Cognito) ===")
    # Guests can still read everything...
    assert call(api, "feed")["items"] is not None and call(api, "get", id=rid)["item"]
    # ...but writes need a verified login.
    expect_status(api, 401, "share", recipe_id=rid, state="Bihar")
    expect_status(api, 401, "comment", post_id="0" * 32, text="hi")
    expect_status(api, 401, "react", post_id="0" * 32)
    expect_status(api, 401, "me")
    print("  guest reads OK; guest writes refused (401)")

    with TestUsers() as tu:
        name, token = tu.create()
        h, p, sig = token.split(".")
        claims = json.loads(base64.urlsafe_b64decode(p + "=" * (-len(p) % 4)))
        claims["cognito:username"] = "someone_else"
        forged_p = base64.urlsafe_b64encode(json.dumps(claims).encode()).decode().rstrip("=")
        expect_status(api, 401, "me", token=f"{h}.{forged_p}.{sig}")
        expect_status(api, 401, "me", token=f"{h}.{p}.{sig[:-4]}AAAA")
        expect_status(api, 401, "me", token="not.a.jwt")
        print("  forged / tampered / malformed tokens refused (401)")

        me = call(api, "me", token=token)
        assert me["username"] == name, me
        print(f"  me OK: {me['username']} <{me['email']}>")

        # The server takes the author from the token, never from the body.
        post = call(api, "share", token=token, recipe_id=rid, name="Impostor", author="impostor",
                    state="Bihar", city="Patna", note="Automated test post")["post"]
        tu.posts.append(post["id"])
        assert post["author"] == name and post["name"] == name, post
        pid = post["id"]
        c = call(api, "comment", token=token, post_id=pid, name="Impostor", text="Made it, loved it!")["comment"]
        assert c["author"] == name, c
        n1 = call(api, "react", token=token, post_id=pid)["tried_count"]
        n2 = call(api, "react", token=token, post_id=pid)
        assert n1 == 1 and n2["tried_count"] == 1 and n2.get("already"), (n1, n2)
        got = call(api, "post", id=pid)
        assert got["post"]["comment_count"] == 1 and len(got["comments"]) == 1
        feed = call(api, "feed", state="Bihar")["items"]
        assert any(p["id"] == pid for p in feed), "post missing from state feed"
        print(f"  share/comment/like as @{name} OK (one like per user; author from token)")
        test_profiles(api, tu, name, token, pid)
        test_follow(api, tu, rid, name, token, pid)


def test_follow(api, tu, rid, a, ta, a_pid):
    print("\n=== follow ===")
    b, tb = tu.create()
    expect_status(api, 401, "follow", username=a)
    expect_status(api, 401, "feed", following=True)
    expect_status(api, 400, "follow", token=ta, username=a)  # yourself
    expect_status(api, 404, "follow", token=ta, username="nobody_" + secrets.token_hex(4))
    assert call(api, "feed", token=tb, following=True)["items"] == []
    assert call(api, "follow", token=tb, username=a)["following"]
    assert call(api, "follow", token=tb, username=a).get("already")  # idempotent
    pa = call(api, "profile", token=tb, username=a)
    assert pa["profile"]["follower_count"] == 1 and pa["viewer"]["is_following"], pa["profile"]
    assert call(api, "profile", username=b)["profile"]["following_count"] == 1
    assert call(api, "profile", token=ta, username=b)["viewer"]["follows_you"]
    fl = call(api, "follows", username=a, kind="followers")["users"]
    assert [u["username"] for u in fl] == [b], fl
    fg = call(api, "follows", token=ta, username=b, kind="following")["users"]
    assert [u["username"] for u in fg] == [a] and not fg[0]["is_following"], fg
    feed = call(api, "feed", token=tb, following=True)["items"]
    assert [p["id"] for p in feed] == [a_pid], feed
    print("  follow / followers / following / Following feed OK")
    assert not call(api, "unfollow", token=tb, username=a)["following"]
    pa = call(api, "profile", token=tb, username=a)
    assert pa["profile"]["follower_count"] == 0 and not pa["viewer"]["is_following"]
    assert call(api, "profile", username=b)["profile"]["following_count"] == 0
    assert call(api, "feed", token=tb, following=True)["items"] == []
    call(api, "unfollow", token=tb, username=a)  # unfollowing twice is a no-op
    assert call(api, "profile", username=a)["profile"]["follower_count"] == 0
    print("  unfollow OK (counts back to 0)")


# A 1x1 white JPEG for the avatar upload test.
TINY_JPEG = base64.b64decode(
    "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////"
    "wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA="
)


def test_profiles(api, tu, name, token, pid):
    print("\n=== public profiles ===")
    expect_status(api, 401, "profile_update", display_name="x")
    expect_status(api, 401, "avatar_upload_url", size=100)
    expect_status(api, 404, "profile", username="nobody_" + secrets.token_hex(4))
    p = call(api, "profile_update", token=token, display_name="Test Nani", bio="Andaaz se banati hoon.",
             state="Bihar", city="Patna", username="impostor")["profile"]
    assert p["username"] == name and p["display_name"] == "Test Nani" and p["city"] == "Patna", p
    pub = call(api, "profile", username=name)  # as a guest
    assert pub["profile"]["display_name"] == "Test Nani" and not pub["is_me"], pub["profile"]
    assert pub["totals"]["posts"] == 1 and pub["totals"]["likes"] == 1 and pub["totals"]["comments"] == 1, pub["totals"]
    assert pub["posts"][0]["id"] == pid and pub["posts"][0]["name"] == "Test Nani"
    assert call(api, "profile", token=token, username=name)["is_me"]
    got = call(api, "post", id=pid)
    assert got["post"]["name"] == "Test Nani" and got["comments"][0]["name"] == "Test Nani"
    print(f"  profile_update / profile (guest + owner) OK: {pub['totals']}")

    up = call(api, "avatar_upload_url", token=token, size=len(TINY_JPEG))
    put_bytes(up["url"], TINY_JPEG, up["contentType"])
    p = call(api, "avatar_set", token=token)["profile"]
    assert p["avatar_url"] and "avatar/" in p["avatar_url"], p
    for attempt in range(4):
        try:
            with urllib.request.urlopen(p["avatar_url"], timeout=30) as r:
                assert r.read() == TINY_JPEG
            break
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            if attempt == 3:
                raise
            time.sleep(3)
    mine = [x for x in call(api, "feed", state="Bihar")["items"] if x["id"] == pid]
    assert mine and mine[0].get("author_avatar_url"), mine
    p = call(api, "avatar_remove", token=token)["profile"]
    assert not p["avatar_url"]
    print("  avatar upload (presigned PUT) / set / remove OK")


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
    for attempt in range(4):
        req = urllib.request.Request(url, data=data, headers={"Content-Type": content_type}, method="PUT")
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                assert r.status in (200, 204), r.status
                return
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            if attempt == 3:
                raise
            time.sleep(3)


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
    ap.add_argument("--auth", metavar="RECIPE_ID", nargs="?", const="latest", help="only run the account tests")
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
    if args.auth:
        rid = args.auth if args.auth != "latest" else call(args.api, "list")["items"][0]["id"]
        test_auth(args.api, rid)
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

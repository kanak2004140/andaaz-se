#!/usr/bin/env python3
"""Seed the live app for the demo through the REAL pipeline:
Polly audio -> S3 -> Transcribe -> Bedrock -> DynamoDB, then Community Kitchen posts,
comments and "I tried this" reactions from different states.

Usage: python scripts/seed.py [--api URL]
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from recipes_voice import RECIPES  # noqa: E402
from test_api import api_url_from_env, call, run_one  # noqa: E402

POSTS = {
    "gajar-ka-halwa": dict(name="Riya Sharma", state="Delhi", city="New Delhi",
                           note="Dadi makes this the day the first red carrots arrive in the mandi. Our whole winter smells like this."),
    "sarson-ka-saag": dict(name="Harpreet Kaur", state="Punjab", city="Ludhiana",
                           note="Nani's saag, cooked slowly the whole afternoon. Don't skip the white butter!"),
    "gond-ke-laddoo": dict(name="Ankit Jain", state="Rajasthan", city="Jaipur",
                           note="Mummy sends a dabba of these to my hostel every December. Now my friends want the recipe too."),
    "litti-chokha": dict(name="Saurabh Kumar", state="Bihar", city="Patna",
                         note="Nanaji's litti, roasted on upla in the courtyard. Bihar ka asli swaad."),
    "tilgul-ladoo": dict(name="Sneha Patil", state="Maharashtra", city="Pune",
                         note="Aaji's tilgul for Makar Sankranti. Tilgul ghya, god god bola!"),
}
COMMENTS = {
    "gajar-ka-halwa": [("Meera", "Made this yesterday, the khoya tip is a game changer!"), ("Arjun", "My Nani adds a pinch of saffron too.")],
    "sarson-ka-saag": [("Simran", "Tried with bathua like you said. Tastes just like home in Amritsar.")],
    "litti-chokha": [("Pooja", "Made it in the oven in Bengaluru, still delicious!"), ("Rahul", "Ghee mein dubo ke, bilkul sahi!")],
    "gond-ke-laddoo": [("Kavya", "Perfect for this cold. Mine needed an extra spoon of ghee to bind.")],
}
TRIED = {"gajar-ka-halwa": 6, "sarson-ka-saag": 4, "gond-ke-laddoo": 3, "litti-chokha": 5, "tilgul-ladoo": 2}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--api", default=api_url_from_env())
    args = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    existing = {i["title"] for i in call(args.api, "list")["items"]}
    for r in RECIPES:
        if r["title"] in existing:
            print(f"skip {r['title']} (already in cookbook)")
            continue
        rid = run_one(args.api, r)
        post = call(args.api, "share", recipe_id=rid, **POSTS[r["slug"]])["post"]
        for name, text in COMMENTS.get(r["slug"], []):
            call(args.api, "comment", post_id=post["id"], name=name, text=text)
        for _ in range(TRIED.get(r["slug"], 0)):
            call(args.api, "react", post_id=post["id"])
        print(f"  shared to community from {POSTS[r['slug']]['state']} (post {post['id']})")
    print("\nSEED COMPLETE")


if __name__ == "__main__":
    main()

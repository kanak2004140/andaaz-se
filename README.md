# Andaaz Se – Bharat ka Family Cookbook · अंदाज़ से

**Dadi ki awaaz se, saaf recipe tak.** *(From Grandma's voice to a clean recipe.)*

Record a family elder explaining a dish in Hindi, English or Hinglish. Andaaz Se transcribes it and turns it into a clean recipe with real quantities, keeping the elder's own words beside each one. You can then cook it step by step with a Hindi voice reading aloud, read it in six Indian languages, buy the ingredients, and share it with home cooks across India.

> Built for **WeMakeDevs × AWS Winter Hacks**, for the winter and festive season, when the gajar ka halwa, sarson ka saag, litti chokha and tilgul come out.

**Live app:** https://main.d38fyhrw2f0des.amplifyapp.com · **Android app:** built from the same code with Capacitor ([build steps](#android-app))

---

## The problem

Most Indian family recipes have never been written down. They live in our grandmothers' memories, and they come out in measurements nobody can follow:

- *"Namak **andaaz se** daal do."* (Add salt by feel.)
- *"**Thoda** ghee, **ek mutthi** kaju."* (A little ghee, a fistful of cashews.)
- *"Jab ghee **kinare chhodne lage**, samjho ban gaya."* (When the ghee leaves the sides, it's done.)

Ask for a written recipe and you get a shrug: *"Arre, bas andaaz se."* When that person is gone, the recipe goes with them. Every winter, families try to recreate Nani's halwa and it never tastes quite right.

## What Andaaz Se does

| | Feature | How it works |
|---|---|---|
| 🎙️ | **Record → Recipe** | A live waveform shows while recording (MediaRecorder; webm, or mp4 on Safari). You can also upload a voice note. **Amazon Transcribe** identifies Hindi or English, then **Amazon Bedrock** (Nova Lite) turns *"ek mutthi kaju"* into **¼ cup (~30 g) cashews** and keeps the original phrase in handwriting style beside it |
| 🗺️ | **Explore India** | An interactive SVG map of all 28 states and 8 UTs (d3-geo with open GeoJSON). Hover to highlight a state, click to see 4–6 famous dishes, with winter specials tagged (190 dishes in all) |
| 🔎 | **Search** | Search by dish, state or city ("litti", "Pune", "Kerala"). Each dish page has a short story, an **AI reference recipe** (Bedrock, cached in DynamoDB) and a *"Record your family's version"* button |
| 🛒 | **Shopping list** | A servings scaler rescales every quantity (including fractions like ½ and ranges like 150–200 g). "Buy on" opens plain search links on Zepto, Blinkit, BigBasket, Flipkart and Amazon Fresh. You can copy the list or send it on WhatsApp |
| 👩‍🍳 | **Cook Mode** | Full screen, one step at a time, swipe or arrow keys, keeps the screen awake. Steps are **read aloud by Amazon Polly** (Hindi neural voice *Kajal*, translated on the fly with Amazon Translate) or in Indian English. Auto-read is optional |
| 🔊 | **Suno: listen in your language** | Audio to audio, for family members who can't read. One big "🔊 Suno" button on the recipe page and in Cook Mode reads the **whole recipe** (title, ingredients with quantities, every step) in हिन्दी, English, বাংলা, தமிழ், मराठी or ਪੰਜਾਬੀ. Hindi and English: **Amazon Translate → Amazon Polly** (*Kajal* neural), with the MP3 cached in S3. Bengali, Tamil, Marathi and Punjabi have no Polly voice, so the browser speaks the translated lines with the Web Speech API; if the device has no voice for that language, the app says *"Is device par ye awaaz nahi hai, Hindi mein suniye"* and offers Hindi. Big play, pause and replay controls |
| 📸 | **Dish photo & recipe video (optional)** | While recording, or later from the recipe page, add a dish photo and/or a short video. Photos (JPG, PNG, WebP) are resized to 1600 px and re-encoded as JPEG **in the browser** before a presigned PUT to `cover/{id}.jpg`; the photo becomes the cookbook tile and the recipe header. Videos (MP4/WebM, up to 100 MB) go straight to S3 at `video/{id}.*` and play in an HTML5 player, or paste a **YouTube link** for a privacy-enhanced embed. Never required: recipes without them keep the rangoli design |
| 🎙️ | **Original awaaz** | Every family recipe keeps the elder's recording, played back from S3 through a presigned URL |
| 🌐 | **Translate** | **Amazon Translate** renders any recipe in Hindi, English, Bengali, Tamil, Marathi or Punjabi. Translations are cached in DynamoDB, and the elder's original phrases are never translated |
| 🤝 | **Community Kitchen** | Share a recipe with your state and city. The feed can be filtered by state (DynamoDB GSI) or to **cooks you follow**, and people can leave comments and "I tried this ❤️" reactions (one per person) |
| 🔐 | **Accounts (Amazon Cognito)** | Sign up with a username, email and password (at least 8 characters), verify with a code sent by email, then log in with the username or the email. Forgot password sends a reset code. The app uses SRP sign-in (`amazon-cognito-identity-js`), so the password never leaves the device. **Guest mode stays:** browsing, the India map, recipes, Cook Mode, Suno and Record all work without logging in. Logging in is needed only to share, like, comment or follow |
| 👤 | **Public profiles** | Every cook has a page at `/u/<username>`: display name, bio, home state and city, an optional photo (resized in the browser, presigned PUT to S3), their shared recipes, total "I tried this" and comments, and follower/following counts. The owner edits it on an Edit profile page. Posts and comments show the author's current name and photo and link to the profile; recipes recorded while logged in show "Added by @username", and only that cook can change their photo or video |
| ➕ | **Follow** | Follow or unfollow from a profile; followers and following lists at `/u/<username>/followers` and `/following`; a **Following** tab in Community Kitchen shows only recipes from cooks you follow |
| 📤 | **Share** | WhatsApp, copy, print-friendly layout, and deep links (`/recipe/<id>`) |

## Architecture

```mermaid
flowchart LR
    U["👵 Family<br/>browser / phone"] -->|"React + Vite + Tailwind<br/>react-router, Framer Motion"| A["AWS Amplify Hosting"]
    U -->|"sign up, verify, SRP login,<br/>reset password"| C["Amazon Cognito<br/>User Pool"]
    U -->|"POST {action}<br/>Authorization: Bearer ID token"| L["AWS Lambda<br/>Python 3.12<br/>Function URL"]
    L -. "verify RS256 signature<br/>against the pool's JWKS" .-> C
    U -->|"presigned PUT / GET<br/>audio/{id}, listen/{id}/{lang}.mp3,<br/>cover/{id}.jpg, video/{id}.mp4,<br/>avatar/{username}.jpg"| S3[("Amazon S3<br/>audio, transcripts,<br/>recipe audio, photos, videos,<br/>profile photos")]
    L -->|"StartTranscriptionJob<br/>IdentifyLanguage hi-IN / en-IN"| T["Amazon Transcribe"]
    T <-->|"audio in,<br/>transcripts/{id}.json out"| S3
    L -->|"Converse API<br/>apac.amazon.nova-lite-v1:0"| B["Amazon Bedrock"]
    L -->|"SynthesizeSpeech<br/>Kajal (neural)"| P["Amazon Polly"]
    L -->|"TranslateText<br/>hi · bn · ta · mr · pa"| TR["Amazon Translate"]
    L <--> D1[("DynamoDB<br/>AndaazSeRecipes")]
    L <--> D2[("DynamoDB<br/>AndaazSeCommunity<br/>posts, comments, likes,<br/>profiles, follows<br/>GSIs: feed, byState, byAuthor")]
    L -. "fallback only if AWS refuses" .-> G["Google Gemini (free tier)<br/>speech-to-text + recipe JSON"]
    L -. "fallback only if AWS refuses" .-> M["MyMemory<br/>translation"]
```

### Works even on an AWS Free-plan account

New AWS accounts on the **Free plan** can't call Amazon Transcribe, Amazon Translate or Amazon Bedrock. You get `SubscriptionRequiredException` or "Operation not allowed"; see [AWS docs](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.md). Rather than ship a half-working demo, the Lambda **always tries the AWS service first** and drops to a free fallback only when AWS refuses:

| Step | Primary (AWS) | Automatic fallback |
|---|---|---|
| Speech to text | Amazon Transcribe (`IdentifyLanguage` hi-IN / en-IN) | Google Gemini free tier (`gemini-3.5-flash-lite`): the audio is read from S3 and transcribed in ~3 s |
| Transcript to recipe, dish stories | Amazon Bedrock (Nova Lite) | Google Gemini free tier, same prompt and the same strict JSON parser |
| Translation | Amazon Translate | MyMemory (keyless), then Gemini |
| Read aloud | **Amazon Polly** (works on the Free plan) | — |

**Live deployment status (20 Dec 2026):** everything runs in **ap-south-1, Asia Pacific (Mumbai)**, and the account is now on the paid plan. Amazon Transcribe, Amazon Translate and Amazon Polly serve the live app. Amazon Bedrock still has a 0 on-demand quota for Nova Lite on this new account (the AWS default is 4M tokens/min), so Gemini writes the recipe JSON until AWS lifts the limit. No code change is needed when it does.

A refusal is remembered per Lambda container for 10 minutes, so there's no wasted round-trip. Each recipe records which engine wrote it (`ai_engine`). The moment the account is upgraded, everything runs on AWS again with no code change. The Gemini key is an optional `NoEcho` SAM parameter read from the untracked `backend/.gemini_key` file, so it never goes into git.

### Who is calling? (Amazon Cognito)

Logged-in users send their Cognito **ID token** as `Authorization: Bearer …`. The Lambda (`backend/src/auth.py`) checks it without any third-party library: the RS256 signature is verified against the user pool's JWKS (fetched once per container, refetched if the key id is unknown), and it checks the issuer, the audience (our app client), `token_use = id` and the expiry. The username **always comes from the verified token**. A `name`, `author` or `username` sent in the body is ignored for anything the user writes.

- **Reads stay public.** If a read carries a bad or expired token, it simply runs as a guest.
- **Writes need a login.** `share`, `comment`, `react`, `profile_update`, the avatar actions and `follow`/`unfollow` return `401` without a valid token.
- **Recording stays open to guests.** A recipe recorded while logged in gets an `owner`, and only the owner can change its photo or video. Older guest recipes stay open.

### One Lambda, one endpoint

Every request is a `POST` with a JSON body `{"action": ...}`:

| Action | What happens |
|---|---|
| `upload_url` | Creates a recipe id with status `UPLOADING` and returns a presigned S3 PUT URL. The audio goes straight from the browser to S3 |
| `start` | Starts Transcribe job `andaaz-{id}` with automatic language identification (`hi-IN`, `en-IN`) |
| `status` | Polled every 4 s. It moves through `TRANSCRIBING`, then `WRITING` (Bedrock returns strict JSON, parsed robustly), then `DONE`. A conditional write stops overlapping polls from both calling Bedrock |
| `list` / `get` | Family Cookbook, newest first (with a presigned cover URL per tile); a single recipe with presigned audio, cover and video URLs |
| `media_upload_url` | Optional photo/video for a recipe: checks `kind` (`cover`/`video`), type (JPG/PNG/WebP, MP4/WebM) and declared size (photo ≤ 8 MB after compression, video ≤ 100 MB), returns a presigned PUT for `cover/{id}.*` or `video/{id}.*` |
| `media_set` | Confirms the upload with `HeadObject` (re-checks the real size, deletes it if too big) and saves the key on the recipe. With `youtube` instead, it validates the link and stores just the 11-character video id. A new video replaces the old one |
| `media_remove` | Deletes the photo or video from S3 and the recipe falls back to the default look |
| `dish_info` | Story plus reference recipe for a regional dish from Bedrock, cached as `DISH#slug` |
| `speak` | Polly MP3 (base64) for one Cook Mode step. For the Hindi voice, the step is first translated with Amazon Translate |
| `translate` | Translates a whole recipe in parallel with Amazon Translate, cached per language on the item |
| `listen` | The whole recipe as speech. Builds a spoken script from the (cached) translation with headings written natively per language. `hi`/`en`: Polly *Kajal* MP3, synthesised in ≤1,400-character chunks in parallel, cached at `listen/{id}/{lang}.mp3` and returned as a presigned URL (about 1 s once cached). `bn`/`ta`/`mr`/`pa`: returns the translated lines for the browser to speak. Dish names are transliterated, not translated (Translate turns *Gajar ka halwa* into Bengali for "market or light") |
| `share` / `feed` / `post` | Community posts in single-table design: `POST#id / META`. Sparse GSIs `feed` (all of India) and `byState` |
| `comment` / `react` | `POST#id / COMMENT#ts` items; atomic `ADD` counters for comments and "I tried this". **Login required**; the author comes from the token, and a `USER#u / LIKE#post` item (conditional put) allows one like per user |
| `me` | The logged-in user (from the verified token) and their profile |
| `profile` | Public profile: details, shared recipes (`byAuthor` GSI), total likes and comments, follower/following counts; for a logged-in viewer, whether they follow each other. Unknown usernames return 404 (Cognito `AdminGetUser`) |
| `profile_update` | Display name, bio, home state and city on `USER#u / PROFILE` |
| `avatar_upload_url` / `avatar_set` / `avatar_remove` | Optional profile photo: presigned PUT to `avatar/{username}.jpg` (≤ 2 MB, checked again with `HeadObject`) |
| `follow` / `unfollow` / `follows` | `USER#a / FOLLOWING#b` and `USER#b / FOLLOWER#a` edges with counters on both profiles; idempotent; followers/following lists with names and photos. `feed {following: true}` merges the latest posts of everyone you follow |

## AWS services used

| Service | Role |
|---|---|
| **AWS Amplify Hosting** | Hosts the React SPA on a global CDN with HTTPS and SPA rewrite rules |
| **Amazon Cognito** | User Pool for accounts: username + email + password, email verification code, login with username or email, password reset. The Lambda verifies ID tokens against the pool's JWKS |
| **AWS Lambda** (+ Function URL) | One Python 3.12 function serves the whole API. No API Gateway needed |
| **Amazon S3** | Voice recordings, dish photos and recipe videos (presigned PUT and GET), Transcribe output and cached Polly recipe audio; encrypted, all public access blocked |
| **Amazon Transcribe** | Speech to text with `IdentifyLanguage` across Hindi and Indian English, which handles Hinglish |
| **Amazon Bedrock** | Nova Lite (`apac.amazon.nova-lite-v1:0` inference profile) through the Converse API: vague amounts become measured quantities; dish stories and reference recipes |
| **Amazon Polly** | *Kajal* neural voice (hi-IN and en-IN) for Suno (whole recipe) and Cook Mode step read-aloud; also generates the Hindi test and seed recordings |
| **Amazon Translate** | Recipes in 6 Indian languages; the spoken Suno script; Hindi narration for Cook Mode |
| **Amazon DynamoDB** | `AndaazSeRecipes` (recipes, transcripts, translations, owner) and `AndaazSeCommunity` (single table: dish cache, posts, comments, likes, profiles, follows) with three GSIs: `feed`, `byState`, `byAuthor` |
| **AWS SAM / CloudFormation** | All infrastructure as code (`backend/template.yaml`) |
| **Amazon CloudWatch Logs** | Lambda logs, kept for 14 days |

*Free fallbacks (used only when AWS refuses, e.g. on a Free-plan account):* Google Gemini free tier for speech-to-text and recipe JSON; MyMemory for translation.

**Least-privilege IAM.** The Lambda role can only:
- read and write its two tables;
- `GetObject` and `PutObject` under `audio/*`, `transcripts/*`, `listen/*`, `cover/*`, `video/*` and `avatar/*`;
- `DeleteObject` only under `cover/*`, `video/*` and `avatar/*` (replacing or removing a photo/video);
- call `cognito-idp:AdminGetUser` on its own user pool (so `/u/<unknown>` can return 404);
- start and read Transcribe jobs named `andaaz-*`;
- invoke the Nova Lite model;
- call `polly:SynthesizeSpeech` and `translate:TranslateText`. Neither of these supports resource-level scoping.

## Project structure

```
.
├── backend/
│   ├── template.yaml          # SAM: Cognito User Pool + client, S3, 2× DynamoDB (+GSIs), Lambda + Function URL, IAM
│   ├── samconfig.toml         # non-interactive deploy (stack: andaaz-se)
│   └── src/
│       ├── app.py             # the whole API (26 actions)
│       └── auth.py            # Cognito ID token verification (RS256 + JWKS, pure Python)
├── frontend/                  # React 19 + Vite + Tailwind v4 + react-router + Framer Motion + d3-geo
│   └── src/
│       ├── pages/             # Home, Explore, Dish, Record, Recipe, CookMode, Cookbook, Community, Post,
│       │                      # Auth (login, sign up, verify, forgot), Profile, EditProfile, FollowList
│       ├── components/        # IndiaMap, SearchBox, RecipeParts (scaler, translate, shopping list),
│       │                      # ListenPanel (Suno player), Waveform, Progress, ShareDialog,
│       │                      # Patterns (rangoli/spice SVGs), Layout, AuthProvider, UserMenu, Social
│       ├── data/              # regional_dishes.json (36 states/UTs), india_states.geo.json
│       └── lib/               # dish search, quantity scaling, shop links, recipe view hook, auth (Cognito)
│   ├── android/               # Capacitor Android project (com.andaazse.app)
│   ├── assets/                # app icon + splash sources (make-icons.mjs renders them)
│   └── capacitor.config.json
└── scripts/
    ├── deploy.sh              # SAM deploy -> build -> Amplify zip deploy (+ SPA rewrites)
    ├── test_api.py            # end-to-end test of every action against the live API
    ├── seed.py                # seeds recipes + community posts through the real pipeline
    └── recipes_voice.py       # spoken Hindi recipe scripts (Polly voice Kajal)
```

## Setup and deploy

**Prerequisites:** Node 22.22 or later, Python 3.12, AWS CLI v2, AWS SAM CLI, and AWS credentials (`aws configure`, region `ap-south-1`, Asia Pacific (Mumbai)).
On an AWS **Free-plan** account, also put a free Google AI Studio key in `backend/.gemini_key`. `deploy.sh` passes it to the stack, and it's used only when Transcribe or Bedrock refuse.

```bash
bash scripts/deploy.sh                  # backend + frontend + Amplify, prints the live URL
bash scripts/deploy.sh backend          # or just one half
bash scripts/deploy.sh frontend
```

On an IPv6-only network, some AWS endpoints (Amplify among them) can time out. Use the dual-stack endpoints: `AWS_USE_DUALSTACK_ENDPOINT=true bash scripts/deploy.sh frontend`.

Manual equivalent:

```bash
cd backend && sam build && sam deploy           # prints FunctionUrl
cd ../frontend && echo "VITE_API_URL=<FunctionUrl>" > .env
npm install && npm run build                    # dist/ is zipped and deployed to Amplify
```

### Android app

The same React build runs as a native Android app through [Capacitor](https://capacitorjs.com). It talks to the same Lambda, so `frontend/.env` must hold `VITE_API_URL` before you build. You need Android Studio (or the Android SDK) and JDK 21.

```bash
cd frontend
npm run android                         # vite build + copy into the Android project
cd android && ./gradlew assembleDebug   # APK: android/app/build/outputs/apk/debug/app-debug.apk
```

Or open `frontend/android` in Android Studio and press Run. For the Play Store, use **Build → Generate Signed App Bundle** with your own upload keystore (never commit it).

The app asks for microphone access for recording. Its header and bottom nav respect the status bar and gesture bar on edge-to-edge screens.

To change the icon or splash, edit `frontend/assets/make-icons.mjs`, then:

```bash
node assets/make-icons.mjs && npx capacitor-assets generate --android
```

**Tests and demo data**

```bash
python scripts/test_api.py              # full pipeline + every v2 action
python scripts/test_api.py --listen <recipe-id>   # only the Suno (listen) checks
python scripts/test_api.py --media <recipe-id>    # only the photo/video checks (skips recipes that already have media)
python scripts/test_api.py --auth                 # accounts, profiles, follow (see below)
python scripts/seed.py                  # 5 family recipes + community posts from 5 states
```

The account tests create **throwaway Cognito users through the admin API** (`admin-create-user` with the email marked verified, `admin-set-user-password`), then get real ID tokens with `initiate-auth`. They check that:
- guests can read but not write (401);
- forged, tampered and malformed tokens are refused;
- the author always comes from the token;
- likes are one per user;
- profiles, avatar upload and the follower/following counts work.

At the end they delete the test users and every item they created.

## Design

- **Indian, not generic.** A saffron palette (`#E8711A`, `#B4441C`, cream `#FFF6EC`, ink `#2B1D12`). **Rozha One** display type, Fraunces serif, Inter body, **Kalam** handwriting for the elders' own words, and Noto Sans Devanagari for Hindi.
- **Hand-built SVG decoration.** A rangoli mandala and line-drawn chilli, star anise, cardamom and diya motifs, a paper-grain texture, and taped "recipe note" cards in the hero.
- **Motion.** Framer Motion page transitions, swipeable Cook Mode steps, and a spring-animated share sheet.
- **Mobile first.** An app-style bottom nav, thumb-sized controls, and a print stylesheet.

## Future ideas

- **Family spaces**: private cookbooks shared by invite link, on top of the new Cognito accounts
- **"Ask Dadi" follow-ups**: Bedrock spots missing details ("how long do you roast the atta?") so the family can record a short answer
- **"Ask the cook a doubt"**: a 1-to-1 message thread tied to a recipe, and an Inbox listing your threads
- **Block / unblock** from a profile or a thread: blocked users can't message you or comment on your recipes, and you don't see their content; a Blocked users list in settings
- **Sign in with Google / Apple** through Cognito federated identities, and notifications for new followers and comments
- **Photo tagging** with Amazon Rekognition, and video transcoding/thumbnails with AWS Elemental MediaConvert
- **More languages**: Gujarati, Telugu, Kannada, Malayalam and Odia through Transcribe and Translate
- **Printed family cookbook**: export every recipe as a designed PDF to give at weddings and Diwali
- **Voice search in Cook Mode**: "agla step" / "next step" to go hands-free

---

Made with love for every Dadi, Nani, Aaji and Mummy whose recipes were never written down. ❤

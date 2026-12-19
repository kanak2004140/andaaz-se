# Andaaz Se · अंदाज़ से

**Dadi ki awaaz se, saaf recipe tak.** *(From Grandma's voice to a clean recipe.)*

Record a family elder explaining a dish in Hindi, English or Hinglish. Andaaz Se transcribes it, turns it into a clean recipe with real quantities while keeping the elder's own words next to each one, and saves it to a shared **Family Cookbook**.

> Built for **WeMakeDevs × AWS Winter Hacks**, for the winter and festive season, when the gajar ka halwa, sarson ka saag and gond ke laddoo come out.

**Live app:** LIVE_URL_PLACEHOLDER

---

## The problem

Most Indian family recipes have never been written down. They live in our grandmothers' memories, and they come out in measurements nobody can follow:

- *"Namak **andaaz se** daal do."* (Add salt by feel.)
- *"**Thoda** ghee, **ek mutthi** kaju."* (A little ghee, a fistful of cashews.)
- *"Jab ghee **kinare chhodne lage**, samjho ban gaya."* (When the ghee leaves the sides, it's done.)

Ask for a written recipe and you get a shrug: *"Arre, bas andaaz se."* When that person is gone, the recipe goes with them. Every winter, families try to recreate Nani's halwa and it never tastes quite right.

## The solution

1. **Record or upload.** Hand your phone to Dadi and let her talk the way she always does. WhatsApp voice notes work too.
2. **Listen.** **Amazon Transcribe** detects whether she is speaking Hindi or English and transcribes the recording.
3. **Write.** **Amazon Bedrock** (Amazon Nova Lite) converts the transcript into a structured recipe. *"Ek mutthi kaju"* becomes **¼ cup (~30 g) cashews**, and the original *"ek mutthi"* stays beside it in italics. The page also keeps her tips and a one-line story about the dish.
4. **Keep.** The recipe goes into the **Family Cookbook** (DynamoDB). You can tick off ingredients while cooking, play back her original voice, share it on WhatsApp, copy it, or print it.

## Architecture

```mermaid
flowchart LR
    U["👵 Family member<br/>(browser / phone)"] -->|React + Vite + Tailwind| A["AWS Amplify Hosting"]
    U -->|"POST JSON {action}"| L["AWS Lambda<br/>Python 3.12<br/>Function URL"]
    U -->|"presigned PUT<br/>audio/{id}.webm"| S3[("Amazon S3<br/>audio + transcripts")]
    L -->|presigned URLs| S3
    L -->|"StartTranscriptionJob<br/>IdentifyLanguage hi-IN / en-IN"| T["Amazon Transcribe"]
    T -->|"reads audio,<br/>writes transcripts/{id}.json"| S3
    L -->|"Converse API<br/>amazon.nova-lite-v1:0"| B["Amazon Bedrock"]
    L <-->|recipes, status| D[("Amazon DynamoDB<br/>AndaazSeRecipes")]
```

**Request flow**

| Step | Action | What happens |
|---|---|---|
| 1 | `upload_url` | Lambda creates a recipe id, stores `UPLOADING` in DynamoDB, and returns a presigned S3 PUT URL |
| 2 | *(browser)* | The audio uploads directly to S3 and never passes through Lambda |
| 3 | `start` | Lambda starts Transcribe job `andaaz-{id}` with automatic language identification. Status becomes `TRANSCRIBING` |
| 4 | `status` (polled every 4 s) | When Transcribe finishes, Lambda reads the transcript and calls Bedrock (Nova Lite), which returns strict JSON. Lambda parses it robustly and saves the recipe as `DONE` |
| 5 | `list` / `get` | Read the Family Cookbook, newest first |

A conditional write in DynamoDB stops two overlapping polls from both calling Bedrock for the same recipe.

## AWS services used

| Service | Role in Andaaz Se |
|---|---|
| **AWS Amplify Hosting** | Hosts the React single-page app on a global CDN with HTTPS |
| **AWS Lambda** (+ Function URL) | One Python 3.12 function serves the whole API. No API Gateway needed |
| **Amazon S3** | Stores voice recordings (uploaded through presigned PUT URLs) and Transcribe output; encrypted, all public access blocked |
| **Amazon Transcribe** | Speech to text with `IdentifyLanguage` across `hi-IN` and `en-IN`, which handles Hinglish |
| **Amazon Bedrock** | `amazon.nova-lite-v1:0` through the Converse API turns vague amounts into measured quantities |
| **Amazon DynamoDB** | Table `AndaazSeRecipes` (on-demand) holds recipes, transcripts and status |
| **AWS SAM / CloudFormation** | Infrastructure as code for the whole backend, with least-privilege IAM |
| **Amazon Polly** | *(dev tooling)* Generates realistic Hindi test recordings for the end-to-end tests |
| **Amazon CloudWatch Logs** | Lambda logs, kept for 14 days |

**Least-privilege IAM.** The Lambda role can only: read and write items in its own table; `GetObject` and `PutObject` under `audio/*` and `transcripts/*` in its own bucket; start and read Transcribe jobs named `andaaz-*`; and invoke the Nova Lite model.

## Project structure

```
.
├── backend/
│   ├── template.yaml        # SAM: S3, DynamoDB, Lambda + Function URL, IAM
│   ├── samconfig.toml       # non-interactive deploy config (stack: andaaz-se)
│   └── src/app.py           # the whole API (upload_url, start, status, list, get)
├── frontend/                # React + Vite + Tailwind v4
│   └── src/
│       ├── App.jsx          # hero, tabs, cookbook/recipe routing (?r=<id> share links)
│       ├── useRecorder.js   # MediaRecorder (webm, mp4 fallback for Safari) + level meter
│       └── components/      # NewRecipe, Progress, RecipeCard, Cookbook
└── scripts/
    ├── deploy.sh            # one command: SAM deploy -> build -> Amplify deploy
    ├── test_api.py          # end-to-end test against the live API (Polly audio)
    └── recipes_voice.py     # spoken Hindi recipe scripts used for test/seed audio
```

## Setup and deploy

**Prerequisites:** Node 20 or later, Python 3.12, AWS CLI v2, AWS SAM CLI, and AWS credentials (`aws configure`, region `us-east-1`). Your account needs access to **Amazon Nova Lite** enabled in Bedrock.

```bash
# Everything: backend + frontend + Amplify
bash scripts/deploy.sh

# Or step by step
cd backend && sam build && sam deploy           # prints FunctionUrl
cd ../frontend
echo "VITE_API_URL=<FunctionUrl>" > .env
npm install && npm run build                    # dist/ -> Amplify
bash ../scripts/deploy.sh frontend              # zip-deploys dist/ to Amplify Hosting
```

**Local development**

```bash
cd frontend && npm run dev      # uses VITE_API_URL from .env
```

**End-to-end test** (creates Polly audio and runs the full pipeline against the live API):

```bash
python scripts/test_api.py              # gajar ka halwa
python scripts/test_api.py --all        # seeds all sample recipes
```

## Design notes

- **Warm winter kitchen.** A saffron, chili and cream palette, Fraunces serif headings, Inter body text, Tiro Devanagari for Hindi, a steaming handi, and gentle snowfall in the hero.
- **Mobile first.** Big thumb-friendly mic, sticky tabs, and layouts that work at every width. The recipe card has its own print stylesheet.
- **Built for elders and the grandchildren holding the phone.** Prompt cards suggest what to ask ("Kitna?", "Kab pata chalta hai ki ban gaya?"), and errors are written in plain words with a retry button.
- **Keeps the original voice.** Every recipe stores the elder's recording, so the family keeps their voice as well as the recipe.

## Future ideas

- **Family spaces** with Amazon Cognito: private cookbooks shared by invite link
- **"Ask Dadi" follow-ups**: the AI points out missing details ("how long do you roast the atta?") so the family can record a short answer
- **Photos** of the finished dish, with Amazon Rekognition tagging
- **Regional languages**: Tamil, Bengali, Marathi, Gujarati and Punjabi through Transcribe language options
- **Scale servings** up or down, plus a shopping list
- **Printed family cookbook**: export every recipe as a designed PDF for weddings and Diwali gifts
- **Hindi and Hinglish read-aloud** of steps with Amazon Polly, for hands-free cooking

---

Made with love for every Dadi, Nani and Mummy whose recipes were never written down. ❤

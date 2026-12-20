#!/usr/bin/env bash
# One-command deploy: backend (SAM) -> frontend build -> Amplify Hosting (manual zip deploy).
# Usage: bash scripts/deploy.sh [backend|frontend|all]   (default: all)
set -euo pipefail

REGION=ap-south-1
STACK=andaaz-se
APP_NAME=andaaz-se
BRANCH=main
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WHAT="${1:-all}"

# Windows installs (no-op elsewhere)
export PATH="$PATH:/c/Users/$USERNAME/AppData/Local/Programs/Amazon/AWSCLIV2:/c/Program Files/Amazon/AWSCLIV2:/c/Program Files/Amazon/AWSSAMCLI/bin:$HOME/AppData/Local/Programs/Python/Python312"
SAM=sam; command -v sam >/dev/null 2>&1 || SAM=sam.cmd
PY=python; command -v python >/dev/null 2>&1 || PY=python3

deploy_backend() {
  echo "==> SAM build + deploy ($STACK)"
  cd "$ROOT/backend"
  $SAM build
  # Optional free fallback key lives in an untracked file, never in git.
  local overrides=()
  if [ -s "$ROOT/backend/.gemini_key" ]; then
    overrides=(--parameter-overrides "GeminiApiKey=$(tr -d ' \r\n' < "$ROOT/backend/.gemini_key")")
  fi
  $SAM deploy --no-confirm-changeset --no-fail-on-empty-changeset "${overrides[@]}"
}

stack_output() {
  local v="" i
  for i in 1 2 3 4; do  # retry flaky connections; an empty value would silently ship a broken build
    v="$(aws cloudformation describe-stacks --region $REGION --stack-name $STACK \
      --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text 2>/dev/null || true)"
    [ -n "$v" ] && [ "$v" != "None" ] && { echo "$v"; return; }
    sleep 2
  done
  echo "Could not read stack output $1" >&2
  exit 1
}
function_url() { stack_output FunctionUrl; }

deploy_frontend() {
  local url; url="$(function_url)"
  echo "==> API: $url"
  cd "$ROOT/frontend"
  local pool client
  pool="$(stack_output UserPoolId)"
  client="$(stack_output UserPoolClientId)"
  printf 'VITE_API_URL=%s\nVITE_USER_POOL_ID=%s\nVITE_USER_POOL_CLIENT_ID=%s\n' "$url" "$pool" "$client" > .env
  [ -d node_modules ] || npm install --no-audit --no-fund
  npm run build

  echo "==> Zipping dist"
  local zip="$ROOT/frontend/dist.zip"
  rm -f "$zip"
  "$PY" - "$ROOT/frontend/dist" "$zip" <<'EOF'
import os, sys, zipfile
src, out = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for base, _, files in os.walk(src):
        for f in files:
            full = os.path.join(base, f)
            z.write(full, os.path.relpath(full, src).replace(os.sep, "/"))
EOF

  echo "==> Amplify app"
  local app_id
  app_id="$(aws amplify list-apps --region $REGION --query "apps[?name=='$APP_NAME'].appId | [0]" --output text)"
  if [ -z "$app_id" ] || [ "$app_id" = "None" ]; then
    app_id="$(aws amplify create-app --region $REGION --name $APP_NAME --platform WEB \
      --query app.appId --output text)"
    echo "   created app $app_id"
  fi
  # SPA routing: serve index.html for every path that isn't a static file
  aws amplify update-app --region $REGION --app-id "$app_id" --name $APP_NAME \
    --custom-rules '[{"source":"</^[^.]+$|\\.(?!(css|gif|ico|jpg|jpeg|js|png|txt|svg|woff|woff2|ttf|map|json|webp|mp3|webmanifest)$)([^.]+$)/>","target":"/index.html","status":"200"}]' >/dev/null
  aws amplify get-branch --region $REGION --app-id "$app_id" --branch-name $BRANCH >/dev/null 2>&1 || \
    aws amplify create-branch --region $REGION --app-id "$app_id" --branch-name $BRANCH --stage PRODUCTION >/dev/null

  echo "==> Uploading build"
  local dep job upload
  dep="$(aws amplify create-deployment --region $REGION --app-id "$app_id" --branch-name $BRANCH --output json)"
  job="$(echo "$dep" | "$PY" -c 'import json,sys; print(json.load(sys.stdin)["jobId"])')"
  upload="$(echo "$dep" | "$PY" -c 'import json,sys; print(json.load(sys.stdin)["zipUploadUrl"])')"
  curl -sS --fail --connect-timeout 20 --retry 5 --retry-all-errors -X PUT -H "Content-Type: application/zip" --data-binary "@$zip" "$upload"
  aws amplify start-deployment --region $REGION --app-id "$app_id" --branch-name $BRANCH --job-id "$job" >/dev/null

  local status=PENDING
  for _ in $(seq 1 60); do
    status="$(aws amplify get-job --region $REGION --app-id "$app_id" --branch-name $BRANCH --job-id "$job" \
      --query job.summary.status --output text)"
    case "$status" in SUCCEED|FAILED|CANCELLED) break ;; esac
    sleep 5
  done
  echo "   deployment $job: $status"
  rm -f "$zip"
  [ "$status" = "SUCCEED" ] || exit 1
  echo
  echo "LIVE: https://$BRANCH.$app_id.amplifyapp.com"
}

case "$WHAT" in
  backend) deploy_backend ;;
  frontend) deploy_frontend ;;
  all) deploy_backend; deploy_frontend ;;
  *) echo "usage: $0 [backend|frontend|all]"; exit 1 ;;
esac

# Thamizhi AI Playground

Language Technology Group (LTG), University of Jaffna

A bilingual research platform for Tamil and multilingual language technology. The application integrates speech synthesis, speech recognition, document OCR, phonetic transcription, text completion, news classification and headline generation in a common workspace.

**Application version:** 0.2.0 (API and web package metadata). **Documentation baseline:** 15 December 2026 source export and deployment logs. This guide supersedes the older Modular AI Playground quick start. It documents the supplied implementation; a clean-machine installation has not been executed as part of this review.

## Contents

- [Features](#features)
- [Architecture](#architecture)
- [Installation on a new machine](#installation-on-a-new-machine)
- [Connect real AI models](#connect-real-ai-models)
- [Authentication and administration](#authentication-and-administration)
- [API reference](#api-reference)
- [Production deployment](#production-deployment)
- [Docker](#docker)
- [Development and testing](#development-and-testing)
- [Backup and migration](#backup-and-migration)
- [Troubleshooting](#troubleshooting)
- [Known limitations and release checklist](#known-limitations-and-release-checklist)

## Features

| Tool | Implementation | External dependency for real inference |
|---|---|---|
| Text to Speech (TTS) | Tamil/English WAV synthesis, male/female voice, optional reference WAV | Coqui XTTS service; mock and eSpeak alternatives |
| Speech to Text (ASR) | Upload or record audio; batch and WebSocket contracts | External ASR upload and streaming service; mock alternative |
| Image to Text (OCR) | Document image, extracted text, annotated image and DOCX download | ThamizhiOCR service; gateway also has separate mock/Tesseract adapters |
| Thamizhi IPATrans | Rule-based Tamil phonetic transcription for Jaffna Sri Lankan and Indian dialects | None beyond gateway dependencies |
| Text Completion | Continue a prompt using a selected language model | Ollama-compatible generation API; mock alternative |
| News Category Classification | Tamil, Sinhala or English article → Local, International, Sports or Business | CeyNews XLM-RoBERTa-Large service |
| News Headline Generation | Tamil, Sinhala or English article → concise headline | CeyNews mT5-Large service |

The application also includes account registration/sign-in, optional Google sign-in, administrator user management, a module catalogue, data/consent preferences, activity and usage views, feedback and research publication links. A chat capability exists in the backend but is hidden from the current main navigation. Mock providers are for integration testing, not research-quality inference.

## Architecture

```mermaid
flowchart TD
    B[Browser / English and Tamil UI] --> W[Next.js :3001 /playground]
    W -->|/api/v1 and health rewrites| A[FastAPI :8002]
    A --> T[XTTS]
    A --> S[ASR]
    A --> L[Ollama]
    A --> I[Local IPA rules]
    A --> N[CeyNews classification and headline services]
    W -->|OCR route handlers| O[ThamizhiOCR :8768]
    W -->|OCR audit| A
    W -->|Additional direct CeyNews rewrites| N
    A --> D[(SQLite accounts and records)]
    A --> F[Local WAV artifacts]
```

The actual browser news panels call the **gateway** `/api/v1/news/*`, not the separate `/api/ceynews/*` rewrites. Test both paths when diagnosing news tools. OCR uses Next.js route handlers, not the gateway's generic OCR jobs. The frontend is a catalogue-driven React workspace, not seven separate deployed servers.

```text
thamizhi-ai-playground/
├── apps/
│   ├── api/                  FastAPI gateway
│   │   ├── app/core/         Settings, accounts, security, dependency container
│   │   ├── app/modules/      TTS, ASR, OCR, chat, completion, news, IPA
│   │   ├── app/platform/     Records, consent, jobs, artifacts, audit, feedback
│   │   ├── tests/           API and provider tests
│   │   └── pyproject.toml
│   └── web/                  Next.js App Router
│       ├── app/             Layout, pages, CSS, OCR proxy routes
│       ├── components/      Tool panels and shared workspace components
│       ├── lib/             API client, authentication, translations, research metadata
│       ├── next.config.ts
│       └── package.json
├── packages/contracts/       Shared contract examples
├── infra/                    Legacy development Compose and PostgreSQL schema
├── docs/                     Architecture and roadmap (historical baseline)
├── scripts/                  Developer utilities
├── Makefile
├── pnpm-workspace.yaml
├── pnpm-lock.yaml
├── pyproject.toml            uv workspace
└── uv.lock                   Preserve from the original repository
```

SQLite accounts and interaction records and filesystem artifacts are used by the current gateway. PostgreSQL/pgvector, Redis and MinIO definitions exist but are not required for native startup and are not the current persistence implementation. Jobs, admission, idempotency, live ASR sessions and audit state include in-process stores; use one API worker unless these are replaced by shared durable stores.

## Installation on a new machine

### 1. Prerequisites

Use Ubuntu 22.04+ or another Linux host; Windows users can use WSL2 Ubuntu. Install Git, build tools, curl, CA certificates, SQLite CLI, Python 3.12+, uv, Node.js 22+, and pnpm. Docker is optional. The known deployment uses Node.js 22.23.2 (systemd PATH), pnpm 12.14.0 and locked Next.js 15.5.25. Actual Python/uv versions from the running host were not supplied. Model GPU/RAM requirements depend on separately deployed services and are not specified by this gateway.

```bash
sudo apt update
sudo apt install -y git curl ca-certificates build-essential sqlite3
# Install uv and Node.js 22 using approved installation procedures for your host.
# With Node 22 available, install the matching package manager if needed:
npm install -g pnpm@12.14.0
uv python install 3.12
node --version
pnpm --version
uv --version
```

On a new development machine, clone GitHub's `main` branch in Ubuntu. On Windows, use an Ubuntu WSL2 terminal for a local clone, or SSH from PowerShell to a remote Ubuntu host and clone there. Install the locked dependencies on the machine that will run the app.

```bash
mkdir -p ~/applications
cd ~/applications
git clone --branch main https://github.com/LTG-UoJ/Thamizhi-Playground.git
cd Thamizhi-Playground
uv sync --locked --extra dev --package modular-ai-playground-api
pnpm install --frozen-lockfile
cd apps/web
node -p "require('next/package.json').version"
```

If the uv lockfile is unavailable or stale, obtain the original or regenerate it as an explicit reviewed dependency update, not during deployment. Keep both build and runtime on the same dependency set. The tested frontend version is 15.5.25, despite the broad `^15.2.0` manifest range. Check security advisories and test updates before exposing a new installation.

### 2. Configure the gateway

Settings are loaded by `apps/api/app/core/config.py` from environment variables and `.env` in the API working directory. A root `.env` alone is not sufficient for native `make api`. Create `apps/api/.env` for a **local smoke test** with deterministic mock providers:

```dotenv
MAP_ENV=development
MAP_DEV_AUTH_ENABLED=false
MAP_SIGNUP_ENABLED=true
MAP_DEFAULT_LOCALE=en
MAP_CORS_ORIGINS=http://localhost:3001,http://127.0.0.1:3001
MAP_ARTIFACT_DIR=./artifacts
MAP_RECORD_DATABASE_PATH=./data/playground.sqlite3
MAP_ADMIN_DATABASE_PATH=./data/admins.sqlite3
MAP_TTS_PROVIDER=mock
MAP_ASR_PROVIDER=mock
MAP_CHAT_PROVIDER=mock
MAP_OCR_PROVIDER=mock
MAP_COMPLETION_PROVIDER=mock
MAP_GOOGLE_CLIENT_ID=
MAP_CEYNEWS_CATEGORY_URL=http://127.0.0.1:8766
MAP_CEYNEWS_HEADLINE_URL=http://127.0.0.1:8767
```

Relative storage paths resolve from `apps/api` when using the documented commands. For production use absolute writable paths. `MAP_API_HOST` and `MAP_API_PORT` exist in settings, but Uvicorn's command-line flags determine the actual bind address and port in the Makefile. News has no mock provider in the current container; the real OCR panel also needs its external service even with `MAP_OCR_PROVIDER=mock`.

### 3. Configure the web application

Create `apps/web/.env.local`:

```dotenv
NEXT_PUBLIC_API_BASE_URL=/playground/api/v1
NEXT_PUBLIC_GOOGLE_CLIENT_ID=
OCR_BACKEND_URL=http://127.0.0.1:8768
OCR_AUDIT_URL=http://127.0.0.1:8002/api/v1/ocr/audit
CEYNEWS_CATEGORY_API_URL=http://127.0.0.1:8766
CEYNEWS_HEADLINE_API_URL=http://127.0.0.1:8767
```

**Important:** `NEXT_PUBLIC_API_BASE_URL` must include `/api/v1` for both API and authentication helpers. Set it explicitly; their fallback behavior differs. Use the same-origin path above to avoid exposing port 8002 and to avoid CORS/mixed-content issues. The `NEXT_PUBLIC_*` values are included in the browser build; never put secrets in them. Server-side model addresses must not use that prefix. News rewrites read `CEYNEWS_*`, not the older `NEXT_PUBLIC_CEYNEWS_*` example values.

`next.config.ts` sets `basePath: "/playground"`, `NEXT_PUBLIC_BASE_PATH: "/playground"`, and `output: "standalone"`. The default prefix is `/playground`. For development at the root URL, set an empty `NEXT_PUBLIC_BASE_PATH` and use `NEXT_PUBLIC_API_BASE_URL=/api/v1` as shown below. The gateway rewrite targets loopback port 8002. If gateway and frontend run on different hosts, update both gateway/health rewrite destinations and `OCR_AUDIT_URL`, then rebuild. Never replace the live configuration with an old backup merely to change the base path.

### 4. Initialize a fresh account database

**Required compatibility step for this source snapshot.** `accounts.py` creates the `users` table without `display_name` or `google_sub`, but the current account read and Google sign-in paths access them. On an empty database initialize the table and add missing columns before first login. For existing databases back up first and run the migration with the API stopped. This is a proposed idempotent workaround, not an already committed source migration.

```bash
cd /path/to/thamizhi-ai-playground/apps/api
uv run --locked python - <<'PY'
from contextlib import closing
from app.core import accounts
with closing(accounts._connect()) as db, db:
    cols = {r['name'] for r in db.execute('PRAGMA table_info(users)')}
    if 'display_name' not in cols:
        db.execute('ALTER TABLE users ADD COLUMN display_name TEXT')
    if 'google_sub' not in cols:
        db.execute('ALTER TABLE users ADD COLUMN google_sub TEXT')
    db.execute('CREATE UNIQUE INDEX IF NOT EXISTS users_google_sub_unique ON users(google_sub) WHERE google_sub IS NOT NULL')
print('Account schema ready')
PY
uv run --locked python -m app.core.accounts create admin --admin
uv run --locked python -m app.core.accounts list
```

Use a strong unique password at the prompt. The migration will fail if existing duplicate Google subjects need reconciliation; do not delete accounts to force it through. A permanent schema migration in `accounts.py` and a fresh-database regression test are recommended.

### 5. Start development servers

From the repository root, in two terminals:

```bash
# Terminal 1
cd apps/api
uv run --locked uvicorn app.main:app --reload --host 127.0.0.1 --port 8002
```

```bash
# Terminal 2 (from repository root)
cd apps/web
pnpm dev
```

The existing `make api`, `make web` and `make dev` targets are alternatives, although they bind to all interfaces. For an isolated local test prefer loopback; the web dev script binds to 0.0.0.0, so restrict access with firewall rules or invoke `./node_modules/.bin/next dev -p 3001 -H 127.0.0.1` directly.

| URL | Purpose |
|---|---|
| `http://localhost:3001/playground` | User interface |
| `http://localhost:3001/playground/admin/users` | Administrator page |
| `http://127.0.0.1:8002/docs` | FastAPI Swagger UI (development only) |
| `http://127.0.0.1:8002/health/live` | Gateway liveness |
| `http://127.0.0.1:8002/health/ready` | Gateway container initialization |

```bash
curl -fsS http://127.0.0.1:8002/health/live
curl -fsS http://127.0.0.1:8002/health/ready
curl -sL -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3001/playground/
```

Expect `200`. With the default base path, `/` on port 3001 returns 404; `/playground/` can redirect (308) to `/playground`. Sign in using the administrator account and try IPA and mock TTS, ASR and completion. The health endpoint does not prove that the external models are online. Stop development processes with Ctrl+C.

### Develop from Windows PowerShell 5.1 over SSH

Use the same Ubuntu setup and account initialization above on the remote development host. Leave both development processes running, each in its own SSH session. The commands below use `user@10.10.10.91` as an example SSH destination.

1. In the first PowerShell window, connect to the host.

   ```powershell
   ssh user@10.10.10.91
   ```

   At the Ubuntu prompt, start the API.

   ```bash
   cd ~/applications/Thamizhi-Playground/apps/api
   uv run --locked uvicorn app.main:app --reload --host 127.0.0.1 --port 8002
   ```

2. In a second PowerShell window, open another SSH session and start the frontend at the root URL on the Ubuntu host.

   ```bash
   cd ~/applications/Thamizhi-Playground
   NEXT_PUBLIC_BASE_PATH='' NEXT_PUBLIC_API_BASE_URL=/api/v1 pnpm --dir apps/web exec next dev --hostname 127.0.0.1 --port 3001
   ```

3. In a third PowerShell window on Windows, open the SSH tunnel and leave it running.

   ```powershell
   ssh -o ExitOnForwardFailure=yes -N -L 127.0.0.1:8081:127.0.0.1:3001 user@10.10.10.91
   ```

   Open [http://localhost:8081/](http://localhost:8081/) on Windows. The frontend forwards gateway requests to port `8002` on the Ubuntu host. If the root URL returns 404, confirm the web terminal is running the root-mode command and that the tunnel targets the port shown in that terminal. When using the default base path, open `/playground` instead.

For local Ubuntu or WSL2 development, use the same API and frontend commands and open [http://localhost:3001/](http://localhost:3001/). Use an independent checkout and local environment files for development. The mock configuration supports a local UI and API test. OCR and the two news tools need their own services.

## Connect real AI models

Deploy model servers independently, then configure their network addresses. The supplied repository contains adapters, not the training code, weights or service launch environments for every external model. Obtain the original model repositories, checkpoints, licenses, tokenizer/config files, voice references and deployment instructions from their maintainers. Do not assume an arbitrary Whisper/XTTS/Ollama model matches the research models. Example URLs below assume services on the same host; substitute reachable private hostnames if distributed.

### Provider settings

| Gateway variable | Supported values / example |
|---|---|
| `MAP_TTS_PROVIDER` | `mock`, `espeak`, `coqui_xtts` |
| `MAP_COQUI_TTS_URL` | `http://127.0.0.1:5002` |
| `MAP_ESPEAK_COMMAND` | `espeak-ng` |
| `MAP_ASR_PROVIDER` | `mock`, `external` |
| `MAP_ASR_UPLOAD_URL` | `http://127.0.0.1:8000/upload?lang=ta` |
| `MAP_ASR_WS_URL` | `ws://127.0.0.1:8000/ws/asr` |
| `MAP_CHAT_PROVIDER` | `mock`, `ollama` (chat hidden in UI) |
| `MAP_OLLAMA_BASE_URL` | `http://127.0.0.1:11435` |
| `MAP_OLLAMA_MODEL` | `slt-trilingual:latest` |
| `MAP_COMPLETION_PROVIDER` | `mock`, `ollama` |
| `MAP_COMPLETION_BASE_URL` | `http://127.0.0.1:11435` (or your Ollama port) |
| `MAP_COMPLETION_MODEL` | `slt-trilingual:latest` |
| `MAP_OCR_PROVIDER` | `mock`, `tesseract` (generic gateway only) |
| `MAP_TESSERACT_COMMAND` | `tesseract` |
| `MAP_CEYNEWS_CATEGORY_URL` | `http://127.0.0.1:8766` |
| `MAP_CEYNEWS_HEADLINE_URL` | `http://127.0.0.1:8767` |

Settings are cached per process. Restart the gateway after changing its `.env`; rebuild the frontend for public variables or rewrite changes. Configure the web `OCR_BACKEND_URL`, `OCR_AUDIT_URL` and `CEYNEWS_*` values separately. Existing university-specific defaults in source must be overridden on other networks.

### TTS

Set `MAP_TTS_PROVIDER=coqui_xtts`. The external service must accept `POST /api/tts`, form fields `text`, `language_id` (`ta` or `en`) and `voice` (`male` or `female`), plus optional multipart `reference_wav`, and return RIFF/WAV bytes. Adapter timeout is 180 seconds. The UI accepts text up to 2,000 characters; reference voice must comply with the upload validation and consent requirements. Use only authorized reference recordings.

```bash
curl --fail --max-time 190 -X POST http://127.0.0.1:5002/api/tts \
  -F 'text=வணக்கம்' -F 'language_id=ta' -F 'voice=male' -o sample.wav
```

For a local alternative install `espeak-ng` and select `MAP_TTS_PROVIDER=espeak`. This does not replicate the research XTTS voice.

### ASR

Set `MAP_ASR_PROVIDER=external`. The upstream HTTP adapter sends multipart field `file` to the upload URL; the language parameter is derived from the selected language. It accepts `transcription` or `text` in JSON, with optional confidence and language metadata. The browser gateway endpoint uses multipart `audio` and `language` (not upstream `file`). The live contract accepts binary chunks over WebSocket; the gateway can forward them to the external WS endpoint. Batch upstream timeout is 60 seconds; gateway audio buffer limit is 25 MiB. Recording in browsers requires localhost or HTTPS and microphone permission. Reverse proxies need WebSocket support.

### OCR

Set `OCR_BACKEND_URL` in the web environment. ThamizhiOCR must accept multipart `file` at `POST /process-ocr`; the expected result includes `session_id` and `ocr_text`, and the UI can use annotated image and DOCX outputs. The route handlers proxy `/get-image/{session_id}` and `/download-docx/{session_id}`. Audit metadata is sent to the FastAPI `/api/v1/ocr/audit` endpoint. Generic `MAP_OCR_PROVIDER=tesseract` does **not** replace this UI pipeline. For standalone generic OCR testing install `tesseract-ocr`, `tesseract-ocr-tam`, `tesseract-ocr-eng` and select that provider; verify the installed language data.

```bash
curl --fail -F 'file=@sample.png' http://127.0.0.1:8768/process-ocr
```

### Text completion

Set `MAP_COMPLETION_PROVIDER=ollama`. The adapter uses `/api/generate`, not `/api/chat`, with non-streaming response field `response`. The current UI defaults to `slt-trilingual:latest` and labels it SLT Trilingual 1B. Obtain/import that model from its maintainer; its availability in a public Ollama registry is not established. Check the model menu in `CompletionPanel.tsx` and ensure all selectable identifiers exist on the target server. The model passed from the UI can override the configured default.

```bash
curl -fsS http://127.0.0.1:11435/api/tags
curl -fsS --max-time 70 http://127.0.0.1:11435/api/generate \
  -H 'Content-Type: application/json' \
  -d '{"model":"slt-trilingual:latest","prompt":"இன்று யாழ்ப்பாணத்தில்","stream":false}'
```

If you install an alternative model, update both server configuration and the UI model identifiers before rebuilding. Do not label an alternative as the LTG research model.

### News classification and headline generation

Published model repositories:

- [CeyNews Category — InfoXLM Large](https://huggingface.co/ltguoj/CeyNews-category-infoxlm-large)
- [CeyNews Headline — mT5 Large](https://huggingface.co/ltguoj/CeyNews-headline-mt5-large)


The two upstream services use JSON `{"text":"..."}`. Classifier returns `{"category":"Sports"}` (or another supported label); headline service returns `{"headline":"..."}`. The observed deployment runs XLM-RoBERTa-Large and mT5-Large on CPU. Both direct services and direct Next.js rewrites returned HTTP 200 in the supplied logs, but the browser's authenticated gateway path must also be tested.

```bash
curl -fsS --max-time 120 http://127.0.0.1:8766/classify \
  -H 'Content-Type: application/json' \
  -d '{"text":"The Sri Lankan cricket team won the match."}'
curl -fsS --max-time 180 http://127.0.0.1:8767/generate-headline \
  -H 'Content-Type: application/json' \
  -d '{"text":"The University of Jaffna launched a Tamil language research initiative."}'
```

Configure `MAP_CEYNEWS_CATEGORY_URL` and `MAP_CEYNEWS_HEADLINE_URL` for gateway calls. Configure `CEYNEWS_CATEGORY_API_URL` and `CEYNEWS_HEADLINE_API_URL` for the additional Next.js direct rewrites. A successful direct proxy is not evidence that gateway authentication, consent, or record writing succeeds.

### IPA

`apps/api/app/modules/phonetic_transcription/converter.py` implements Tamil-to-Latin conversion and IPA rules. No separate model server is required. Request dialect must be exactly `Jaffna Sri Lankan` or `Indian`; text is limited to 5,000 characters. See the tool's research link for [ThamizhiIPATrans](https://github.com/LTG-UoJ/ThamizhiIPATrans).

## Authentication and administration

Local accounts are persisted in SQLite with salted scrypt password hashes; session tokens are hashed in the database and expire after 12 hours. The browser stores the session token in local storage. Keep `MAP_DEV_AUTH_ENABLED=false` on any shared host. Developer-header authentication trusts client-supplied identity when enabled and is not a production login method.

```bash
cd apps/api
uv run --locked python -m app.core.accounts create researcher
uv run --locked python -m app.core.accounts list
# Administrative deletion is destructive; use only for an intended account:
# uv run --locked python -m app.core.accounts delete researcher
```

The `accounts` CLI manages actual session-backed users and their roles; `admins.py` is a separate legacy developer identity allowlist. Do not confuse them. The last active admin is protected by account update/delete logic. `MAP_SIGNUP_ENABLED=false` disables password signup, but the Google route has its own behavior (it can create users if configured). Disable Google sign-in or add an appropriate verified account admission policy if self-registration is forbidden.

For Google sign-in create an OAuth web client for the new deployment's exact HTTPS origin in Google Cloud, then set the same client ID in `MAP_GOOGLE_CLIENT_ID` (API) and `NEXT_PUBLIC_GOOGLE_CLIENT_ID` (web). Rebuild web and restart API. The gateway verifies Google ID tokens and verified email. No Google client secret is required by this token-verification implementation. Do not copy an old deployment's credentials blindly.

History-saving consent and administrator visibility are distinct controls. The gateway applies recording policies from request headers and stored consent; activity and usage APIs have role/owner checks. Review the applicable research data policy before accepting real participants. Do not assume raw content retention/deletion is fully automated merely because a retention expiry is stored.

## API reference

Direct gateway root: `http://127.0.0.1:8002/api/v1`. Same-origin browser equivalent: `/playground/api/v1`. Use `Authorization: Bearer <session-token>` and `X-Consent-Granted: true` for consent-required operations. Do not paste real tokens into issue reports. Recording headers include `X-Save-History`, `X-Improvement-Consent`, `X-Admin-History-Consent`, and `X-Admin-Consent-Version`; use the application's actual consent flow rather than setting them arbitrarily.

| Method | Gateway path (relative to `/api/v1`) | Function |
|---|---|---|
| POST | `/auth/login`, `/auth/signup`, `/auth/google`, `/auth/signout` | Account/session operations |
| GET | `/me`, `/modules`, `/providers/capabilities` | Identity and capabilities |
| PATCH | `/me/profile` | Display name |
| GET/POST | `/admin/users` | List/create accounts |
| PATCH/DELETE | `/admin/users/{user_id}` | Update/delete account |
| POST | `/tts/jobs`, `/tts/jobs/upload` | JSON or multipart synthesis job |
| GET | `/tts/jobs/{job_id}`, `/jobs/{job_id}` | Job status |
| GET | `/artifacts/{artifact_id}` | Download artifact |
| POST | `/asr/sessions`, `/asr/transcriptions` | Live session or batch transcription |
| WS | `/asr/sessions/{session_id}/stream` | Streaming ASR |
| POST | `/phonetic-transcription` | IPA |
| POST | `/completion/completions` | Text continuation |
| POST | `/chat/completions` | Chat (backend capability) |
| POST/GET | `/ocr/jobs`, `/ocr/jobs/{job_id}` | Generic gateway OCR |
| POST | `/news/classify`, `/news/generate-headline` | News inference and records |
| GET/POST | `/history-preferences`, `/admin-history-consent` | Consent controls |
| GET | `/usage/summary`, `/usage/export.csv`, `/activity/me`, `/activity/admin`, `/activity/api`, `/activity/admin/io` | Records and usage |
| POST | `/interactions/{interaction_id}/feedback`, `/feedback/experience` | Feedback |
| POST | `/admin/modules`, `/admin/modules/{module_id}/activate` | Module registration and activation |

Additional frontend routes (not gateway API): `POST /playground/api/ocr/process`, `GET /playground/api/ocr/image/{sessionId}`, `GET /playground/api/ocr/docx/{sessionId}`, `POST /playground/api/ceynews/classify`, `POST /playground/api/ceynews/generate-headline`. The gateway OCR audit route is `/api/v1/ocr/audit`.

### Authenticated smoke tests

Run on the new host. Obtain a session token via a local login without embedding credentials in shell history:

```bash
read -r -p 'User ID: ' USER_ID
read -r -s -p 'Password: ' PASSWORD; echo
TOKEN=$(printf '%s\n%s\n' "$USER_ID" "$PASSWORD" | python3 -c \
 'import sys,json; print(json.dumps(dict(user_id=sys.stdin.readline().rstrip("\n"),password=sys.stdin.readline().rstrip("\n"))))' | \
 curl -fsS -H 'Content-Type: application/json' --data-binary @- \
 http://127.0.0.1:8002/api/v1/auth/login | python3 -c 'import json,sys; print(json.load(sys.stdin)["token"])')
unset PASSWORD
API=http://127.0.0.1:3001/playground/api/v1
curl -fsS "$API/me" -H "Authorization: Bearer $TOKEN"
curl -fsS "$API/phonetic-transcription" -H "Authorization: Bearer $TOKEN" \
 -H 'X-Consent-Granted: true' -H 'Content-Type: application/json' \
 -d '{"text":"அகல்","dialect":"Jaffna Sri Lankan"}'
curl -fsS "$API/news/classify" -H "Authorization: Bearer $TOKEN" \
 -H 'X-Consent-Granted: true' -H 'Content-Type: application/json' \
 -d '{"text":"The Sri Lankan cricket team won the match."}'
curl -fsS --max-time 180 "$API/news/generate-headline" \
 -H "Authorization: Bearer $TOKEN" -H 'X-Consent-Granted: true' \
 -H 'Content-Type: application/json' \
 -d '{"text":"A new Tamil language research initiative was launched."}'
curl -fsS -X POST "$API/auth/signout" -H "Authorization: Bearer $TOKEN"
unset TOKEN USER_ID
```

Only run news inference once the corresponding models are available. Use development OpenAPI for the precise request/response schemas. Error responses generally have `error.code`, `message`, `request_id`, `retryable` and `details`; some routes return FastAPI or upstream-specific `detail` instead.

## Production deployment

The native deployment below preserves the established `/playground` topology. Use a dedicated non-root service account, HTTPS reverse proxy, private model network, and a maintenance window for upgrades. These are proposed new-host templates; the exact original API service unit and reverse proxy configuration were not supplied.

### 1. Prepare application and environment

Example installation directory `/opt/thamizhi-ai-playground`, service account `thamizhi`. Create the account and directories as an administrator, then copy the complete repository and install dependencies as that user. Ensure the account owns the application and configured data directories; keep `.env` and `.env.local` readable only by authorized operators. Set `MAP_ENV=production`, `MAP_DEV_AUTH_ENABLED=false`, and `MAP_SIGNUP_ENABLED` according to policy. Development Swagger is disabled outside development. Set an HTTPS origin in `MAP_CORS_ORIGINS` and retain same-origin web API settings.

```bash
sudo useradd --system --create-home --shell /bin/bash thamizhi
sudo install -d -o thamizhi -g thamizhi /opt/thamizhi-ai-playground /var/lib/thamizhi
# Copy repository into /opt/thamizhi-ai-playground as the service account.
# Install tools/dependencies and initialize accounts as described above.
```

Suggested absolute data paths in API `.env`:

```dotenv
MAP_ARTIFACT_DIR=/var/lib/thamizhi/artifacts
MAP_RECORD_DATABASE_PATH=/var/lib/thamizhi/playground.sqlite3
MAP_ADMIN_DATABASE_PATH=/var/lib/thamizhi/admins.sqlite3
```

### 2. Build frontend using locked dependencies

```bash
cd /opt/thamizhi-ai-playground
pnpm install --frozen-lockfile
cd apps/web
node -p "require('next/package.json').version"
pnpm typecheck
./node_modules/.bin/next build
```

The supplied deployment successfully rebuilt and ran with Next.js 15.5.25. Do not build in a detached copy with a symlinked `node_modules` and a missing workspace lockfile: pnpm may resolve different dependencies. A build with 15.5.29 followed by a runtime with 15.5.25 produced a 500 and `reading 'kind'` exception in the observed deployment; rebuilding with 15.5.25 resolved the tested page failure.

### 3. systemd services

Confirm actual executable locations with `command -v uv`, `command -v node`, and the workspace virtual environment path. The following templates assume uv created `/opt/thamizhi-ai-playground/.venv/bin/uvicorn` and Node is `/usr/local/bin/node`; adjust to real absolute paths. The existing web service uses `pnpm start` and emits an `output: standalone` warning. For a new host, standalone deployment is preferred; locate the generated server rather than assuming it is always at the root.

`/etc/systemd/system/thamizhi-api.service`:

```ini
[Unit]
Description=Thamizhi AI Playground API
After=network.target

[Service]
Type=simple
User=thamizhi
Group=thamizhi
WorkingDirectory=/opt/thamizhi-ai-playground/apps/api
ExecStart=/opt/thamizhi-ai-playground/.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8002
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Prepare the standalone output as the application user. The following locates the generated web server and copies static assets alongside it. Review the printed path; monorepo output may nest `apps/web`.

```bash
cd /opt/thamizhi-ai-playground/apps/web
find .next/standalone -name server.js -not -path '*/node_modules/*'
# Set SERVER to the actual generated application server, for example:
SERVER=.next/standalone/server.js
# If the output is nested, use .next/standalone/apps/web/server.js instead.
test -f "$SERVER" || { echo 'Set the correct SERVER path first'; exit 1; }
DEST=$(dirname "$SERVER")
mkdir -p "$DEST/.next/static"
cp -a .next/static/. "$DEST/.next/static/"
if [ -d public ]; then mkdir -p "$DEST/public"; cp -a public/. "$DEST/public/"; fi
```

`/etc/systemd/system/thamizhi-web.service` (adjust standalone path and Node executable; environment file contains only systemd-compatible KEY=value lines):

```ini
[Unit]
Description=Thamizhi AI Playground Web
After=network.target thamizhi-api.service
Wants=thamizhi-api.service

[Service]
Type=simple
User=thamizhi
Group=thamizhi
WorkingDirectory=/opt/thamizhi-ai-playground/apps/web
Environment=NODE_ENV=production
Environment=PORT=3001
Environment=HOSTNAME=127.0.0.1
EnvironmentFile=/opt/thamizhi-ai-playground/apps/web/.env.local
ExecStart=/usr/local/bin/node /opt/thamizhi-ai-playground/apps/web/.next/standalone/server.js
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

The standalone instructions are a proposed portable deployment, not the exact procedure tested on the original host. Verify locally before exposing it. The original host's known working launch uses `pnpm start` with locked dependencies; if retaining that route, avoid installing or changing dependencies during service startup and keep the build/runtime versions aligned.

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now thamizhi-api.service thamizhi-web.service
sudo systemctl status thamizhi-api.service thamizhi-web.service --no-pager
curl -fsS http://127.0.0.1:8002/health/ready
curl -fsSL http://127.0.0.1:3001/playground -o /dev/null
```

### 4. HTTPS reverse proxy

Example Nginx snippet inside an existing TLS virtual host. Preserve the `/playground` prefix; do not strip it in `proxy_pass`. Configure valid certificates for your actual domain. This is an illustrative configuration, not the original server's configuration.

```nginx
# In http context:
map $http_upgrade $connection_upgrade {
    default upgrade;
    '' close;
}
# In the HTTPS server context:
location = /playground {
    proxy_pass http://127.0.0.1:3001;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}
location /playground/ {
    proxy_pass http://127.0.0.1:3001;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $connection_upgrade;
    client_max_body_size 30m;
    proxy_read_timeout 240s;
    proxy_send_timeout 240s;
}
```

Verify upload limits against actual OCR requirements; 30 MiB is an example accommodating the documented ASR limit, not a universal safe limit. Test WebSocket upgrades through the full public route and adjust gateway routing if needed. Validate Nginx (`sudo nginx -t`) before reloading. Keep API and model ports inaccessible from untrusted networks. Direct news and OCR proxy routes require a separate access-control review (see limitations).

### 5. Frontend-only upgrades on the original deployment

For the existing `next start` service, use the original workspace, not an isolated symlinked staging directory. Build during a maintenance window, preserve `.next`, and restore the previous build if compilation or HTTP checks fail. Do not use this exact block for the standalone service without re-copying standalone static assets. Run from the correct web directory and inspect the currently locked version before beginning.

```bash
(
set -eu
cd /path/to/thamizhi-ai-playground/apps/web
node -p "require('next/package.json').version"
old=".next-working-$(date +%Y%m%d-%H%M%S)"
test -f .next/BUILD_ID
sudo systemctl stop thamizhi-web.service
mv .next "$old" || { sudo systemctl start thamizhi-web.service; exit 1; }
if ./node_modules/.bin/next build && sudo systemctl start thamizhi-web.service; then
    for attempt in $(seq 1 15); do
        if curl -fsSL --max-time 5 http://127.0.0.1:3001/playground -o /dev/null; then
            echo "Frontend responds; previous build: $old"
            exit 0
        fi
        sleep 2
    done
fi
sudo systemctl stop thamizhi-web.service
if [ -d .next ]; then mv .next ".next-failed-$(date +%Y%m%d-%H%M%S)"; fi
mv "$old" .next
sudo systemctl start thamizhi-web.service
exit 1
)
```

A page HTTP 200 is necessary but insufficient: test login, assets, all seven tools and consent/feedback. Keep previous dependency versions with previous builds; a rollback across dependency upgrades requires restoring matching dependencies as well. The backend need not be restarted for CSS changes.

## Docker

`infra/docker-compose.yml` defines API, web, PostgreSQL/pgvector, Redis and MinIO development services. **Do not treat it as a verified current production deployment.** The older Docker files use API 8000/web 3000, omit the workspace lockfile in the web dependency build stage, use permissive dev authentication, and point some services at host-specific defaults. The current Next.js rewrite uses `127.0.0.1:8002`, which is the web container itself in Docker. Before using Compose:

1. Build web from the repository root with workspace manifests and frozen lockfile; copy standalone output and static assets using actual monorepo output layout.
2. Use `http://api:8000` (or a configured internal gateway hostname) for rewrite destinations and OCR audit; preserve `/playground` and same-origin public API URL.
3. Configure external model URLs reachable from containers, including OCR and CeyNews for both API and web. `localhost` inside a container is not the host.
4. Persist both account and record databases and artifact directories using writable volumes; initialize the account schema before login.
5. Disable dev authentication for shared use, replace example credentials, restrict published infrastructure ports and add TLS/access controls. PostgreSQL, Redis and MinIO remain optional scaffolding rather than automatic replacements for SQLite.

After those changes, validate with `docker compose -f infra/docker-compose.yml config`, then `docker compose -f infra/docker-compose.yml up --build` on a test host. Do not copy production user databases into a development stack. A complete corrected Compose manifest and external model images are not supplied in the reviewed repository.

## Development and testing

```bash
# Repository root
make test
make check
# Or explicitly:
(cd apps/api && uv run --locked pytest)
(cd apps/web && pnpm typecheck && pnpm lint)
(cd apps/web && ./node_modules/.bin/next build)
```

Tests cover gateway/API behavior, provider contracts, news and platform controls. Review test fixtures and use temporary data paths; never point tests at production databases. The supplied production build passed compilation and type/lint checks with non-blocking OCR `<img>` warnings. A full test suite was not run during this documentation review.

### UI maintenance

- `apps/web/app/globals.css`: global navigation, layout, forms and original module styling.
- `apps/web/app/tools-unified.css`: shared teal (`#0c6f70`) tool design, 960px target width, headings, inputs, buttons, results and publication cards; imported in `app/layout.tsx`.
- `components/Playground.tsx`: module selection, shell and account/data controls.
- `components/TTSPanel.tsx`, `ASRPanel.tsx`, `OCRPanel.tsx`, `CompletionPanel.tsx`, `PhoneticTranscriptionPanel.tsx`, `NewsCategoryPanel.tsx`, `NewsHeadlinePanel.tsx`: capability-specific behavior.
- `PhoneticTranscriptionPanel.module.css`: local IPA styles; TTS also has component-specific styling.
- `components/ResearchPaper.tsx` and `lib/featureResearch.ts`: research references; `lib/i18n.ts` and panel copy: English/Tamil translations.

Preserve APIs, accessible controls, disabled/loading states and locale strings when redesigning. Validate all layouts on mobile and desktop. Do not assume CSS matching solely from successful compilation.

## Backup and migration

### What to transfer

- Complete source, lockfiles, configuration templates and any local code changes.
- Both SQLite databases (paths from `MAP_RECORD_DATABASE_PATH` and `MAP_ADMIN_DATABASE_PATH`).
- Artifact directory, if retention policy allows; model data/weights and OCR session outputs are managed separately by external services.
- Environment values, systemd units, reverse proxy/TLS configuration through approved secure channels. Generate or rotate credentials on the new machine as appropriate.

For a consistent SQLite copy, use the SQLite backup API rather than copying a live database file while WAL writes are in progress. Example with the API working directory and configured paths:

```bash
cd apps/api
umask 077
uv run --locked python - <<'PY'
from app.core.config import get_settings
from pathlib import Path
import sqlite3, datetime
s = get_settings()
out = Path.home() / ('thamizhi-db-' + datetime.datetime.now().strftime('%Y%m%d-%H%M%S'))
out.mkdir(mode=0o700)
for src, name in [(s.record_database_path, 'playground.sqlite3'), (s.admin_database_path, 'admins.sqlite3')]:
    if not src.is_file():
        raise FileNotFoundError(src)
    with sqlite3.connect(src) as a, sqlite3.connect(out / name) as b:
        a.backup(b)
        assert b.execute('PRAGMA integrity_check').fetchone()[0] == 'ok'
print(out)
PY
```

For cross-database/artifact consistency, stop API writes and quiesce relevant model/OCR services during the approved migration window; the two independent backups are not atomic as a pair. Restore to configured paths with correct owner and permissions while API is stopped. Revoke or rotate sessions for migrated accounts as appropriate; do not publish backups. Validate account schema, login, admin role, history consent, artifacts and model endpoints before switching public traffic. In-memory jobs and sessions cannot be recovered simply by copying SQLite. Do not migrate personal research data without authorization.

## Troubleshooting

| Symptom | Check/action |
|---|---|
| 404 at port 3001 `/` | Use `/playground` for the default build or restart in root mode with the documented environment settings. |
| 308 at `/playground/` | Follow redirect with `curl -L`; normal trailing-slash normalization. |
| 500, `reading 'kind'` after rebuild | Compare build/runtime Next.js and React versions; use workspace lockfiles and rebuild; restore matching previous build if needed. |
| `workspace hoist directory is not a real directory` | Do not run pnpm install through a symlinked `node_modules` in a detached workspace. |
| Standalone warning | Use generated standalone server and copied static assets for new deployment; do not change a functioning live service without testing. |
| Login fails on empty DB | Check `display_name` and `google_sub` migration; verify API URL includes `/api/v1`. |
| 401 / 403 | Session expired, role missing or consent not granted; inspect gateway response, sign in again. |
| Model connection refused/timeout | Check actual configured addresses, firewall, model processes and resource availability from gateway/web hosts. |
| News direct proxy works but UI fails | Test authenticated `/playground/api/v1/news/*`, inspect gateway logs and response; direct proxy bypasses gateway. |
| OCR text or DOCX unavailable | Verify `/process-ocr`, session ID and upstream image/DOCX routes; inspect server-side OCR URL. |
| Completion model not found | Check Ollama `/api/tags` and UI-selected identifier; obtain required model. |
| Microphone unavailable | Use HTTPS or localhost and grant microphone permission; verify WebSocket routing. |
| CSS changes absent | Confirm import, successful build/restart and correct public base path; hard refresh with Ctrl+Shift+R. |
| 422 | Check request fields and multipart versus JSON formats against OpenAPI. |

```bash
sudo journalctl -u thamizhi-web.service -n 80 --no-pager
sudo journalctl -u thamizhi-api.service -n 80 --no-pager
systemctl is-active thamizhi-web.service thamizhi-api.service
ss -ltn | grep -E ':3001|:8002'
curl -fsS http://127.0.0.1:8002/health/ready
curl -sL -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3001/playground/
```

Redact tokens, credentials, private user data and sensitive request content from diagnostics. Do not restart the entire host to fix a frontend problem.

## Known limitations and release checklist

The current application is a research platform, not a certified production security architecture. The older `docs/architecture.md` and `docs/roadmap.md` describe planned infrastructure and should not be interpreted as implemented functionality. Before deployment to a new shared environment:

- [ ] Obtain the original `uv.lock`, complete repository, model service code/checkpoints and verified deployment instructions.
- [ ] Apply and test the account schema migration on a fresh database.
- [ ] Configure all provider endpoints; no reliance on original private network defaults.
- [ ] Confirm API and web dependencies are locked, consistent and security-reviewed.
- [ ] Disable developer authentication; review password signup and Google account creation policy.
- [ ] Review direct CeyNews rewrites and OCR handlers: they do not enforce the same gateway authentication before forwarding; restrict or add authorization/rate limiting and enforce ownership of OCR sessions/downloads before public release.
- [ ] Review ASR WebSocket authentication: current session lookup and token-refresh checks are not equivalent to full authenticated token validation; do not expose unreviewed streaming routes.
- [ ] Review artifact ownership enforcement, upload validation, model allowlists, CORS methods, log privacy, retention and deletion behavior. Add CSRF/XSS and rate-limit protections appropriate to the actual session model.
- [ ] Verify TLS, firewall, upload limits, reverse proxy timeouts and WebSocket behavior.
- [ ] Test local/Google login, logout, admin role checks, consent and history behavior.
- [ ] Test all seven UI tools end-to-end in English/Tamil interface modes, and supported input languages; check download, feedback and mobile layouts.
- [ ] Test recovery from failed build, database backup/restore and model service outage.
- [ ] Document model licenses, dataset permissions and approved hardware/resource requirements.

### Documentation provenance

Reviewed source: the supplied `thamizhi-full-source.txt` export (112 named files), including `README.md`, Makefile, Python settings/routers/providers, web configuration/API clients/panels, Compose, workspace manifests and tests. Deployment evidence: supplied December 15, 2026 SSH logs, `thamizhi-web.service`, Next.js build results and direct/proxy CeyNews tests. Original live API unit, actual environment file values, reverse proxy configuration, full Python lockfile, external model service implementations/weights, and actual environment inventory were not provided. The proposed clean-install migration, systemd standalone template and proxy example require validation on a new host. No changes to application code or live server were made during this documentation review.

## Maintainers and research

Language Technology Group, University of Jaffna. Research publications and repositories are linked within each relevant tool. Consult the maintainers for access to model artifacts, approved deployment configurations and licensing. No repository-wide license or distribution permission was established by the supplied source export.

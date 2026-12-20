# Thamizhi AI Playground

Set up and run the Playground locally on a fresh Ubuntu machine. Run the commands in an Ubuntu Bash terminal.

## 1. Install prerequisites

```bash
sudo apt update
sudo apt install -y git curl ca-certificates build-essential sqlite3
```

Install Node.js 22 and pnpm:

```bash
curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.7/install.sh | bash
source "$HOME/.nvm/nvm.sh"
nvm install 22
npm install -g pnpm@12.14.0
```

Install uv and Python 3.12:

```bash
curl -LsSf https://astral.sh/uv/install.sh | sh
export PATH="$HOME/.local/bin:$PATH"
uv python install 3.12
```

Check that each tool prints its version:

```bash
git --version
node --version
pnpm --version
uv --version
```

## 2. Clone the repository and install dependencies

```bash
mkdir -p ~/applications
cd ~/applications
git clone --branch main https://github.com/LTG-UoJ/Thamizhi-Playground.git
cd Thamizhi-Playground

uv sync --locked --extra dev --package modular-ai-playground-api
pnpm install --frozen-lockfile
```

## 3. Create the local configuration

Run this block from the repository root on a fresh checkout:

```bash
cat > apps/api/.env <<'EOF'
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
EOF

cat > apps/web/.env.local <<'EOF'
NEXT_PUBLIC_BASE_PATH=
NEXT_PUBLIC_API_BASE_URL=/api/v1
NEXT_PUBLIC_GOOGLE_CLIENT_ID=
OCR_BACKEND_URL=http://127.0.0.1:8768
OCR_AUDIT_URL=http://127.0.0.1:8002/api/v1/ocr/audit
CEYNEWS_CATEGORY_API_URL=http://127.0.0.1:8766
CEYNEWS_HEADLINE_API_URL=http://127.0.0.1:8767
EOF
```

## 4. Initialize the account database

On a fresh checkout, run this before starting the API:

```bash
cd ~/applications/Thamizhi-Playground/apps/api

uv run --locked python - <<'PY'
from contextlib import closing
from app.core import accounts

with closing(accounts._connect()) as db, db:
    columns = {row["name"] for row in db.execute("PRAGMA table_info(users)")}
    if "display_name" not in columns:
        db.execute("ALTER TABLE users ADD COLUMN display_name TEXT")
    if "google_sub" not in columns:
        db.execute("ALTER TABLE users ADD COLUMN google_sub TEXT")
    db.execute(
        "CREATE UNIQUE INDEX IF NOT EXISTS users_google_sub_unique "
        "ON users(google_sub) WHERE google_sub IS NOT NULL"
    )

print("Account schema ready")
PY
```

## 5. Choose a local administrator account

After you see `Account schema ready`, choose one option. Run the account commands from `apps/api`.

**Option A — Create a new administrator.** Replace `<newadminname>` with your chosen username. Enter a password of at least eight characters twice when prompted.

```bash
uv run --locked python -m app.core.accounts create '<newadminname>' --admin
```

**Option B — Use an existing administrator.** Check the accounts in this installation's database:

```bash
uv run --locked python -m app.core.accounts list
```

If your existing account, for example `admin9`, appears with the `admin` role, sign in with its current password. A fresh checkout needs its own local account.

## 6. Start the API and frontend

In the **first terminal**, start the API:

```bash
cd ~/applications/Thamizhi-Playground/apps/api
uv run --locked uvicorn app.main:app --host 127.0.0.1 --port 8002
```

Wait for `Application startup complete`. In a **second terminal**, start the frontend:

```bash
source "$HOME/.nvm/nvm.sh"
nvm use 22
cd ~/applications/Thamizhi-Playground
NEXT_PUBLIC_BASE_PATH='' NEXT_PUBLIC_API_BASE_URL=/api/v1 pnpm --dir apps/web exec next dev --hostname 127.0.0.1 --port 3001
```

Keep both terminals open while using the app.

## 7. Open and test the app

Once Next.js says `Ready`, open [http://localhost:3001/](http://localhost:3001/) and sign in with your local administrator account. Try **Phonetic Transcription** first.

You can check both services from a third terminal:

```bash
curl -fsS http://127.0.0.1:8002/health/ready
curl -fsS -o /dev/null -w 'Web HTTP %{http_code}\n' http://localhost:3001/
```

Text to Speech, Speech to Text, and Text Completion use mock providers in this setup. The OCR screen and both news tools use separate services.

# SOA JAAGO | Local setup

Extract the ZIP first. Open the **SOA_JAAGOO** folder in VS Code. It contains `backend`, `soa-jaago` and this guide. Start each new terminal in this folder.

These instructions use Windows PowerShell, Python 3.12 with the Python launcher, and Node.js 22.12 or newer with npm. Connect to the internet for packages, fonts and Google sign-in. SQLite is included with Python. The three admin accounts are already in `backend/db.sqlite3`.

## 1. Install the backend once

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

In that terminal, run the following block once on a fresh extraction. It creates a local development configuration from the template and generates two private keys on this computer. The last line applies any pending database migrations. Keep the supplied database in place.

```powershell
Copy-Item .env.example .env
@'
from dotenv import set_key
from secrets import token_urlsafe
for name, value in {
    "SECRET_KEY": token_urlsafe(64),
    "QR_SECRET_KEY": token_urlsafe(48),
    "MAIN_ADMIN_EMAIL": "main@soajaago.com",
    "CAPTCHA_DEV_BYPASS": "true",
    "ADMIN_PRINT_LOGIN_CODES": "true",
    "EMAIL_HOST": "",
    "GOOGLE_CLIENT_ID": "252935485207-drtn6gu9dhvh6kgo4imfbd8dh96htl0v.apps.googleusercontent.com",
}.items():
    set_key(".env", name, value)
'@ | .\.venv\Scripts\python.exe -
.\.venv\Scripts\python.exe manage.py migrate
```

The local human check and terminal delivery are for a private development machine only. Keep `ADMIN_TAILNET_HOST` and `ADMIN_DOOR_KEY` unset for this setup.

## 2. Install the website and admin portal once

Open a new terminal at the project root.

```powershell
cd soa-jaago
npm.cmd ci
Copy-Item .env.local.example .env.local
..\backend\.venv\Scripts\python.exe -c "from dotenv import set_key; set_key('.env.local','NEXT_PUBLIC_GOOGLE_CLIENT_ID','252935485207-drtn6gu9dhvh6kgo4imfbd8dh96htl0v.apps.googleusercontent.com')"
```

The website and API use the same public Google OAuth client ID. For member login, the provider must allow `http://localhost:5173` as a JavaScript origin. If using your own Google OAuth web client, replace the client ID in both files and restart both servers. Admin sign-in works independently of Google.

## 3. Start the project each time

Open three terminals at the project root. Leave each running. If a terminal is already in the indicated folder, skip its first line.

**Terminal 1 - Django API and local sign-in emails**

```powershell
cd backend
.\.venv\Scripts\python.exe manage.py runserver
```

**Terminal 2 - public site and member dashboard**

```powershell
cd soa-jaago
npm.cmd run dev
```

Open [the website](http://localhost:5173/). Use localhost consistently in the browser.

**Terminal 3 - admin portal**

```powershell
cd soa-jaago
npm.cmd run dev:admin
```

Open [admin sign-in](http://localhost:5174/login) and follow [accounts.md](accounts.md). Tailscale is optional for remote private access. Local use needs only this laptop. Each extracted database is independent.

## If something looks wrong

- The API root on port 8000 can return 404. Use 5173 for the website and 5174 for administration.
- If port 5174 is busy, stop the other admin server with Ctrl+C before restarting it.
- If a code is missing, check the email spelling in accounts.md and look in Terminal 1. A 200 response can also mean the request limit was reached.
- If sign-in settings differ from this guide, check for existing environment variables in your terminal. They take precedence over the backend file.
- To stop, press Ctrl+C in each server terminal. Keep the database and local settings for the next session.

See [working.md](working.md) for the pages and how the roles work together.

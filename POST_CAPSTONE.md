# NovaPay — Post-Capstone Roadmap

Work to be done after report submission. Each phase builds on the previous.
All timelines are for solo dev with AI assistance — not enterprise estimates.

---

## Phase A — Near-Term (1–2 weekends)

### A1. One-Tap Login via Refresh Tokens
**What:** Returning users stay logged in across browser sessions without re-entering credentials.  
**How:**
- Replace UUID session tokens in `backend/auth.py` with signed JWTs using `python-jose`
- Issue two tokens on login: short-lived access token (60 min) + long-lived refresh token (7 days)
- Store refresh token in HttpOnly cookie via FastAPI `Response.set_cookie(httponly=True, secure=True, samesite="strict")`
- Add `POST /api/refresh` endpoint — frontend calls this silently on load if access token is expired
- Frontend: remove token from `localStorage`, keep access token in React state only

**Files to touch:** `backend/auth.py`, `backend/main.py`, `src/App.tsx`  
**Dependency:** None — can start immediately

---

### A2. Password Hashing (bcrypt)
**What:** Stop storing plaintext passwords in `users.json`.  
**How:**
- `pip install passlib[bcrypt]`
- In `auth.py`: replace `user["password"] != password` with `passlib.context.verify(password, user["password_hash"])`
- One-time migration: hash all 5 existing passwords in `users.json` and rename field to `password_hash`
- Update `add_user()` to hash before writing

**Files to touch:** `backend/auth.py`, `backend/users.json`  
**Dependency:** None — can do alongside A1

---

### A3. Transactional Email Notifications
**What:** Send emails on registration, payment approval, decline, and review escalation.  
**How:**
- Sign up for [Resend](https://resend.com) free tier (3,000 emails/month, no credit card)
- `pip install resend`
- Create `backend/email_service.py` with async send functions:
  - `send_registration_email(name, email)`
  - `send_payment_receipt(name, email, amount, masked_card, tx_id, decision)`
  - `send_guest_subscribe_prompt(email, tx_id)` — includes registration link
- Wire into `main.py` as `background_tasks.add_task(send_payment_receipt, ...)` after checkout pipeline — same pattern as Tier-5
- Add `RESEND_API_KEY` to `backend/.env.example`

**Files to touch:** `backend/email_service.py` (new), `backend/main.py`, `backend/.env.example`  
**Dependency:** A2 (need to know if user is registered or guest)

---

## Phase B — Medium-Term (2–4 weekends)

### B1. Guest Checkout Path
**What:** Users can pay without creating an account.  
**How:**
- Add a "Continue as Guest" button on `LoginPage.tsx` that bypasses auth and sets a guest session flag
- Guest session has no role gating — renders the Customer view only
- On checkout submission, attach `isGuest: true` to the request body
- In `main.py`, skip auth check for `/api/checkout` (already unauthenticated) but log guest email separately
- After APPROVED result, show subscription prompt card with pre-filled email

**Files to touch:** `src/components/LoginPage.tsx`, `src/App.tsx`, `backend/main.py`  
**Dependency:** A3 (guest subscribe email)

---

### B2. Subscription Tiers
**What:** Guest / Standard / Merchant tiers with different capabilities.  
**How:**
- Add `subscription_tier` field to `users.json` user records: `"guest"`, `"standard"`, `"merchant"`
- Gate features in frontend by tier (merchant gets webhook config UI, standard gets payment history)
- Add `GET /api/transactions/mine` endpoint that filters by authenticated user's email
- Merchant tier: show webhook endpoint config field in admin settings

**Files to touch:** `backend/users.json`, `backend/auth.py`, `backend/main.py`, `src/App.tsx`  
**Dependency:** B1

---

### B3. Webhook Event Delivery
**What:** Merchants receive HTTP POST notifications for each payment state change.  
**How:**
- Add `WebhookStore` to `backend/db.py` — dict of `merchant_id → endpoint_url`
- Create `backend/webhook_service.py`:
  - Signs payload with `HMAC-SHA256` using `NOVAPAY_WEBHOOK_SECRET` from `.env`
  - Posts to registered endpoint with `httpx.AsyncClient`
  - Retries 3x with exponential backoff (30s, 5min, 30min) on failure
- Events to emit: `payment.approved`, `payment.declined`, `payment.review_queued`, `payment.audit_complete`
- Wire into `main.py` as BackgroundTask after each state transition
- Add webhook endpoint registration UI in merchant admin view

**Files to touch:** `backend/webhook_service.py` (new), `backend/db.py`, `backend/main.py`, `src/App.tsx`  
**Dependency:** B2 (need merchant tier to know who gets webhooks)

---

## Phase C — Longer-Term (3–5 weekends for code; compliance separate)

### C1. TOTP Multi-Factor Authentication
**What:** 6-digit authenticator app code as second factor on login.  
**How:**
- `pip install pyotp qrcode[pil]`
- Add `totp_secret` and `mfa_enabled` fields to user records
- Add `POST /api/mfa/enrol` — generates TOTP secret, returns QR code as base64 PNG
- Add `POST /api/mfa/verify` — validates 6-digit code, marks `mfa_enabled: true`
- Update `POST /api/login` — if `mfa_enabled`, return `{"mfa_required": true, "partial_token": "..."}` instead of full session token; require TOTP code to complete login
- Frontend: add MFA setup screen in account settings, and TOTP input step in login flow
- Enforce mandatory for `admin`, `engineer`, `fraud_analyst` roles; opt-in for `customer`

**Files to touch:** `backend/auth.py`, `backend/main.py`, `src/components/LoginPage.tsx`, `src/App.tsx`  
**Dependency:** A1 (JWT), A2 (bcrypt) — do these first

---

### C2. WebAuthn / FIDO2 Biometric Login
**What:** Face ID / Touch ID / Windows Hello as password replacement on enrolled devices.  
**How:**
- `pip install py-webauthn`
- Add `POST /api/webauthn/register/begin` and `/complete` — generates challenge, stores public key credential
- Add `POST /api/webauthn/login/begin` and `/complete` — issues challenge, verifies assertion
- Store credential public key + credential ID per user in `users.json` (or Postgres when migrated)
- Frontend: call `navigator.credentials.create()` for registration, `navigator.credentials.get()` for login
- Add "Set up biometric login" opt-in button in account settings (consent gate — log timestamp + user ID)
- Note: requires HTTPS in production; works on `localhost` for development

**Files to touch:** `backend/auth.py`, `backend/main.py`, `src/App.tsx`, new `src/components/BiometricSetup.tsx`  
**Dependency:** C1 (MFA infrastructure), A1 (JWT sessions)

---

### C3. PostgreSQL Migration
**What:** Replace in-memory `DatabaseStore` and `users.json` with persistent Postgres.  
**How:**
- `pip install sqlalchemy[asyncio] asyncpg alembic`
- Create `backend/database.py` with async SQLAlchemy engine
- Define models: `users`, `transactions`, `webhook_registrations`, `webauthn_credentials`
- Replace `DatabaseStore` methods with async SQLAlchemy queries
- Run `alembic init` and write migration scripts
- Add `DATABASE_URL` to `.env.example`
- Docker Compose file for local Postgres instance

**Files to touch:** `backend/db.py`, `backend/auth.py`, new `backend/database.py`, `backend/alembic/`  
**Dependency:** Can be done in parallel with C1/C2 — just swap the data layer

---

## GitHub Cleanup (Do This First, Before Any Phase)

These are blocking the repo from being portfolio-ready:

- [ ] Delete `server/` folder and `server.ts` (original TypeScript prototype)
- [ ] Remove dead `package.json` deps: `express`, `@types/express`, `tsx`, `esbuild`, `@google/genai`, `dotenv`
- [ ] Add `.env` to `.gitignore` (verify it's not already committed)
- [ ] Verify no API keys are in git history (`git log -S "sk-"` etc.)
- [ ] Write a proper `README.md` with setup instructions, architecture diagram, and demo screenshots
- [ ] Tag the capstone submission commit: `git tag v1.0.0-capstone`

---

## Quick Reference — New Environment Variables Needed

| Variable | Phase | Provider |
|----------|-------|----------|
| `RESEND_API_KEY` | A3 | resend.com (free tier) |
| `JWT_SECRET_KEY` | A1 | Generate: `openssl rand -hex 32` |
| `NOVAPAY_WEBHOOK_SECRET` | B3 | Generate: `openssl rand -hex 32` |
| `DATABASE_URL` | C3 | `postgresql+asyncpg://user:pass@localhost/novapay` |

All go in `backend/.env` (gitignored) and `backend/.env.example` (committed, with placeholder values).

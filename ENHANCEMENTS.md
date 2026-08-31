# NovaPay — Enhancement Backlog

Reorganized by execution priority. Items marked ✅ are complete.

Source documents: CLAUDE.md, PLAN.md, POST_CAPSTONE.md, NovaPay Gap Analysis v3, Phase 4 & 5 Report Future Recommendations.

---

## Tier 1 — Functional (App Is Broken Without These)

Blocking issues or missing core features. Without these, a customer cannot use the app reliably, or the feature set is too thin to be meaningful.

| # | Item | Why It's Blocking |
|---|------|-------------------|
| FB1 | **CustomerView crash on failed checkout** | `undefined.replace()` TypeError when backend returns non-ok response. Decision disappears and redirects to login. Broken for any validation error path. |
| C1 | **My Payments tab** | A payment portal with no way to see your own transaction history is incomplete. Core feature of every real payment system (Stripe, PayPal). Read-only list filtered by logged-in user's email. |
| C3 | **Payment confirmation screen** | Decision result flashes and disappears immediately after submission. Customer literally cannot read their result. Show: decision badge, transaction ID, amount, masked card, "Make Another Payment" button. |

---

## Tier 2 — Professional GitHub / Demo / Interview Ready

These are things a hiring manager, senior engineer, or interviewer would catch during a code walkthrough or live demo. Fix before any public showcase.

### Security (would fail a code review instantly)

| # | Item | Risk If Missing |
|---|------|-----------------|
| S5 | **Password hashing (bcrypt/passlib)** | `users.json` stores plaintext passwords. First thing a security-aware reviewer checks. Instant red flag. `pip install passlib[bcrypt]`, migrate existing 5 passwords to `password_hash`. |
| S3 | **JWT auth + refresh tokens** | Current auth sends `role` as plain string in request body — trivially spoofable by editing the request. Replace with signed JWTs (`python-jose`): 60-min access token + 7-day refresh token in HttpOnly cookie. Add `POST /api/refresh`. New env var: `JWT_SECRET_KEY`. |
| S4 | **CVV audit (grep pass)** | Quick `grep -r "cvv"` across all logger calls. Shows diligence. Currently masked as `***` in output but unverified. |
| B4 | **API rate limiting** | Interviewers always ask "what stops someone from hammering `/api/checkout`?" Add `slowapi`, cap at 10 req/min per IP. |

### Customer portal completeness

| # | Item | Notes |
|---|------|-------|
| C2 | **My Account tab** | Completes the 3-tab customer portal (New Payment + My Payments + My Account). Shows prefill profile from `GET /api/prefill?email=`. Read-only. |
| S8 | **Saved payment methods + one-click checkout** | After APPROVED, persist Tier-4 HMAC token + masked card + brand to `users.json` under the user's record. On checkout load, if saved cards exist, show a "Use saved card" dropdown — selecting one skips re-entry; Tier 4 detects pre-tokenised input. Raw PAN never stored. Depends on **S3** (proper user identity required before cards can safely be scoped per-user). |
| N1 | **Transactional email notifications (Resend)** | Makes NovaPay feel like a real payment gateway. Four templates: payment receipt (APPROVED / DECLINED / REVIEW_QUEUE variants) + registration welcome + guest subscribe prompt after APPROVED. Runs as FastAPI `BackgroundTask` alongside Tier 5 — zero latency impact. `RESEND_API_KEY` in `.env` only, never hardcoded. Fallback: silent skip if key missing. Free tier (3,000 emails/month, no card). |

### Testing & CI (no tests = amateur hour on GitHub)

| # | Item | Notes |
|---|------|-------|
| T1 | **Run existing pytest suite + fix failures** | Tests were written but not verified against current codebase. Run `pytest backend/tests/` and fix any import or assertion errors. |
| T2 | **HMAC-SHA256 tokenization test** | Assert `hmac.new(...)` is used and same PAN + different key produces different token. |
| T3 | **Three-tier amount risk test** | $1,500 → +10, $15,000 → +20, $55,000 → +65. Verify scores and decisions. |
| T4 | **GitHub Actions CI** | `.github/workflows/test.yml` — `pip install -r requirements.txt && pytest` on every push. Makes repo look production-ready. |

### Developer experience

| # | Item | Notes |
|---|------|-------|
| B3 | **Expanded fraud vector library** | Tier-5 local heuristics currently static. Add: (1) 180-day velocity window — count same email/card transactions, flag if above threshold; (2) screen resolution + timezone vs. billing address anomaly; (3) disposable email provider detection (mailinator, guerrillamail, etc.). All three referenced in Phase 4 & 5 report Future Recommendations. |
| B6 | **OpenAPI docs polish** | `/docs` is the first URL an engineer hits on a FastAPI project. Add `title`, `description`, `version`, per-endpoint summaries and tags. |
| B7 | **Health check endpoint** | `GET /api/health` returning `{"status": "ok", "version": "1.0.0"}`. Standard for any production service. |
| D3 | **Architecture diagram in README** | Mermaid pipeline diagram (Tier 1 → 4 → 2+3 parallel → 5 background). Directly impressive to any interviewer. Source already in PLAN.md. |

---

## Tier 3a — Best Future Enhancements (Strong Candidates — Seriously Consider)

Real-world features that make NovaPay genuinely production-like. These are directly referenced in the capstone report or POST_CAPSTONE.md and make a strong portfolio story.

| # | Item | Why It Matters |
|---|------|----------------|
| B2 | **Persistent risk blacklist** | Fundamental fraud feature: auto-decline repeat offenders by IP / masked card / email. Tier 1 checks list before any processing. Identified in Gap Analysis (Gap #2). |
| B8 | **Merchant webhook event delivery** | Every real payment gateway has this. HMAC-SHA256 signed HTTP POST callbacks to merchant endpoints. Events: `payment.approved`, `payment.declined`, `payment.review_queued`, `payment.audit_complete`. 3× retry with exponential backoff. `NOVAPAY_WEBHOOK_SECRET` in `.env`. Documented in POST_CAPSTONE.md B3. |
| S6 | **TOTP MFA (authenticator app)** | 6-digit second factor on login. `pip install pyotp qrcode[pil]`. Mandatory for `admin`, `engineer`, `fraud_analyst`; opt-in for `customer`. Login returns `{"mfa_required": true}` + partial token until TOTP verified. Documented in POST_CAPSTONE.md C1. Depends on S3 + S5. |
| C4 | **Guest checkout path** | "Continue as Guest" on LoginPage bypasses auth. After APPROVED, show subscribe prompt with pre-filled email. Documented in POST_CAPSTONE.md B1. Depends on N1 (guest subscribe email). |
| B9 | **PostgreSQL + Redis migration** | Phase 4 & 5 report explicitly specifies PostgreSQL (transactional data) + Redis (user profile cache for Tier-2 prefill). Async SQLAlchemy + `asyncpg` + Alembic migrations + Docker Compose for local instances. New env vars: `DATABASE_URL`, `REDIS_URL`. Documented in POST_CAPSTONE.md C3. |
| O1 | **LangSmith tracing** | Traces Groq (Tier 3) and Gemini (Tier 5) calls for model drift detection. Alerts when risk score distribution deviates from baseline. Referenced in Phase 4 & 5 report Future Recommendations. |
| O2 | **Datadog dashboards** | Per-tier latency tracking: Tier-1 validation, Tier-4 tokenisation, Tier-2/3 parallel block, Tier-5 background audit. Referenced in Phase 4 & 5 report Future Recommendations. Complements B5. |

---

## Tier 3b — Okayish (Nice If Done, Fine If Not)

Good engineering, but low incremental value for a demo or portfolio at this stage. Defer until everything above is done.

| # | Item | Notes |
|---|------|-------|
| F2 | **Biometric Lab read-only tab in customer view** | Polish. Engineer view already shows this; adding it to customer view improves transparency story but doesn't change functionality. |
| C5 | **Subscription tiers (guest / standard / merchant)** | `subscription_tier` field on user records gates features by tier. Business model complexity. Needed before B8 (webhooks need a merchant tier) but not urgent. |
| S7 | **WebAuthn / FIDO2 biometric login** | Face ID / Touch ID / Windows Hello as password replacement. Impressive but complex. Requires HTTPS in production. Far future. Documented in POST_CAPSTONE.md C2. |
| S9 | **AWS Nitro Enclave deployment** | Cryptographic compute isolation — no cloud provider personnel can access plain-text card data. Infra-only concern; no code change until cloud migration. Referenced in Phase 4 & 5 report. |
| B5 | **Structured JSON logging** | Replace `logger.warning(...)` with `python-json-logger`. Important for log aggregation (Datadog, CloudWatch) in production; low impact for portfolio showcase. |
| T5 | **Playwright E2E tests** | Written but need a running server to validate. Secondary to pytest. Document how to run in README when server is live. |
| D4 | **CONTRIBUTING.md** | Standard open-source file. Minimal impact for a solo capstone project. |

---

## Completed ✅

| # | Item |
|---|------|
| H1 | Delete `server/` folder and `server.ts` |
| H2 | Write README.md |
| H3–H6 | Fix .gitignore, git init, package.json name/version, CLAUDE.md accuracy pass |
| B1 | Fix seed data `encryptionAlgorithm` field (SHA-256 → HMAC-SHA256) |
| S1 | HMAC_SECRET startup validation |
| S2 | CORS lockdown |
| F1 | Analytics drill-down slide-out panel |
| F3 | Live Protection Ledger filter/search + duplicate-ID / React key reconciliation fix |
| F4 | Forensic Memo loading skeleton |
| F5 | Dark/light mode toggle (incl. gradient overrides, Recharts SVG, root bg fix, contrast fixes) |
| F6 | Responsive layout mobile breakpoints |
| FB1 | CustomerView crash on failed checkout (`undefined.replace()` TypeError) |
| C1 | My Payments tab — customer transaction history filtered by email |
| C3 | Payment confirmation screen — persistent overlay + sessionStorage + Session Security Profile |
| T1 | pytest suite verified + `autouse` fixture for test isolation |

---

## Report Corrections (Separate Track — Code-Independent)

Edits to the capstone PDF, not the codebase. Do these when revising the report submission.

| # | Severity | Item |
|---|----------|------|
| R1 | 🔴 HIGH | Table 2 Tier 3: remove MFA claim |
| R2 | 🔴 HIGH | Table 2 Tier 5: remove blacklist claim |
| R3 | 🔴 HIGH | Table 5: fix test count (7 → 11), fix "+1" typo, add $55k and paste scenarios |
| R4 | 🔴 HIGH | Table 8: replace single amount row with three tiered rows |
| R5 | 🔴 HIGH | Figures 7–11: retake all screenshots from live system |
| R6 | 🔴 HIGH | Add new section 5.6 Role-Based Access Control |
| R7 | 🟡 MED | Tier 3 code snippet: fix model name + env-var key + 100ms timeout explanation |
| R8 | 🟡 MED | Table 2 Tier 5: soften 180-day velocity claim |
| R9 | 🟡 MED | All SHA-256 references → HMAC-SHA256 |
| R10 | 🟢 LOW | Table 8 caption typo: "Recallibration" → "Recalibration" |
| R11 | 🟢 LOW | Future Recommendations: add sentence about interim mock auth |
| R12 | 🟢 LOW | Executive Summary metrics: rephrase from past tense to projected |

---

## New Environment Variables Reference

All go in `backend/.env` (gitignored) and `backend/.env.example` (committed with placeholder values).

| Variable | Item | Provider / Generation |
|----------|------|-----------------------|
| `RESEND_API_KEY` | N1 | [resend.com](https://resend.com) — free tier |
| `JWT_SECRET_KEY` | S3 | `openssl rand -hex 32` |
| `NOVAPAY_WEBHOOK_SECRET` | B8 | `openssl rand -hex 32` |
| `DATABASE_URL` | B9 | `postgresql+asyncpg://user:pass@localhost/novapay` |
| `REDIS_URL` | B9 | `redis://localhost:6379` |

---

## Master Status Tracker

Last updated: August 2026. Update the Status column as items ship.

| ID | Item | Category | Status |
|----|------|----------|--------|
| H1 | Delete `server/` + `server.ts` | Housekeeping | ✅ Done |
| H2 | Write README.md | Housekeeping | ✅ Done |
| H3–H6 | .gitignore, git init, package.json, CLAUDE.md pass | Housekeeping | ✅ Done |
| B1 | Fix seed data `encryptionAlgorithm` (SHA-256 → HMAC-SHA256) | Backend | ✅ Done |
| S1 | HMAC_SECRET startup validation warning | Security | ✅ Done |
| S2 | CORS lockdown | Security | ✅ Done |
| FB1 | CustomerView crash on failed checkout | Bug Fix | ✅ Done |
| C1 | My Payments tab (customer transaction history) | Customer UX | ✅ Done |
| C3 | Payment confirmation screen (persistent overlay + sessionStorage) | Customer UX | ✅ Done |
| F1 | Analytics drill-down slide-out panel | Frontend | ✅ Done |
| F3 | Live Protection Ledger filter/search + duplicate-ID fix | Frontend | ✅ Done |
| F4 | Forensic Memo loading skeleton (Tier-5 pending state) | Frontend | ✅ Done |
| F5 | Dark/light mode toggle (full contrast + gradient + Recharts fixes) | Frontend | ✅ Done |
| F6 | Responsive layout / mobile breakpoints | Frontend | ✅ Done |
| T1 | pytest suite verified + autouse test isolation fixture | Testing | ✅ Done |
| S5 | Password hashing (bcrypt / passlib) | Security | ⏳ Pending |
| S3 | JWT auth + refresh tokens | Security | ⏳ Pending |
| S4 | CVV audit grep pass | Security | ⏳ Pending |
| B4 | API rate limiting (slowapi, 10 req/min per IP) | Backend | ⏳ Pending |
| C2 | My Account tab (prefill profile, read-only) | Customer UX | ⏳ Pending |
| S8 | Saved payment methods + one-click checkout | Customer UX | ⏳ Pending (needs S3) |
| N1 | Transactional email notifications (Resend) | Notifications | ⏳ Pending |
| T2 | HMAC-SHA256 tokenization pytest | Testing | ⏳ Pending |
| T3 | Three-tier amount risk score pytest | Testing | ⏳ Pending |
| T4 | GitHub Actions CI (test.yml on every push) | CI/CD | ⏳ Pending |
| B3 | Expanded fraud vector library (velocity, timezone, disposable email) | Backend | ⏳ Pending |
| B6 | OpenAPI docs polish (`/docs` titles, tags, summaries) | Dev UX | ⏳ Pending |
| B7 | Health check endpoint (`GET /api/health`) | Backend | ⏳ Pending |
| D3 | Architecture diagram in README (Mermaid pipeline) | Docs | ⏳ Pending |
| B2 | Persistent risk blacklist (IP / masked card / email) | Backend | ⏳ Pending |
| B8 | Merchant webhook event delivery (HMAC-signed callbacks) | Backend | ⏳ Pending |
| S6 | TOTP MFA (authenticator app) | Security | ⏳ Pending (needs S3+S5) |
| C4 | Guest checkout path | Customer UX | ⏳ Pending |
| B9 | PostgreSQL + Redis migration (SQLAlchemy async + Alembic + Docker) | Infrastructure | ⏳ Pending |
| O1 | LangSmith tracing (Groq + Gemini model drift detection) | Observability | ⏳ Pending |
| O2 | Datadog dashboards (per-tier latency) | Observability | ⏳ Pending |
| F2 | Biometric Lab read-only tab in customer view | Frontend | ⏳ Pending |
| C5 | Subscription tiers (guest / standard / merchant) | Customer UX | ⏳ Pending |
| S7 | WebAuthn / FIDO2 biometric login | Security | ⏳ Pending |
| S9 | AWS Nitro Enclave deployment | Infrastructure | ⏳ Pending |
| B5 | Structured JSON logging (python-json-logger) | Backend | ⏳ Pending |
| T5 | Playwright E2E tests | Testing | ⏳ Pending |
| D4 | CONTRIBUTING.md | Docs | ⏳ Pending |

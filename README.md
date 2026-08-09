# NovaPay Checkout Guard

**Westcliff University MSIT Capstone Project — Aarohi Agarwal, 2026**

A 5-tier asynchronous fraud detection and checkout optimization platform. NovaPay processes every checkout through a sequential + parallel agent pipeline covering input validation, PCI-DSS card tokenization, bank routing, behavioral biometric risk scoring, and forensic auditing — all before returning a decision to the frontend.

---

## Architecture Overview

```
POST /api/checkout
  │
  ├─ Tier 1 (sequential) ── Validate fields, flag suspicious IPs
  │     └─ FAILED → reject immediately, pipeline stops
  │
  ├─ Tier 4 (sequential) ── HMAC-SHA256 tokenize raw PAN → masked card
  │     └─ Raw PAN is discarded here. No AI tier ever sees it.
  │
  ├─ Tier 2 + Tier 3 (asyncio.gather — parallel)
  │     ├─ Tier 2: Bank routing by card brand, form prefill
  │     └─ Tier 3: Behavioral biometric risk scoring (Groq LLM, 100ms timeout)
  │
  ├─ Return JSONResponse to frontend  ← client receives decision here
  │
  └─ Tier 5 (FastAPI BackgroundTask — non-blocking)
        └─ Gemini 1.5 Flash forensic audit, writes result back to DB
```

### Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19 + TypeScript, Vite 6, Tailwind 4, Recharts, Framer Motion |
| Backend | Python FastAPI + Uvicorn (port 8000) |
| AI — Tier 3 | Groq SDK · `llama-3.1-8b-instant` · 100ms hard timeout |
| AI — Tier 5 | Google Generative AI SDK · `gemini-1.5-flash` · 15s background timeout |
| Card Tokenization | HMAC-SHA256 keyed with `HMAC_SECRET` (PCI-DSS Req. 3.5.1) |
| Data Store | JSON-backed (`backend/transactions.json`) — persists across restarts |
| Python | 3.9.5+ |

---

## Quick Start

### Prerequisites

- Python 3.9.5+
- Node.js 18+
- Free API keys (see [API Keys](#api-keys) below — no credit card needed)

### 1. Backend

```bash
cd backend
python -m venv venv

# Windows
venv\Scripts\activate
# macOS / Linux
source venv/bin/activate

pip install -r requirements.txt

# Configure environment
cp .env.example .env
# Edit .env and fill in your keys (see API Keys section below)

uvicorn main:app --reload --port 8000
```

### 2. Frontend

```bash
# In a separate terminal, from the repo root
npm install
npm run dev
# Vite starts on http://localhost:5173 and proxies /api → localhost:8000
```

### 3. Open the app

Navigate to **http://localhost:5173** and log in with one of the demo accounts below.

---

## API Keys

All keys are **free tier** — no credit card required.

| Key | Where to get it | Required? |
|-----|----------------|-----------|
| `GROQ_API_KEY` | [console.groq.com](https://console.groq.com) → API Keys | Optional (falls back to local heuristics) |
| `GEMINI_API_KEY` | [aistudio.google.com](https://aistudio.google.com) → Get API Key | Optional (falls back to local audit) |
| `HMAC_SECRET` | Generate: `python -c "import secrets; print(secrets.token_hex(32))"` | Recommended (dev fallback exists) |

> **Security note:** Keys live in `backend/.env` only. This file is gitignored. Never commit real keys.

---

## Demo Accounts

| Role | Email | Password | Access |
|------|-------|----------|--------|
| **Customer** | `customer@novapay.com` | `demo123` | Checkout form, own transaction history |
| **Engineer** | `engineer@novapay.com` | `demo123` | Full platform — telemetry, inspector, analytics |
| **Fraud Analyst** | `analyst@novapay.com` | `demo123` | Transaction queue, manual override |
| **Admin** | `admin@novapay.com` | `demo123` | All transactions read-only |
| **Auditor** | `auditor@novapay.com` | `demo123` | Forensic memos read-only |

Self-registration is available for the **Customer** role. Internal roles require an Admin to provision them.

---

## Features

### ✅ Implemented

#### Pipeline

- [x] **Tier 1 — Validation Router** — Schema validation, IP subnet flagging (TOR/VPN detection), rate-limit check. Rejects malformed payloads before any AI call.
- [x] **Tier 2 — Concierge Routing** — Routes by card brand BIN (Visa → Chase, Mastercard → Wells Fargo, Amex → Phoenix). Also handles form prefill (`GET /api/prefill?email=`) for returning customers — auto-fills name, address, city, ZIP.
- [x] **Tier 3 — Adaptive Risk Engine** — Two-phase design: local heuristics always run first (~30–70ms), then optionally blended with Groq LLM at 40% weight (100ms hard timeout). Scores 10 behavioral signals. Falls back to local if Groq is unavailable.
- [x] **Tier 4 — Compliance Guardrail** — HMAC-SHA256 card tokenization (keyed hash, enumeration-resistant). Raw PAN discarded before Tiers 2/3 run. Produces masked card (`xxxx-xxxx-xxxx-LAST4`) and `***` CVV.
- [x] **Tier 5 — Forensic Detective** — Gemini 1.5 Flash runs as a FastAPI BackgroundTask after the response is sent. Writes forensic memo back to the database. Can escalate a prior APPROVED to DECLINED if audit confirms fraud.
- [x] **Parallel execution** — Tiers 2 and 3 run concurrently via `asyncio.gather()`, minimizing total latency.
- [x] **Mock fallback pattern** — Every AI tier has a deterministic local fallback. System never crashes if Groq or Gemini is unavailable.

#### Behavioral Biometric Scoring (Tier 3)

| Signal | Score Delta | Rationale |
|--------|------------|-----------|
| Paste event detected (≥ 1) | +25 | Credential injection / card stuffing |
| Typing speed > 180 WPM | +15 | Physically impossible — macro |
| Zero keystroke variance | +30 | Bot-like mechanical precision |
| Bot mouse pattern | +40 | Strongest single fraud signal |
| Zero mouse movements | +20 | Headless browser |
| Jitter score > 80% | +15 | Synthetic mouse randomization |
| Zero jitter with movements | +20 | Replayed mouse path |
| Amount $1,000–$9,999 | +10 | Elevated value signal |
| Amount $10,000–$49,999 | +20 | Elevated monitoring |
| Amount ≥ $50,000 | +65 | Exceeds CNP ceiling → DECLINE |
| Base score | 10 | All transactions start here |

**Decision thresholds:** ≥ 75 → CRITICAL / DECLINE · ≥ 45 → HIGH / REVIEW · ≥ 25 → MEDIUM / REVIEW · < 25 → LOW / APPROVE

#### Authentication & Role-Based Access

- [x] **Login page** — Session-based auth, role determined at login
- [x] **Customer self-registration** — Any email can register as Customer
- [x] **Admin-provisioned roles** — Engineer, Fraud Analyst, Admin, Auditor require an Admin token to create
- [x] **5 role-gated views** — Each role sees only what it's authorized for (principle of least privilege)
- [x] **Fraud Analyst manual override** — `POST /api/transactions/{tx_id}/decision` allows APPROVED or DECLINED on any REVIEW_QUEUE transaction; override is logged with analyst identity and timestamp

#### Frontend Views

- [x] **Customer Checkout** — Clean checkout form with live risk result, transaction history
- [x] **Engineer Gateway** — Full checkout with biometric preset panel (Human / Bot / Paste), live telemetry readout, T2 CONCIERGE AUTO-FILLED badge, NEW CUSTOMER badge
- [x] **Biometric Lab** — Live keystroke dynamics, mouse trajectory analysis, session telemetry stats
- [x] **Orchestrator Inspector** — Step-by-step view of the 5-tier pipeline with per-tier latency
- [x] **Compliance Isolation Gate** — Tier 4 output: HMAC token (truncated), masked card, PCI-DSS status
- [x] **Forensic Detective Memo** — Tier 5 Gemini output: insight narrative, fraud vectors, audit score, cross-reference count
- [x] **Live Protection Ledger** — Real-time transaction feed with per-row latency, decision badge, timestamp
- [x] **Fraud Compliance Analytics** — Risk Score over Time (line chart), Precompiled Threat Vectors (bar chart), transaction table with threat index

#### Data & Persistence

- [x] **JSON-backed store** — `backend/transactions.json` persists across server restarts. Seed data written once on first run.
- [x] **9 seed transactions** — Cover all decision types (APPROVED, DECLINED, REVIEW_QUEUE) for immediate demo use
- [x] **Tier 5 write-back** — Gemini audit result is written back to the persisted store post-response

#### Testing

- [x] **Pytest unit tests** — `backend/tests/` covers Tier 1–4, auth, and DB layer
- [x] **Playwright E2E tests** — `tests/e2e/` covers all 5 role flows

---

### 🔄 In Progress / Planned

#### Enhancements (Near-Term)

- [ ] **Analytics drill-down** — Click a bar in the Threat Vectors chart to see the transactions that contributed to that vector (slide-out panel with IDs, timestamps, risk scores)
- [ ] **Persistent risk blacklist** — IP / masked card / email blocklist that auto-declines without scoring (survives restarts)
- [ ] **180-day velocity window** — Date-bounded query counting transactions per email/card; adds a risk signal above threshold
- [ ] **API rate limiting** — `slowapi` integration: cap `/api/checkout` at 10 req/min per IP
- [ ] **JWT authentication** — Replace plain-role session with signed JWT to prevent client-side role spoofing
- [ ] **CORS lockdown** — Restrict to configured origin (currently permissive for local dev)
- [ ] **GitHub Actions CI** — Automated pytest on every push

#### Frontend Polish

- [ ] **Live Protection Ledger filter** — Filter by decision type (APPROVED / DECLINED / REVIEW / all)
- [ ] **Forensic Memo loading skeleton** — Replace single-line pending text with animated skeleton card
- [ ] **Responsive layout** — Mobile breakpoint pass
- [ ] **Dark / light mode toggle**

#### Production Hardening (Future)

- [ ] **PostgreSQL integration** — Replace JSON file store with a real database (Alembic migrations included)
- [ ] **OAuth 2.0 / OpenID Connect** — Replace mock auth with production identity provider
- [ ] **AWS Nitro Enclave deployment** — Hardware-level PCI-DSS isolation for card tokenization
- [ ] **LangSmith / Datadog observability** — Trace every LLM call, alert on score drift
- [ ] **RLHF-tuned risk weights** — Calibrate Tier 3 scoring from labeled fraud data rather than industry benchmarks

---

## API Reference

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/api/status` | None | Health check + version |
| `POST` | `/api/login` | None | Authenticate, returns session role |
| `GET` | `/api/me` | Session | Current user info |
| `POST` | `/api/logout` | Session | Clear session |
| `POST` | `/api/register` | None / Admin | Register new user (Customer: open; other roles: Admin only) |
| `GET` | `/api/prefill` | Session | `?email=` — returns saved profile for prefill |
| `GET` | `/api/transactions` | Session | List all transactions (filtered by role) |
| `POST` | `/api/transactions/clear` | Admin | Wipe transaction store and reseed |
| `POST` | `/api/transactions/{id}/decision` | Fraud Analyst | Manual override: `{"decision": "APPROVED"\|"DECLINED"}` |
| `POST` | `/api/checkout` | Session | Run full 5-tier pipeline |

FastAPI auto-generates interactive docs at **http://localhost:8000/docs** when the backend is running.

---

## Project Structure

```
novapay-checkout-guard/
├── backend/
│   ├── main.py                  # FastAPI app, pipeline orchestrator, auth endpoints
│   ├── models.py                # Pydantic v2 models (snake_case → camelCase JSON)
│   ├── db.py                    # DatabaseStore (JSON-backed), UserProfileStore, seed data
│   ├── transactions.json        # Runtime persistence (auto-generated, gitignored)
│   ├── requirements.txt
│   ├── .env                     # Real keys — gitignored
│   ├── .env.example             # Template — committed
│   └── agents/
│       ├── tier1_router.py      # Validation + IP flagging
│       ├── tier2_concierge.py   # Bank routing + prefill
│       ├── tier3_risk.py        # Biometric risk score + Groq LLM
│       ├── tier4_compliance.py  # HMAC-SHA256 tokenization
│       └── tier5_auditor.py     # Forensic audit + Gemini
├── src/
│   ├── App.tsx                  # Main UI, checkout form, all role views
│   ├── types.ts                 # TypeScript interfaces mirroring Pydantic models
│   └── components/
│       ├── AnalyticsDashboard.tsx
│       ├── BiometricLab.tsx
│       └── Header.tsx
├── backend/tests/               # Pytest unit tests (Tier 1–4, auth, DB)
├── tests/e2e/                   # Playwright end-to-end tests (all 5 roles)
├── vite.config.ts               # Proxies /api → localhost:8000
├── CLAUDE.md                    # Codebase context for AI-assisted development
├── ENHANCEMENTS.md              # Full backlog with priorities
└── README.md                    # This file
```

---

## Running Tests

### Unit Tests (Pytest)

```bash
cd backend
source venv/bin/activate   # or venv\Scripts\activate on Windows
pytest tests/ -v
```

### End-to-End Tests (Playwright)

```bash
# Both servers must be running first (see Quick Start)
npx playwright test
npx playwright show-report   # view detailed results
```

---

## Security Design

- **PAN isolation** — Raw card number is processed only by Tier 4. All downstream tiers receive only the masked card (`xxxx-xxxx-xxxx-LAST4`) and HMAC token.
- **HMAC-SHA256 tokenization** — Keyed hash means an attacker with the token database cannot enumerate card numbers without the secret key.
- **Key management** — `HMAC_SECRET` loaded from environment. In production: AWS Secrets Manager / Azure Key Vault.
- **No AI sees card data** — Groq and Gemini prompts contain only behavioral telemetry and masked card. Verified by code inspection.
- **Deterministic fallback** — System never fails open; local heuristics always produce a decision even if both AI services are down.

---

## License

MIT — see [LICENSE](LICENSE) for details.

---

*Built as a Westcliff University MSIT Capstone Project, 2026.*

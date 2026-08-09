# NovaPay Multi-Agent System — Claude Context

Westcliff University MSIT Capstone Project (Aarohi Agarwal, 2026).
A 5-tier asynchronous fraud detection and checkout optimization platform.

## What This Is

NovaPay processes checkout requests through a sequential + parallel agent pipeline that performs
input validation, PCI-DSS card tokenization, bank routing, behavioral biometric risk scoring, and
async forensic auditing — all before returning a fraud decision to the frontend.

## Stack

| Layer | Tech |
|-------|------|
| Frontend | React 19 + TypeScript, Vite 6, Tailwind 4, Recharts, Framer Motion |
| Backend | Python FastAPI + Uvicorn (port 8000) |
| AI — Tier 3 | Groq SDK, model `llama-3.1-8b-instant` (real-time, 100ms timeout) |
| AI — Tier 5 | Google Generative AI SDK, model `gemini-1.5-flash` (background, 15s timeout) |
| Data store | JSON-backed (`backend/transactions.json`) — persists across restarts; seeds once on first run |
| Card tokenization | HMAC-SHA256 (keyed with `HMAC_SECRET` from `.env`) — enumeration-resistant |
| Python version | 3.9.5 — all files have `from __future__ import annotations` for PEP 563 |

## Project Layout

```
novapay-checkout-guard/
├── backend/
│   ├── main.py                  # FastAPI app, pipeline orchestrator
│   ├── models.py                # Pydantic v2 models (snake_case → camelCase JSON)
│   ├── db.py                    # JSON-backed store, 9 seed transactions
│   ├── requirements.txt
│   ├── .env                     # Real keys — gitignored
│   ├── .env.example             # Template — committed
│   └── agents/
│       ├── tier1_router.py      # Validation + IP flagging
│       ├── tier2_concierge.py   # Bank routing (runs in parallel with Tier 3)
│       ├── tier3_risk.py        # Biometric risk score, Groq LLM
│       ├── tier4_compliance.py  # HMAC-SHA256 card tokenization (runs BEFORE parallel block)
│       └── tier5_auditor.py     # Forensic audit, Gemini (FastAPI BackgroundTask)
├── src/
│   ├── App.tsx                  # Main UI, checkout form, transaction viewer
│   ├── types.ts                 # TypeScript interfaces matching Pydantic models
│   └── components/
│       ├── AnalyticsDashboard.tsx
│       ├── BiometricLab.tsx
│       └── Header.tsx
├── vite.config.ts               # Proxies /api → localhost:8000
├── PLAN.md                      # Gap analysis + implementation plan (reference doc)
└── CLAUDE.md                    # This file
```

> **Note:** `server/` and `server.ts` are the original TypeScript prototype — superseded by
> the Python backend. Delete them; they are not imported or used by anything. (Sandbox lacks
> permission to delete Windows-owned files — remove manually via Explorer.)

## Pipeline Order (Critical)

```
POST /api/checkout
  │
  ├─ Tier 1 (sequential)  — validate fields, flag suspicious IPs
  │     └─ status == FAILED → reject immediately, no further processing
  │
  ├─ Tier 4 (sequential)  — SHA-256 tokenize card, produce masked number
  │     └─ raw PAN is NEVER passed to any AI tier; only Tier 4 sees it
  │
  ├─ Tier 2 + Tier 3 (asyncio.gather — parallel)
  │     ├─ Tier 2: bank routing, receives card_brand string (not raw PAN)
  │     └─ Tier 3: biometric risk score, receives telemetry only (no card data)
  │
  ├─ Return JSONResponse to frontend  ← response is sent here
  │
  └─ Tier 5 (FastAPI BackgroundTask — non-blocking)
        └─ Gemini forensic audit, writes result back to db via update_tier5()
```

## Environment Setup

```bash
# Backend
cd backend
python -m venv venv
venv\Scripts\activate        # Windows
pip install -r requirements.txt

# Copy .env.example → .env and fill in keys
cp .env.example .env

# Run FastAPI
uvicorn main:app --reload --port 8000

# Frontend (separate terminal)
npm install
npm run dev                  # Vite on port 5173, proxies /api → 8000
```

## API Keys (Free Tier)

- `GROQ_API_KEY` — from https://console.groq.com (free, no credit card)
- `GEMINI_API_KEY` — from https://aistudio.google.com (free tier)
- Both are optional: system falls back to local deterministic heuristics if missing

## Key Design Decisions

### Mock Fallback Pattern
Every AI tier has two phases:
1. **Local heuristics** (always runs, deterministic, fast)
2. **AI call** (optional, blended with local on success, skipped on timeout/error)

This means the system never crashes if Groq or Gemini is unavailable.

### PCI-DSS Card Isolation
- Tier 4 runs **before** the parallel block — this is intentional and security-critical
- Raw PAN is tokenized to SHA-256 hex; only the last 4 digits are visible in UI
- `card_brand` (e.g., "Visa") is pre-detected from the BIN before the PAN is scrubbed
- No AI model ever receives a raw card number

### Pydantic Models
- All models extend `NovapayModel` which applies `alias_generator=to_camel`
- Python uses `snake_case`; JSON serialized with `model_dump(by_alias=True)` → `camelCase`
- `AgentReport.output` is `dict[str, Any]` — each tier writes its own keys in camelCase

### Groq (Tier 3)
- Model: `llama-3.1-8b-instant`
- Timeout: 100ms via `asyncio.wait_for()`
- Score blending: 60% local heuristics + 40% Groq score
- Prompt contains ONLY behavioral telemetry — zero card data

### Gemini (Tier 5)
- Model: `gemini-1.5-flash`
- Runs via FastAPI `BackgroundTasks` — response already sent before this starts
- Timeout: 15s
- Writes back via `DatabaseStore.update_tier5()` — can escalate decision to DECLINED
- Sends only `masked_card` (e.g., `xxxx-xxxx-xxxx-1234`) — never raw PAN

## Frontend Notes

- `src/types.ts` must stay in sync with `backend/models.py` — they mirror each other
- `getForensicMemo()` in `App.tsx` reads real Tier 5 output fields:
  `geminiInsight`, `fraudVectorsFound`, `auditScore`, `crossReferenceCount`, `historicalPatternMatched`
- When `tier5.output` is null (audit still running), shows a single-line pending message
- `subjectMap` in `getForensicMemo` maps `auditDecision` → memo subject line (we own this copy)

## Known TODOs

- [x] Delete `server/` folder and `server.ts` (original TS prototype, no longer used) — done
- [ ] Remove dead `package.json` deps: `express`, `@types/express`, `tsx`, `esbuild`, `@google/genai`, `dotenv`
- [ ] Write pytest tests for each tier
- [x] `DatabaseStore` persists to `transactions.json` — survives server restarts
- [ ] Tier 3 risk scoring numbers are calibrated from industry research; in production these
      would be tuned from labeled fraud data via RLHF
- [x] Tier 2 Concierge now does BOTH bank routing AND form prefill via `UserProfileStore`
      and `GET /api/prefill?email=` — matches the report's UX improvement claim
- [ ] **Analytics drill-down:** Charts in the Auditor/Analytics view (e.g. "Precompiled Threat
      Vectors" bar chart) should be interactive — clicking a bar/segment drills into the
      transactions that contributed to that vector, showing IDs, timestamps, and scores.
      Recharts supports `onClick` on `<Bar>` / `<Cell>`; pair with a slide-out detail panel.

## Risk Score Reference (Tier 3 Local Heuristics)

| Signal | Score delta | Rationale |
|--------|-------------|-----------|
| Paste event detected (≥ 1) | +25 | Card data injected, not typed — any paste is flagged |
| Typing speed > 180 WPM | +15 | Physically impossible for humans |
| Zero variance keystrokes | +30 | Bot-like mechanical precision |
| Bot mouse pattern | +40 | Strongest single fraud signal |
| Zero mouse movements | +20 | Headless browser |
| Jitter score > 80 | +15 | Synthetic randomization |
| Zero jitter with movements | +20 | Replayed mouse path |
| Amount $1,000–$9,999 | +10 | Elevated transaction value (normal high-value purchase) |
| Amount $10,000–$49,999 | +20 | Elevated monitoring; REVIEW only if combined with other signals |
| Amount ≥ $50,000 | +65 | Exceeds CNP auto-approval ceiling → DECLINE |
| Base score | 10 | All transactions start here |

Thresholds: ≥75 → CRITICAL/DECLINE, ≥45 → HIGH/REVIEW, ≥25 → MEDIUM/REVIEW, else LOW/APPROVE

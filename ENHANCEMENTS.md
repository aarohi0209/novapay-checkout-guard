# NovaPay — Enhancement Backlog

Compiled from: CLAUDE.md TODOs, gap analysis (v3), testing session notes, and capstone demo feedback.  
Items are grouped by category and rough effort. Priority: 🔴 High · 🟡 Medium · 🟢 Low / polish.

---

## 1. Repo Hygiene & Cleanup

| # | Priority | Item | Notes |
|---|----------|------|-------|
| H1 | 🔴 | **Delete `server/` folder and `server.ts`** | Original TypeScript prototype — superseded by Python backend. Not imported by anything. |
| H2 | 🔴 | **Rewrite `README.md`** | Current file is a Google AI Studio placeholder. Needs: project overview, architecture diagram reference, setup steps for both backend + frontend, API key instructions, role descriptions, and screenshots. |
| H3 | 🔴 | **Fix `.gitignore`** | Missing: `backend/venv/`, `__pycache__/`, `*.pyc`, `*.pyo`, `backend/transactions.json` (runtime data, should not be committed), `.pytest_cache/`, `playwright-report/`. |
| H4 | 🔴 | **`git init` + tag `v1.0.0-capstone`** | Repo is not initialized. Need: initial commit with clean state, then `git tag v1.0.0-capstone`. |
| H5 | 🟡 | **`package.json` name/version** | Currently `"name": "react-example"`, `"version": "0.0.0"`. Should be `"name": "novapay-checkout-guard"`, `"version": "1.0.0"`. |
| H6 | 🟡 | **CLAUDE.md accuracy pass** | Model name, timeout, and data store entries were updated. Do a final read to confirm no stale references remain (e.g., `llama3-8b-8192`, `2.5s timeout`, in-memory claims). |

---

## 2. Frontend Enhancements

| # | Priority | Item | Notes |
|---|----------|------|-------|
| F1 | 🔴 | **Analytics drill-down** | Clicking a bar in the "Precompiled Threat Vectors" bar chart opens a slide-out panel listing the transactions that contributed to that threat vector (ID, timestamp, amount, risk score). Recharts supports `onClick` on `<Bar>`. Already noted in CLAUDE.md. |
| F2 | 🟡 | **Biometric Lab — add tab to customer view** | Currently only visible in engineer view. A simplified read-only version showing session biometric stats would improve the customer transparency story. |
| F3 | 🟡 | **Live Protection Ledger — filter/search** | Ledger currently shows all transactions. Add a filter row (by decision: APPROVED / DECLINED / REVIEW / all) and a text search by name or email. |
| F4 | 🟡 | **Forensic Memo — loading skeleton** | While Tier 5 is running (audit pending), the memo area shows a single line. Replace with a pulsing skeleton card so it looks intentional, not broken. |
| F5 | 🟢 | **Dark/light mode toggle** | UI is dark-only. A toggle in the header would make it more polished for a GitHub showcase. |
| F6 | 🟢 | **Responsive layout** | Current layout is desktop-first. A mobile breakpoint pass would make it presentable on any device. |

---

## 3. Backend Enhancements

| # | Priority | Item | Notes |
|---|----------|------|-------|
| B1 | 🔴 | **Seed data `encryptionAlgorithm` field** | Seed transactions in `db.py` still say `"encryptionAlgorithm": "SHA-256"`. Should say `"HMAC-SHA256"` to match the live Tier 4 output. (Only affects display in the inspector — not a security issue.) |
| B2 | 🟡 | **Persistent risk blacklist** | Add an in-memory (or JSON-backed) blacklist keyed by IP / masked card / email. Tier 1 checks the list before any other processing; a match auto-declines. Identified in gap analysis (Gap #2). |
| B3 | 🟡 | **180-day velocity window** | `DatabaseStore` now persists, but there is no date-bounded velocity query. Add a helper that counts transactions from the same email/card in the last 180 days and adds a risk signal if above a threshold. |
| B4 | 🟡 | **API rate limiting** | Add `slowapi` (FastAPI rate limiter) to cap `/api/checkout` at e.g. 10 req/min per IP. Tier 1 currently only checks a flag, not an actual counter. |
| B5 | 🟡 | **Structured logging** | Replace `logger.warning(...)` calls with structured JSON logging (e.g., `python-json-logger`). Makes log aggregation (Datadog, CloudWatch) trivial in production. |
| B6 | 🟢 | **OpenAPI docs polish** | FastAPI auto-generates `/docs`. Add `title`, `description`, `version`, and per-endpoint summaries/tags so the Swagger UI is presentable for GitHub viewers. |
| B7 | 🟢 | **Health check endpoint** | Add `GET /api/health` returning `{"status": "ok", "version": "1.0.0"}`. Standard for any production service. |

---

## 4. Security Hardening

| # | Priority | Item | Notes |
|---|----------|------|-------|
| S1 | 🔴 | **HMAC_SECRET validation on startup** | If `HMAC_SECRET` is missing or equals the fallback dev string, log a loud warning at startup (or raise in production mode). Currently silently uses the fallback key. |
| S2 | 🟡 | **CORS lockdown** | `main.py` likely has `allow_origins=["*"]`. Lock it to `["http://localhost:5173"]` for local dev and add an env var for production origin. |
| S3 | 🟡 | **JWT for auth** | Current mock auth sends `role` as a plain string in the request body. Replace with a signed JWT (PyJWT) so role claims cannot be spoofed by a client-side edit. |
| S4 | 🟢 | **CVV never logged** | Audit all `logger.*` calls to confirm CVV is never written to logs. Currently masked as `***` in output but worth a grep pass. |

---

## 5. Testing

| # | Priority | Item | Notes |
|---|----------|------|-------|
| T1 | 🟡 | **Run existing pytest suite and fix any failures** | Tests were written but not verified against the current codebase. Run `pytest backend/tests/` and fix any import or assertion errors. |
| T2 | 🟡 | **Add pytest test for HMAC-SHA256 tokenization** | `test_tier4_compliance.py` likely tests SHA-256. Update to assert `hmac.new(...)` is used and the same PAN + different key produces a different token. |
| T3 | 🟡 | **Add pytest test for three-tier amount risk** | Verify $1,500 → +10, $15,000 → +20, $55,000 → +65 all produce the correct scores and decisions. |
| T4 | 🟢 | **CI workflow (GitHub Actions)** | Add `.github/workflows/test.yml` that runs `pip install -r requirements.txt && pytest` on every push. Makes the repo look production-ready on GitHub. |
| T5 | 🟢 | **Playwright tests — verify against live server** | E2E tests were written but need a running server to validate. Document how to run them in README. |

---

## 6. Documentation

| # | Priority | Item | Notes |
|---|----------|------|-------|
| D1 | 🔴 | **README.md** (see H2) | Highest visibility item for GitHub. |
| D2 | 🟡 | **API reference** | Either a `docs/api.md` or just polished FastAPI `/docs` (see B6). |
| D3 | 🟢 | **Architecture diagram** | A Mermaid diagram in README showing the 5-tier pipeline would be impressive and accurate. Can use the existing PLAN.md sequence as source. |
| D4 | 🟢 | **CONTRIBUTING.md** | Standard GitHub repo file. Brief guide on local setup, branching, and test expectations. |

---

## 7. Report Corrections (from Gap Analysis v3)

These are edits to the capstone PDF report, not code changes. Listed here for completeness.

| # | Priority | Item |
|---|----------|------|
| R1 | 🔴 | Table 2 Tier 3: remove MFA claim |
| R2 | 🔴 | Table 2 Tier 5: remove blacklist claim |
| R3 | 🔴 | Table 5: fix test count (7 → 11), fix "+1" typo, add $55k and paste scenarios |
| R4 | 🔴 | Table 8: replace single amount row with three tiered rows |
| R5 | 🔴 | Figures 7–11: retake all screenshots from live system |
| R6 | 🔴 | Add new section 5.6 Role-Based Access Control |
| R7 | 🟡 | Tier 3 code snippet: fix model name + env-var key + 100ms timeout explanation |
| R8 | 🟡 | Table 2 Tier 5: soften 180-day velocity claim |
| R9 | 🟡 | All SHA-256 references → HMAC-SHA256 (Gap #16) |
| R10 | 🟢 | Table 8 caption typo: "Recallibration" → "Recalibration" |
| R11 | 🟢 | Future Recommendations: add one sentence about interim mock auth |
| R12 | 🟢 | Executive Summary metrics: rephrase from past tense to projected |

---

## Suggested Order of Work

1. **H1–H4** — clean repo, proper README, git init + tag *(makes it GitHub-ready immediately)*
2. **B1** — fix seed data algorithm field *(5-minute fix)*
3. **S1, S2** — HMAC warning + CORS lockdown *(security hygiene)*
4. **F1** — analytics drill-down *(highest-value feature enhancement)*
5. **T1–T3** — run + fix tests, add missing test cases
6. **T4** — GitHub Actions CI
7. **B7, B6** — health check + OpenAPI polish
8. **D3** — Mermaid architecture diagram in README
9. Report corrections (R1–R12) — separate from code, whenever report revision happens

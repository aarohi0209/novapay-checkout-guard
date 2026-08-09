# Claude Extension Guide: NovaPay Multi-Agent System

This document is designed to be fed into Claude, ChatGPT, or other LLMs to scale this codebase from a high-fidelity full-stack prototype into a real-world, production-ready payment pipeline.

---

## 1. Project Context
*   **Current Architecture:** A fully functional Express (TypeScript) full-stack model on port 3000 running a parallelized Multi-Agent pipeline (Tiers 1–5).
*   **Status of Current Prototype:**
    *   **Tier 1 (Parser Gate):** Directly parses payloads, validates sanitization, and flags TOR/Proxy IP subnet intervals.
    *   **Tier 2 (Concierge):** Performs card network routing analysis and optimizes bank pathways of USA/Europe.
    *   **Tier 3 (Sprinter Engine):** Real-time biometric key-flight and cursor trajectory line diagnostics.
    *   **Tier 4 (Compliance):** Generates SHA-256 tokens and sanitizes critical logs so LLM prompts are 100% card-free.
    *   **Tier 5 (Audit Detective):** Triggers post-checkout as an **asynchronous background task**, running historical pattern analysis via **Google Gemini 3.5 Flash** to maintain high-speed UX.
    *   **The Latency Core:** Achieves a **<100ms** client response constraint by parallelizing Tiers 2, 3, and 4 in a `Promise.gather / Promise.all` sweep, while deferring the heavy Tier 5 (LLM Audit) task asynchronously.

---

## 2. Directions for Claude: Scaling to Production

"Claude, please ingest the current NovaPay workspace and proceed with the following extensions to build out production-ready modules:"

### Task 1: Porting from Express to Python FastAPI (As requested by the high-concurrency spec)
1.  **Orchestrator Conversion:** Convert `server.ts` into a FastAPI `main.py` router. Use `asyncio.gather` for the parallel processing sweep of Tiers 2, 3, and 4.
2.  **Tier 5 Decoupling:** Re-implement the Tier-5 Auditor background routine utilizing FastAPI's native `BackgroundTasks` handler.
3.  **Type-Checking:** Use `Pydantic` models to mirror the structures declared in `/src/types.ts`.

### Task 2: Implementing Real Groq SDK and LPU Infusion
1.  Establish real SDK integrations for Groq inside `/server/agents/risk_engine.ts` (or Python equivalent).
2.  Supply a fallback flag to the biometrics analyzer that routes telemetry JSON directly to Llama-3-8B on Groq when an active endpoint token is provided in the configuration.
3.  Inject prompt isolation constraints so that card security codes or names are strictly replaced with compliance placeholders before LLM transmission.

### Task 3: Production Security Isolation (Vault Integration)
1.  Replace the local SHA-256 placeholder in `compliance.ts` with a real card-vaulting pipeline proxy (e.g., TokenEx or Spreedly API mock).
2.  Audit code to ensure that raw primary account numbers (PAN) are zeroed from heap storage memory instantly after tokenization in Tier-4.

### Task 4: Real-time Database Persistence
1.  Convert the sandbox `/server/db.ts` list into an ORM pipeline (such as Prisma or Drizzle for Node.js, or SQLAlchemy for Python).
2.  Wire transaction metrics to database tables to persist telemetry records globally.

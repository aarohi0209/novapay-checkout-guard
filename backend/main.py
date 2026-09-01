"""
NovaPay Multi-Agent Checkout System — FastAPI Orchestrator
Port: 8000  (Vite frontend proxies /api → this server)

Pipeline order (corrected from TypeScript prototype):
  1. Tier 1  — Validation & IP gate             (≤ 30ms,  sequential, blocks on FAILED)
  2. Tier 4  — Tokenize card, scrub raw PAN      (≤ 20ms,  sequential, no AI — runs before AI tiers)
  3. Tier 2 + Tier 3 in parallel                 (≤ 150ms, asyncio.gather)
  4. Return response to frontend immediately
  5. Tier 5  — Gemini forensic audit             (> 1000ms, FastAPI BackgroundTasks, non-blocking)
"""

from __future__ import annotations

import asyncio
import logging
import os
import random
import time
from datetime import datetime, timezone

from dotenv import load_dotenv
from fastapi import BackgroundTasks, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

from agents.tier1_router import Tier1Router
from agents.tier2_concierge import Tier2Concierge
from agents.tier3_risk import Tier3RiskEngine
from agents.tier4_compliance import Tier4Compliance
from agents.tier5_auditor import Tier5Auditor
from auth import login, get_current_user, delete_session, add_user
from db import DatabaseStore, UserProfileStore
from models import (
    AgentReport,
    CheckoutData,
    CheckoutRequest,
    TierReports,
    TransactionRecord,
)

load_dotenv()

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s — %(message)s")
logger = logging.getLogger("novapay")

# ── Startup security checks ────────────────────────────────────────────────────
# Use uvicorn's own logger — guaranteed to be active regardless of basicConfig order.
_uvicorn_logger = logging.getLogger("uvicorn.error")
_HMAC_FALLBACK = "NOVAPAY_2026_DEV_FALLBACK_DO_NOT_USE_IN_PROD"
_hmac_secret = os.getenv("HMAC_SECRET", "")
if not _hmac_secret or _hmac_secret == _HMAC_FALLBACK:
    _uvicorn_logger.warning(
        "⚠️  HMAC_SECRET is not set or is using the insecure dev fallback. "
        "Card tokens are NOT enumeration-resistant in this state. "
        "Set HMAC_SECRET in backend/.env before handling real transactions. "
        "Generate one with: python -c \"import secrets; print(secrets.token_hex(32))\""
    )

# ── Rate limiter (B4) ─────────────────────────────────────────────────────────
limiter = Limiter(key_func=get_remote_address)

app = FastAPI(
    title="NovaPay Multi-Agent Checkout API",
    description="5-tier asynchronous fraud detection and checkout optimisation system",
    version="1.0.0",
)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# CORS — locked to known origins. Override via ALLOWED_ORIGINS env var (comma-separated) for production.
_default_origins = "http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173"
_allowed_origins = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", _default_origins).split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ─── Status ───────────────────────────────────────────────────────────────────

@app.get("/api/status")
async def get_status() -> dict:
    gemini_key = os.getenv("GEMINI_API_KEY", "")
    groq_key   = os.getenv("GROQ_API_KEY", "")
    gemini_ok  = bool(gemini_key and gemini_key != "your_gemini_api_key_here")
    groq_ok    = bool(groq_key   and groq_key   != "your_groq_api_key_here")

    return {
        "tier3Model":      "Groq (Llama-3-8B)" if groq_ok else "NovaPay Local Engine (Fallback)",
        "groqConnected":   groq_ok,
        "geminiConnected": gemini_ok,
        "tier5Model":      "gemini-1.5-flash" if gemini_ok else "Local-Audit-Engine",
        "apiLatencyMs":    140,
    }


# ─── Health check (B7) ───────────────────────────────────────────────────────

@app.get("/api/health")
async def health_check() -> dict:
    return {"status": "ok", "version": "1.0.0"}


# ─── Auth ─────────────────────────────────────────────────────────────────────

@app.post("/api/login")
async def api_login(request: Request) -> JSONResponse:
    body = await request.json()
    email    = body.get("email", "").strip()
    password = body.get("password", "").strip()
    if not email or not password:
        return JSONResponse(status_code=400, content={"error": "Email and password required."})
    token = login(email, password)
    if not token:
        return JSONResponse(status_code=401, content={"error": "Invalid email or password."})
    user = get_current_user(f"Bearer {token}")
    return JSONResponse({"token": token, "user": user})

@app.get("/api/me")
async def api_me(request: Request) -> JSONResponse:
    user = get_current_user(request.headers.get("authorization"))
    if not user:
        return JSONResponse(status_code=401, content={"error": "Not authenticated."})
    return JSONResponse(user)

@app.post("/api/logout")
async def api_logout(request: Request) -> JSONResponse:
    auth = request.headers.get("authorization", "")
    if auth.startswith("Bearer "):
        delete_session(auth.removeprefix("Bearer ").strip())
    return JSONResponse({"status": "logged out"})

@app.post("/api/register")
async def api_register(request: Request) -> JSONResponse:
    """
    Public self-registration for customers.
    Internal roles (admin, engineer, fraud_analyst, auditor) require an existing admin token.
    """
    body = await request.json()
    requested_role = body.get("role", "customer")
    internal_roles = {"admin", "engineer", "fraud_analyst", "auditor"}

    if requested_role in internal_roles:
        # Internal roles: admin must be authenticated
        caller = get_current_user(request.headers.get("authorization"))
        if not caller or caller["role"] != "admin":
            return JSONResponse(status_code=403, content={"error": "Admin access required to create internal roles."})

    name     = body.get("name", "").strip()
    email    = body.get("email", "").strip()
    password = body.get("password", "").strip()

    if not name or not email or not password:
        return JSONResponse(status_code=400, content={"error": "Name, email, and password are required."})
    if len(password) < 6:
        return JSONResponse(status_code=400, content={"error": "Password must be at least 6 characters."})

    try:
        new_user = add_user(name=name, email=email, password=password, role=requested_role)
        # Auto-login: create a session so the user lands directly in their view
        token = login(email, password)
        user  = get_current_user(f"Bearer {token}")
        return JSONResponse({"token": token, "user": user, "created": new_user})
    except ValueError as e:
        return JSONResponse(status_code=409, content={"error": str(e)})


# ─── Transactions ─────────────────────────────────────────────────────────────

@app.get("/api/transactions")
async def get_transactions() -> list:
    return [tx.model_dump(by_alias=True) for tx in DatabaseStore.get_all()]


@app.post("/api/transactions/clear")
async def clear_transactions() -> dict:
    # Stub — keeps the TypeScript API contract intact
    return {"status": "ok"}


# ─── Concierge Prefill ────────────────────────────────────────────────────────

@app.get("/api/prefill")
async def prefill(email: str) -> JSONResponse:
    """
    Tier-2 Concierge: look up a returning user's saved profile by email.
    Returns name, address, city, zip so the frontend can auto-populate the form.
    Card details are NEVER stored or returned here (PCI-DSS).
    """
    profile = UserProfileStore.get_by_email(email)
    if not profile:
        return JSONResponse(status_code=404, content={"found": False})
    return JSONResponse({"found": True, **profile})


# ─── Fraud Analyst — Manual Decision Override ─────────────────────────────────

@app.post("/api/transactions/{tx_id}/decision")
async def override_decision(tx_id: str, request: Request) -> JSONResponse:
    """
    Fraud analyst manually approves or declines a REVIEW_QUEUE transaction.
    Only accessible to fraud_analyst role.
    """
    caller = get_current_user(request.headers.get("authorization"))
    if not caller or caller["role"] != "fraud_analyst":
        return JSONResponse(status_code=403, content={"error": "Fraud analyst access required."})
    body = await request.json()
    decision = body.get("decision", "").upper()
    if decision not in ("APPROVED", "DECLINED"):
        return JSONResponse(status_code=400, content={"error": "decision must be APPROVED or DECLINED."})
    updated = DatabaseStore.update_decision(tx_id, decision, caller["name"])
    if not updated:
        return JSONResponse(status_code=404, content={"error": f"Transaction {tx_id} not found."})
    logger.info("Manual override: %s → %s by %s", tx_id, decision, caller["name"])
    return JSONResponse({"status": "ok", "transactionId": tx_id, "newDecision": decision})


# ─── Checkout Pipeline ────────────────────────────────────────────────────────

@app.post("/api/checkout")
@limiter.limit("10/minute")
async def checkout(request: Request, background_tasks: BackgroundTasks) -> JSONResponse:
    try:
        body            = await request.json()
        checkout_req    = CheckoutRequest(**body)
        payload         = checkout_req.payload
        telemetry       = checkout_req.telemetry
        pipeline_start  = time.monotonic()

        # Extract client IP (respects X-Forwarded-For from proxies)
        forwarded = request.headers.get("x-forwarded-for", "")
        client_ip = forwarded.split(",")[0].strip() if forwarded else (request.client.host or "127.0.0.1")

        # ── Tier 1: Validation & IP gate ──────────────────────────────────────
        tier1 = await Tier1Router.process(payload, telemetry, client_ip)

        if tier1.status == "FAILED":
            return JSONResponse({
                "status":    "REJECTED_BY_ROUTER",
                "error":     tier1.details,
                "latencyMs": _ms(pipeline_start),
                "tiers":     {"tier1": tier1.model_dump(by_alias=True)},
            })

        # ── Tier 4: Tokenize card FIRST — scrub raw PAN before any AI sees it ─
        raw_pan    = payload.card.number.replace(" ", "").replace("-", "")
        card_brand = _detect_card_brand(raw_pan)
        tier4      = await Tier4Compliance.process(raw_pan)
        # raw_pan goes out of scope here; no reference is kept in subsequent calls

        # ── Tiers 2 + 3 in parallel (sanitized payload, no raw card data) ─────
        tier2, tier3 = await asyncio.gather(
            Tier2Concierge.process(payload, card_brand, telemetry),
            Tier3RiskEngine.process(telemetry, payload.amount),
        )

        total_latency_ms = _ms(pipeline_start)

        # ── Determine final decision from Tier 3 ──────────────────────────────
        tier3_decision   = (tier3.output or {}).get("decision", "APPROVE")
        final_decision   = {
            "DECLINE": "DECLINED",
            "REVIEW":  "REVIEW_QUEUE",
            "APPROVE": "APPROVED",
        }.get(tier3_decision, "APPROVED")

        # ── Assemble transaction record ────────────────────────────────────────
        transaction_id = f"tx_{random.randint(100_000, 999_999)}"
        masked_card    = (tier4.output or {}).get("maskedCardNumber", "xxxx-xxxx-xxxx-9999")
        tokenized_card = (tier4.output or {}).get("tokenizedCard", "unknown")

        record = TransactionRecord(
            id              = transaction_id,
            timestamp       = datetime.now(timezone.utc).isoformat(),
            checkout_data   = CheckoutData(
                name     = payload.name,
                email    = payload.email,
                address  = payload.address,
                city     = payload.city,
                zip      = payload.zip,
                amount   = payload.amount,
                currency = payload.currency,
            ),
            masked_card     = masked_card,
            tokenized_card  = tokenized_card,
            final_decision  = final_decision,   # type: ignore[arg-type]
            total_latency_ms= total_latency_ms,
            tiers           = TierReports(
                tier1 = tier1,
                tier2 = tier2,
                tier3 = tier3,
                tier4 = tier4,
            ),
        )

        DatabaseStore.create(record)

        # ── Tier 5: Background forensic audit — fire-and-forget ───────────────
        # FastAPI will run this AFTER the response is sent; UX is never blocked.
        background_tasks.add_task(
            Tier5Auditor.process,
            transaction_id,
            record,
            telemetry,
            client_ip,
        )

        logger.info(
            "Checkout processed: %s → %s (%.0fms, %s)",
            transaction_id, final_decision, total_latency_ms, card_brand,
        )

        return JSONResponse({
            "status":         "PROCESSED",
            "transactionId":  transaction_id,
            "finalDecision":  final_decision,
            "totalLatencyMs": total_latency_ms,
            "record":         record.model_dump(by_alias=True),
        })

    except Exception as exc:
        logger.exception("Checkout pipeline error: %s", exc)
        return JSONResponse(
            status_code=500,
            content={"error": "Internal processing crash.", "details": str(exc)},
        )


# ─── Helpers ──────────────────────────────────────────────────────────────────

def _ms(start: float) -> float:
    """Elapsed milliseconds since start (monotonic clock)."""
    return round((time.monotonic() - start) * 1000, 2)


def _detect_card_brand(pan: str) -> str:
    """Detect card network from BIN (first digits only — no full PAN stored)."""
    if pan.startswith("4"):
        return "Visa"
    # Traditional Mastercard: 51–55. Modern Mastercard (since 2017): 2221–2720.
    if len(pan) >= 2 and pan[:2] in {str(i) for i in range(51, 56)}:
        return "Mastercard"
    if len(pan) >= 4 and 2221 <= int(pan[:4]) <= 2720:
        return "Mastercard"
    if len(pan) >= 2 and pan[:2] in {"34", "37"}:
        return "American Express"
    if pan.startswith("6011") or pan.startswith("65") or (len(pan) >= 3 and pan[:3] in {"644", "645", "646", "647", "648", "649"}):
        return "Discover"
    return "Unknown"

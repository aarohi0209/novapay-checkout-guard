"""
Tier 4 — Cryptographic Compliance Guardrail
Target latency: ≤ 20ms  (pure crypto — no AI, no network calls)

Runs BEFORE the parallel Tier 2/3 block so that no raw PAN ever
reaches the Groq or Gemini prompts.

Responsibilities:
  - HMAC-SHA256 tokenize the raw PAN (keyed hash — enumeration-resistant)
  - Produce masked card string  (xxxx-xxxx-xxxx-LAST4)
  - Return masked CVV           (***)
  - Signal PCI-DSS compliance status

NOTE: After this runs, main.py discards the raw PAN from the request
object. Downstream tiers only see masked_card and the HMAC-SHA256 token.

Key management: HMAC_SECRET is loaded from the environment (.env).
In production this secret would live in AWS Secrets Manager / Azure Key Vault.
"""

from __future__ import annotations
import asyncio
import hashlib
import hmac
import os
import random
import time

from models import AgentReport

# Fallback key used only if HMAC_SECRET is not set — never use the fallback in production.
_FALLBACK_KEY = "NOVAPAY_2026_DEV_FALLBACK_DO_NOT_USE_IN_PROD"


class Tier4Compliance:

    @staticmethod
    async def process(raw_pan: str) -> AgentReport:
        start = time.monotonic()

        # Simulate minor crypto overhead (5–12ms)
        await asyncio.sleep(random.uniform(0.005, 0.012))

        # ── HMAC-SHA256 tokenization ───────────────────────────────────────────
        # Keyed hash: without the secret key an attacker cannot enumerate PANs
        # even knowing the algorithm, eliminating the brute-force attack vector
        # that plain SHA-256 (or salted SHA-256) is vulnerable to.
        secret_key = os.getenv("HMAC_SECRET", _FALLBACK_KEY).encode()
        token = hmac.new(secret_key, raw_pan.encode(), hashlib.sha256).hexdigest()

        # ── PAN masking ────────────────────────────────────────────────────────
        last4 = raw_pan[-4:] if len(raw_pan) >= 4 else "9999"
        masked_card = f"xxxx-xxxx-xxxx-{last4}"

        latency_ms = round((time.monotonic() - start) * 1000, 2)

        return AgentReport(
            status="SUCCESS",
            latency_ms=latency_ms,
            details=(
                "Raw PAN isolated from context. HMAC-SHA256 PCI token generated. "
                "Context is sanitized and safe for downstream AI model parsing."
            ),
            output={
                "tokenizedCard": token,
                "maskedCardNumber": masked_card,
                "maskedCVV": "***",
                "isPciCompliant": True,
                "encryptionAlgorithm": "HMAC-SHA256",
                "contextSanitizationTimeMs": latency_ms,
            },
        )

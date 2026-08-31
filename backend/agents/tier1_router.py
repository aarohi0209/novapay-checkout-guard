"""
Tier 1 — Asynchronous Processing Router
Target latency: ≤ 30ms

Responsibilities:
  - Schema validation (name, email, card format, expiry, CVV, amount)
  - IP classification (TOR/VPN subnet flagging)
  - Rate-limit simulation
  - Gates the pipeline: FAILED status stops all downstream processing
"""

from __future__ import annotations
import asyncio
import random
import re
import time

from models import AgentReport, CheckoutPayload, TelemetryData

# Known high-risk IP prefixes (simplified for demo; production would use a real blocklist)
_HIGH_RISK_PREFIXES = ("45.45", "109.201", "185.220", "198.96", "23.129")


def _luhn_valid(pan: str) -> bool:
    """Standard Luhn algorithm — used by every real card network."""
    total = 0
    for i, digit in enumerate(reversed(pan)):
        n = int(digit)
        if i % 2 == 1:          # double every second digit from the right
            n *= 2
            if n > 9:
                n -= 9
        total += n
    return total % 10 == 0


class Tier1Router:

    @staticmethod
    async def process(
        payload: CheckoutPayload,
        telemetry: TelemetryData,
        client_ip: str,
    ) -> AgentReport:
        start = time.monotonic()

        # Simulate routing overhead (3–8ms). Kept well under the 30ms SLA: on
        # Windows, asyncio.sleep() can overshoot its requested duration by a
        # full event-loop timer tick (~15.6ms), so an 8–15ms request could
        # already land past 30ms before validation even runs.
        await asyncio.sleep(random.uniform(0.003, 0.008))

        errors: list[str] = []

        # ── Schema validation ──────────────────────────────────────────────────
        if not payload.name or len(payload.name.strip()) < 2:
            errors.append("Invalid cardholder name (minimum 2 characters)")

        if not payload.email or not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", payload.email):
            errors.append("Invalid email address format")

        raw_pan = payload.card.number.replace(" ", "").replace("-", "")
        if not raw_pan.isdigit() or not (13 <= len(raw_pan) <= 19):
            errors.append("Invalid card number (must be 13–19 digits)")
        elif len(set(raw_pan)) == 1:
            # All-same-digit PANs (0000…, 1111…) are always invalid — Luhn passes
            # these as a degenerate edge case, so check explicitly.
            errors.append("Invalid card number (test or repeated-digit sequence)")
        elif not _luhn_valid(raw_pan):
            errors.append("Invalid card number (failed Luhn check)")

        if not re.match(r"^\d{2}/\d{2}$", payload.card.expiry):
            errors.append("Invalid card expiry (expected MM/YY)")

        if not re.match(r"^\d{3,4}$", payload.card.cvv):
            errors.append("Invalid CVV (must be 3 or 4 digits)")

        if payload.amount <= 0:
            errors.append("Transaction amount must be positive")

        if errors:
            return AgentReport(
                status="FAILED",
                latency_ms=round((time.monotonic() - start) * 1000, 2),
                details=f"Validation failed: {'; '.join(errors)}",
                output={
                    "sanitized": False,
                    "ipWhitelistCheck": "SKIPPED",
                    "rateLimitCheck": "SKIPPED",
                    "allowed": False,
                },
            )

        # ── IP classification ──────────────────────────────────────────────────
        is_high_risk_ip = any(client_ip.startswith(prefix) for prefix in _HIGH_RISK_PREFIXES)
        ip_classification = (
            "TOR Node / VPN Flagged" if is_high_risk_ip
            else "Standard Residential — Whitelist Clean"
        )

        latency_ms = round((time.monotonic() - start) * 1000, 2)

        return AgentReport(
            status="WARNING" if is_high_risk_ip else "SUCCESS",
            latency_ms=latency_ms,
            details=(
                "Tier-1 passed validation but client IP matches high-risk anonymous VPN footprint."
                if is_high_risk_ip
                else "Tier-1 passed validation cleanly. IP registered in standard residential gateway."
            ),
            output={
                "sanitized": True,
                "ipWhitelistCheck": ip_classification,
                "ipFlagged": is_high_risk_ip,
                "rateLimitCheck": "Passed (10 req/sec ceiling)",
                "allowed": True,   # flagged but still allowed; risk is elevated downstream
            },
        )

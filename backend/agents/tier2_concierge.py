"""
Tier 2 — Autonomous Customer Concierge
Target latency: ≤ 80ms  (no AI call — pure routing logic)

Receives card_brand (detected from BIN before PAN was scrubbed) and the
sanitized payload (card number already masked by Tier 4).

Responsibilities:
  - Map card brand → optimal regional bank route
  - Build the routing path array shown on the dashboard
  - Auto-correct 4-digit ZIP codes (northeast US)
"""

from __future__ import annotations
import asyncio
import random
import time

from models import AgentReport, CheckoutPayload, TelemetryData


class Tier2Concierge:

    @staticmethod
    async def process(
        payload: CheckoutPayload,
        card_brand: str,
        telemetry: TelemetryData,
    ) -> AgentReport:
        start = time.monotonic()

        # Simulate concierge routing lookup (10–20ms)
        await asyncio.sleep(random.uniform(0.010, 0.020))

        # ── Regional bank routing by card brand ────────────────────────────────
        routing_map: dict[str, tuple[str, list[str]]] = {
            "Visa": (
                "Chase Pay Regional Acquirer (Low Latency)",
                ["Merchant API Gateway", "Visa Net Access Node", "Chase Commerce Server (NY)", "Bilateral Settler"],
            ),
            "Mastercard": (
                "Wells Fargo West Coast Payment Pipeline",
                ["Merchant API Gateway", "Mastercard Banknet Hub", "Wells Fargo Acquirer (SF)", "Bilateral Settler"],
            ),
            "American Express": (
                "Amex High Value Enterprise Core (Phoenix)",
                ["Merchant API Gateway", "Amex Centurion Routing Cloud", "AMEX Direct Acquirer (AZ)", "Direct Net Settler"],
            ),
        }

        route, path = routing_map.get(
            card_brand,
            (
                "Citibank EMEA/APAC Multilateral Gateway",
                ["Merchant API Gateway", "Citi Interchange Core", "Citi Settlement Node (London)"],
            ),
        )

        # ── ZIP auto-correct (4-digit → leading-zero northeast ZIPs) ──────────
        zip_suggestion: str | None = None
        if len(payload.zip.strip()) == 4 and payload.zip.strip().isdigit():
            zip_suggestion = "0" + payload.zip.strip()

        latency_ms = round((time.monotonic() - start) * 1000, 2)

        return AgentReport(
            status="SUCCESS",
            latency_ms=latency_ms,
            details=(
                f"Optimized routing selected for card brand: {card_brand}. "
                "Regionally aligned to nearest acquirer gateway to minimize processing latency."
            ),
            output={
                "regionalBankRoute": route,
                "originalBankRoute": payload.bank_routing_preferred or "Default Acquirer Network",
                "optimizedRoutingPath": path,
                "suggestedZipFallback": zip_suggestion,
            },
        )

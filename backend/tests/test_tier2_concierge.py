"""Unit tests — Tier-2 Concierge: bank routing, ZIP correction, card brand mapping."""
from __future__ import annotations
import pytest
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from models import (
    CheckoutPayload, CardDetails, TelemetryData,
    KeystrokeDynamics, MouseDynamics, InteractionStats, DeviceTelemetry,
)
from agents.tier2_concierge import Tier2Concierge


def make_payload(zip_code="94111") -> CheckoutPayload:
    return CheckoutPayload(
        name="Alex Sterling", email="alex@test.com",
        address="100 Pine St", city="San Francisco", zip=zip_code,
        card=CardDetails(number="4242424242424242", expiry="12/28", cvv="123"),
        amount=200.00, currency="USD",
    )

def make_telemetry() -> TelemetryData:
    return TelemetryData(
        keystroke_dynamics=KeystrokeDynamics(
            average_keypress_duration=80.0,
            flight_intervals=[70.0, 85.0, 75.0, 80.0],
            typing_speed_wpm=65,
            backspace_count=1,
        ),
        mouse_dynamics=MouseDynamics(
            jitter_score=10.0,
            total_movements=30,
            idle_time_ms=300.0,
            is_bot_pattern=False,
        ),
        device_telemetry=DeviceTelemetry(
            user_agent="Mozilla/5.0 (Test)",
            screen_width=1920,
            screen_height=1080,
            timezone="America/Los_Angeles",
            os="Test",
        ),
        interaction_stats=InteractionStats(
            time_spent_ms=30000.0,
            paste_count=0,
            is_auto_filled=False,
        ),
    )


# ── Card brand routing ─────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_visa_routes_to_chase():
    report = await Tier2Concierge.process(make_payload(), "Visa", make_telemetry())
    assert report.status == "SUCCESS"
    assert "Chase" in report.output["regionalBankRoute"]

@pytest.mark.asyncio
async def test_mastercard_routes_to_wells_fargo():
    report = await Tier2Concierge.process(make_payload(), "Mastercard", make_telemetry())
    assert "Wells Fargo" in report.output["regionalBankRoute"]

@pytest.mark.asyncio
async def test_amex_routes_to_phoenix():
    report = await Tier2Concierge.process(make_payload(), "American Express", make_telemetry())
    assert "Amex" in report.output["regionalBankRoute"]

@pytest.mark.asyncio
async def test_unknown_brand_has_fallback_route():
    report = await Tier2Concierge.process(make_payload(), "Unknown", make_telemetry())
    assert report.output["regionalBankRoute"] is not None
    assert len(report.output["regionalBankRoute"]) > 0

# ── Routing path array ─────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_routing_path_is_list():
    report = await Tier2Concierge.process(make_payload(), "Visa", make_telemetry())
    assert isinstance(report.output["optimizedRoutingPath"], list)

@pytest.mark.asyncio
async def test_routing_path_starts_with_gateway():
    report = await Tier2Concierge.process(make_payload(), "Visa", make_telemetry())
    assert report.output["optimizedRoutingPath"][0] == "Merchant API Gateway"

@pytest.mark.asyncio
async def test_routing_path_has_at_least_3_hops():
    report = await Tier2Concierge.process(make_payload(), "Mastercard", make_telemetry())
    assert len(report.output["optimizedRoutingPath"]) >= 3

# ── ZIP auto-correction ────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_4digit_zip_gets_leading_zero():
    report = await Tier2Concierge.process(make_payload(zip_code="2101"), "Visa", make_telemetry())
    assert report.output["suggestedZipFallback"] == "02101"

@pytest.mark.asyncio
async def test_5digit_zip_no_correction():
    report = await Tier2Concierge.process(make_payload(zip_code="94111"), "Visa", make_telemetry())
    assert report.output["suggestedZipFallback"] is None

@pytest.mark.asyncio
async def test_non_numeric_zip_no_correction():
    report = await Tier2Concierge.process(make_payload(zip_code="ABCD"), "Visa", make_telemetry())
    assert report.output["suggestedZipFallback"] is None

# ── Output structure ───────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_output_has_all_required_keys():
    report = await Tier2Concierge.process(make_payload(), "Visa", make_telemetry())
    assert "regionalBankRoute" in report.output
    assert "originalBankRoute" in report.output
    assert "optimizedRoutingPath" in report.output
    assert "suggestedZipFallback" in report.output

# ── Latency SLA ────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_tier2_completes_under_80ms():
    import time
    start = time.monotonic()
    await Tier2Concierge.process(make_payload(), "Visa", make_telemetry())
    elapsed_ms = (time.monotonic() - start) * 1000
    assert elapsed_ms < 80, f"Tier-2 took {elapsed_ms:.1f}ms — SLA is 80ms"

"""Unit tests — Tier-1 Router: validation, IP flagging, edge cases."""
from __future__ import annotations
import time
import pytest
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from models import CheckoutPayload, CardData, TelemetryData, KeystrokeDynamics, MouseDynamics, InteractionStats
from agents.tier1_router import Tier1Router


def make_payload(**overrides) -> CheckoutPayload:
    base = dict(
        name="Jane Smith", email="jane@example.com",
        address="123 Main St", city="Boston", zip="02101",
        card=CardData(number="4111 1111 1111 1111", expiry="12/28", cvv="123"),
        amount=150.00, currency="USD",
    )
    base.update(overrides)
    return CheckoutPayload(**base)

def make_telemetry() -> TelemetryData:
    return TelemetryData(
        keystroke_dynamics=KeystrokeDynamics(typing_speed_wpm=60, variance=8.5, backspace_count=2, field_focus_sequence=["name","email","card"]),
        mouse_dynamics=MouseDynamics(movement_count=45, jitter_score=12.0, is_bot_pattern=False),
        interaction_stats=InteractionStats(paste_count=0, tab_key_count=3, time_on_page_seconds=45),
    )


# ── Happy path ─────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_valid_payload_passes():
    report = await Tier1Router.process(make_payload(), make_telemetry(), "192.168.1.1")
    assert report.status == "SUCCESS"

@pytest.mark.asyncio
async def test_valid_payload_has_output():
    report = await Tier1Router.process(make_payload(), make_telemetry(), "10.0.0.1")
    assert report.output is not None

# ── Missing / invalid fields ───────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_empty_name_fails():
    report = await Tier1Router.process(make_payload(name=""), make_telemetry(), "10.0.0.1")
    assert report.status == "FAILED"

@pytest.mark.asyncio
async def test_whitespace_name_fails():
    report = await Tier1Router.process(make_payload(name="   "), make_telemetry(), "10.0.0.1")
    assert report.status == "FAILED"

@pytest.mark.asyncio
async def test_empty_email_fails():
    report = await Tier1Router.process(make_payload(email=""), make_telemetry(), "10.0.0.1")
    assert report.status == "FAILED"

@pytest.mark.asyncio
async def test_zero_amount_fails():
    report = await Tier1Router.process(make_payload(amount=0), make_telemetry(), "10.0.0.1")
    assert report.status == "FAILED"

@pytest.mark.asyncio
async def test_negative_amount_fails():
    report = await Tier1Router.process(make_payload(amount=-50), make_telemetry(), "10.0.0.1")
    assert report.status == "FAILED"

@pytest.mark.asyncio
async def test_empty_card_number_fails():
    p = make_payload()
    p.card.number = ""
    report = await Tier1Router.process(p, make_telemetry(), "10.0.0.1")
    assert report.status == "FAILED"

# ── IP flagging ────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_suspicious_ip_flagged():
    report = await Tier1Router.process(make_payload(), make_telemetry(), "45.45.1.2")
    assert report.output is not None
    assert report.output.get("ipFlagged") is True

@pytest.mark.asyncio
async def test_tor_ip_flagged():
    report = await Tier1Router.process(make_payload(), make_telemetry(), "185.220.101.5")
    assert report.output is not None
    assert report.output.get("ipFlagged") is True

@pytest.mark.asyncio
async def test_clean_ip_not_flagged():
    report = await Tier1Router.process(make_payload(), make_telemetry(), "192.168.1.1")
    assert report.output is not None
    assert report.output.get("ipFlagged") is False

# ── Latency SLA ────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_tier1_completes_under_30ms():
    start = time.monotonic()
    await Tier1Router.process(make_payload(), make_telemetry(), "10.0.0.1")
    elapsed_ms = (time.monotonic() - start) * 1000
    assert elapsed_ms < 30, f"Tier-1 took {elapsed_ms:.1f}ms — SLA is 30ms"

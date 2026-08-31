"""Unit tests — Tier-1 Router: validation, IP flagging, edge cases."""
from __future__ import annotations
import time
import pytest
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from models import (
    CheckoutPayload, CardDetails, TelemetryData,
    KeystrokeDynamics, MouseDynamics, InteractionStats, DeviceTelemetry,
)
from agents.tier1_router import Tier1Router


def make_payload(**overrides) -> CheckoutPayload:
    base = dict(
        name="Jane Smith", email="jane@example.com",
        address="123 Main St", city="Boston", zip="02101",
        card=CardDetails(number="4111 1111 1111 1111", expiry="12/28", cvv="123"),
        amount=150.00, currency="USD",
    )
    base.update(overrides)
    return CheckoutPayload(**base)

def make_telemetry() -> TelemetryData:
    return TelemetryData(
        keystroke_dynamics=KeystrokeDynamics(
            average_keypress_duration=80.0,
            flight_intervals=[75.0, 82.0, 78.0, 80.0],
            typing_speed_wpm=60,
            backspace_count=2,
        ),
        mouse_dynamics=MouseDynamics(
            jitter_score=12.0,
            total_movements=45,
            idle_time_ms=200.0,
            is_bot_pattern=False,
        ),
        device_telemetry=DeviceTelemetry(
            user_agent="Mozilla/5.0 (Test)",
            screen_width=1920,
            screen_height=1080,
            timezone="America/New_York",
            os="Test",
        ),
        interaction_stats=InteractionStats(
            time_spent_ms=45000.0,
            paste_count=0,
            is_auto_filled=False,
        ),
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

# ── Luhn / repeated-digit card validation ─────────────────────────────────────

@pytest.mark.asyncio
async def test_all_zeros_card_fails():
    p = make_payload()
    p.card.number = "0000000000000000"
    report = await Tier1Router.process(p, make_telemetry(), "10.0.0.1")
    assert report.status == "FAILED"

@pytest.mark.asyncio
async def test_all_same_digit_card_fails():
    p = make_payload()
    p.card.number = "5555555555555555"
    report = await Tier1Router.process(p, make_telemetry(), "10.0.0.1")
    assert report.status == "FAILED"

@pytest.mark.asyncio
async def test_luhn_invalid_card_fails():
    p = make_payload()
    p.card.number = "1234567890123456"   # real junk — fails Luhn
    report = await Tier1Router.process(p, make_telemetry(), "10.0.0.1")
    assert report.status == "FAILED"

@pytest.mark.asyncio
async def test_luhn_valid_card_passes():
    p = make_payload()
    p.card.number = "4111111111111111"   # Visa test PAN — passes Luhn
    report = await Tier1Router.process(p, make_telemetry(), "10.0.0.1")
    assert report.status == "SUCCESS"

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

"""Unit tests — Tier-3 Risk Engine: score deltas, thresholds, decision mapping."""
from __future__ import annotations
import pytest
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from models import (
    TelemetryData, KeystrokeDynamics, MouseDynamics, InteractionStats, DeviceTelemetry,
)
from agents.tier3_risk import Tier3RiskEngine


def make_telemetry(
    typing_speed_wpm: float = 60,
    flight_intervals: list | None = None,
    average_keypress_duration: float = 80.0,
    backspace_count: int = 2,
    total_movements: int = 40,
    idle_time_ms: float = 500.0,
    jitter_score: float = 15.0,
    is_bot_pattern: bool = False,
    paste_count: int = 0,
    is_auto_filled: bool = False,
    time_spent_ms: float = 45000.0,
) -> TelemetryData:
    # Default: high-variance intervals so the zero-variance signal never fires by accident
    if flight_intervals is None:
        flight_intervals = [80.0, 120.0, 90.0, 110.0]
    return TelemetryData(
        keystroke_dynamics=KeystrokeDynamics(
            average_keypress_duration=average_keypress_duration,
            flight_intervals=flight_intervals,
            typing_speed_wpm=typing_speed_wpm,
            backspace_count=backspace_count,
        ),
        mouse_dynamics=MouseDynamics(
            jitter_score=jitter_score,
            total_movements=total_movements,
            idle_time_ms=idle_time_ms,
            is_bot_pattern=is_bot_pattern,
        ),
        device_telemetry=DeviceTelemetry(
            user_agent="Mozilla/5.0 (Test)",
            screen_width=1920,
            screen_height=1080,
            timezone="America/New_York",
            os="Test",
        ),
        interaction_stats=InteractionStats(
            time_spent_ms=time_spent_ms,
            paste_count=paste_count,
            is_auto_filled=is_auto_filled,
        ),
    )


# ── Base score ─────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_clean_human_has_low_risk():
    report = await Tier3RiskEngine.process(make_telemetry(), 150.00)
    assert report.output["riskScore"] < 25
    assert report.output["riskLevel"] == "LOW"
    assert report.output["decision"] == "APPROVE"

# ── Individual signal deltas ───────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_paste_event_adds_25():
    clean   = await Tier3RiskEngine.process(make_telemetry(paste_count=0), 150.00)
    pasted  = await Tier3RiskEngine.process(make_telemetry(paste_count=1), 150.00)
    delta   = pasted.output["riskScore"] - clean.output["riskScore"]
    assert delta == 25, f"Expected +25 for paste, got +{delta}"

@pytest.mark.asyncio
async def test_fast_typing_adds_15():
    clean  = await Tier3RiskEngine.process(make_telemetry(typing_speed_wpm=60), 150.00)
    fast   = await Tier3RiskEngine.process(make_telemetry(typing_speed_wpm=190), 150.00)
    delta  = fast.output["riskScore"] - clean.output["riskScore"]
    assert delta == 15, f"Expected +15 for fast typing, got +{delta}"

@pytest.mark.asyncio
async def test_zero_variance_adds_30():
    # Both at 190 WPM so the speed signal (+15) is identical in both cases.
    # High-variance intervals → clean (no zero-var signal).
    # Identical intervals (variance = 0) + WPM > 100 → robotic (+30).
    clean = await Tier3RiskEngine.process(
        make_telemetry(typing_speed_wpm=190, flight_intervals=[20.0, 80.0, 40.0, 60.0]), 150.00
    )
    robotic = await Tier3RiskEngine.process(
        make_telemetry(typing_speed_wpm=190, flight_intervals=[50.0, 50.0, 50.0, 50.0]), 150.00
    )
    delta = robotic.output["riskScore"] - clean.output["riskScore"]
    assert delta == 30, f"Expected +30 for zero variance, got +{delta}"

@pytest.mark.asyncio
async def test_bot_pattern_adds_40():
    clean = await Tier3RiskEngine.process(make_telemetry(is_bot_pattern=False), 150.00)
    bot   = await Tier3RiskEngine.process(make_telemetry(is_bot_pattern=True), 150.00)
    delta = bot.output["riskScore"] - clean.output["riskScore"]
    assert delta == 40, f"Expected +40 for bot pattern, got +{delta}"

@pytest.mark.asyncio
async def test_zero_mouse_movement_adds_20():
    clean    = await Tier3RiskEngine.process(make_telemetry(total_movements=40), 150.00)
    headless = await Tier3RiskEngine.process(make_telemetry(total_movements=0), 150.00)
    delta    = headless.output["riskScore"] - clean.output["riskScore"]
    assert delta == 20, f"Expected +20 for zero mouse movement, got +{delta}"

@pytest.mark.asyncio
async def test_high_amount_adds_10():
    normal   = await Tier3RiskEngine.process(make_telemetry(), 150.00)
    high     = await Tier3RiskEngine.process(make_telemetry(), 1500.00)
    delta    = high.output["riskScore"] - normal.output["riskScore"]
    assert delta == 10, f"Expected +10 for amount > $1000, got +{delta}"

@pytest.mark.asyncio
async def test_high_jitter_adds_15():
    clean      = await Tier3RiskEngine.process(make_telemetry(jitter_score=15.0), 150.00)
    high_jitter = await Tier3RiskEngine.process(make_telemetry(jitter_score=85.0), 150.00)
    delta       = high_jitter.output["riskScore"] - clean.output["riskScore"]
    assert delta == 15, f"Expected +15 for jitter > 80, got +{delta}"

# ── Decision thresholds ────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_bot_pattern_triggers_critical_decline():
    # bot_pattern (+40) + zero_variance (+30) + fast_typing (+15) → score ≥ 75
    report = await Tier3RiskEngine.process(
        make_telemetry(
            is_bot_pattern=True,
            flight_intervals=[50.0, 50.0, 50.0, 50.0],
            typing_speed_wpm=190,
        ), 150.00
    )
    assert report.output["riskScore"] >= 75
    assert report.output["riskLevel"] == "CRITICAL"
    assert report.output["decision"] == "DECLINE"

@pytest.mark.asyncio
async def test_paste_only_triggers_review():
    # paste (+25) alone → score = 35 → MEDIUM/REVIEW
    report = await Tier3RiskEngine.process(make_telemetry(paste_count=1), 150.00)
    assert 25 <= report.output["riskScore"] < 75
    assert report.output["decision"] == "REVIEW"

@pytest.mark.asyncio
async def test_score_capped_at_100():
    # All signals stacked should not exceed 100
    report = await Tier3RiskEngine.process(
        make_telemetry(
            is_bot_pattern=True,
            flight_intervals=[50.0, 50.0, 50.0, 50.0],
            typing_speed_wpm=190,
            paste_count=1,
            total_movements=0,
            jitter_score=85.0,
        ), 1500.00
    )
    assert report.output["riskScore"] <= 100

# ── T3: Three-tier amount risk scoring ────────────────────────────────────────

@pytest.mark.asyncio
async def test_amount_1500_adds_10():
    """$1,000–$9,999 → +10 (elevated value)."""
    base   = await Tier3RiskEngine.process(make_telemetry(), 500.00)
    high   = await Tier3RiskEngine.process(make_telemetry(), 1500.00)
    delta  = high.output["riskScore"] - base.output["riskScore"]
    assert delta == 10, f"Expected +10 for $1,500, got +{delta}"

@pytest.mark.asyncio
async def test_amount_15000_adds_20():
    """$10,000–$49,999 → +20 (elevated monitoring)."""
    base   = await Tier3RiskEngine.process(make_telemetry(), 500.00)
    high   = await Tier3RiskEngine.process(make_telemetry(), 15000.00)
    delta  = high.output["riskScore"] - base.output["riskScore"]
    assert delta == 20, f"Expected +20 for $15,000, got +{delta}"

@pytest.mark.asyncio
async def test_amount_55000_adds_65_and_declines():
    """$50,000+ → +65, exceeds CNP ceiling → DECLINE regardless of other signals."""
    report = await Tier3RiskEngine.process(make_telemetry(), 55000.00)
    base   = await Tier3RiskEngine.process(make_telemetry(), 500.00)
    delta  = report.output["riskScore"] - base.output["riskScore"]
    assert delta == 65, f"Expected +65 for $55,000, got +{delta}"
    assert report.output["decision"] == "DECLINE", (
        f"Expected DECLINE for $55k transaction, got {report.output['decision']}"
    )

# ── Output structure ───────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_output_has_required_keys():
    report = await Tier3RiskEngine.process(make_telemetry(), 150.00)
    for key in ["riskScore", "riskLevel", "decision", "telemetryAnalysis"]:
        assert key in report.output, f"Missing key: {key}"

# ── Latency SLA ────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_tier3_local_fallback_under_150ms():
    """With no GROQ_API_KEY, local engine must complete well under 150ms."""
    import time
    import unittest.mock as mock
    with mock.patch.dict(os.environ, {"GROQ_API_KEY": ""}):
        start = time.monotonic()
        await Tier3RiskEngine.process(make_telemetry(), 150.00)
        elapsed_ms = (time.monotonic() - start) * 1000
    assert elapsed_ms < 150, f"Tier-3 local took {elapsed_ms:.1f}ms — SLA is 150ms"

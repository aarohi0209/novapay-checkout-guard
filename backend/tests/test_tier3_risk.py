"""Unit tests — Tier-3 Risk Engine: score deltas, thresholds, decision mapping."""
from __future__ import annotations
import pytest
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from models import TelemetryData, KeystrokeDynamics, MouseDynamics, InteractionStats
from agents.tier3_risk import Tier3RiskEngine


def make_telemetry(
    typing_speed_wpm=60, variance=8.5, backspace_count=2,
    movement_count=40, jitter_score=15.0, is_bot_pattern=False,
    paste_count=0, time_on_page=45,
) -> TelemetryData:
    return TelemetryData(
        keystroke_dynamics=KeystrokeDynamics(
            typing_speed_wpm=typing_speed_wpm, variance=variance,
            backspace_count=backspace_count, field_focus_sequence=["name","email","card"],
        ),
        mouse_dynamics=MouseDynamics(
            movement_count=movement_count, jitter_score=jitter_score,
            is_bot_pattern=is_bot_pattern,
        ),
        interaction_stats=InteractionStats(
            paste_count=paste_count, tab_key_count=3,
            time_on_page_seconds=time_on_page,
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
    clean   = await Tier3RiskEngine.process(make_telemetry(variance=8.5), 150.00)
    robotic = await Tier3RiskEngine.process(make_telemetry(variance=0.0), 150.00)
    delta   = robotic.output["riskScore"] - clean.output["riskScore"]
    assert delta == 30, f"Expected +30 for zero variance, got +{delta}"

@pytest.mark.asyncio
async def test_bot_pattern_adds_40():
    clean = await Tier3RiskEngine.process(make_telemetry(is_bot_pattern=False), 150.00)
    bot   = await Tier3RiskEngine.process(make_telemetry(is_bot_pattern=True), 150.00)
    delta = bot.output["riskScore"] - clean.output["riskScore"]
    assert delta == 40, f"Expected +40 for bot pattern, got +{delta}"

@pytest.mark.asyncio
async def test_zero_mouse_movement_adds_20():
    clean    = await Tier3RiskEngine.process(make_telemetry(movement_count=40), 150.00)
    headless = await Tier3RiskEngine.process(make_telemetry(movement_count=0), 150.00)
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
        make_telemetry(is_bot_pattern=True, variance=0.0, typing_speed_wpm=190), 150.00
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
            is_bot_pattern=True, variance=0.0, typing_speed_wpm=190,
            paste_count=1, movement_count=0, jitter_score=85.0
        ), 1500.00
    )
    assert report.output["riskScore"] <= 100

# ── Output structure ───────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_output_has_required_keys():
    report = await Tier3RiskEngine.process(make_telemetry(), 150.00)
    for key in ["riskScore", "riskLevel", "decision", "signals"]:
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

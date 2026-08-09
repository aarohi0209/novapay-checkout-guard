"""Unit tests — Tier-4 Compliance: SHA-256 tokenization, card masking, PAN isolation."""
from __future__ import annotations
import hashlib
import pytest
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from agents.tier4_compliance import Tier4Compliance


VISA_PAN   = "4242881290123004"
MC_PAN     = "5412751234567890"
AMEX_PAN   = "371449635398431"


# ── Tokenization ───────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_token_is_64_char_hex():
    report = await Tier4Compliance.process(VISA_PAN)
    token  = report.output["tokenizedCard"]
    assert len(token) == 64
    assert all(c in "0123456789abcdef" for c in token)

@pytest.mark.asyncio
async def test_same_pan_produces_same_token():
    report1 = await Tier4Compliance.process(VISA_PAN)
    report2 = await Tier4Compliance.process(VISA_PAN)
    assert report1.output["tokenizedCard"] == report2.output["tokenizedCard"]

@pytest.mark.asyncio
async def test_different_pans_produce_different_tokens():
    report1 = await Tier4Compliance.process(VISA_PAN)
    report2 = await Tier4Compliance.process(MC_PAN)
    assert report1.output["tokenizedCard"] != report2.output["tokenizedCard"]

# ── Masking ────────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_masked_card_format():
    report = await Tier4Compliance.process(VISA_PAN)
    masked = report.output["maskedCardNumber"]
    assert masked.startswith("xxxx-xxxx-xxxx-")

@pytest.mark.asyncio
async def test_masked_card_shows_last_4_digits():
    report = await Tier4Compliance.process(VISA_PAN)
    masked = report.output["maskedCardNumber"]
    last4  = VISA_PAN[-4:]
    assert masked.endswith(last4)

@pytest.mark.asyncio
async def test_raw_pan_not_in_output():
    report = await Tier4Compliance.process(VISA_PAN)
    output_str = str(report.output)
    assert VISA_PAN not in output_str

@pytest.mark.asyncio
async def test_raw_pan_not_in_details():
    report = await Tier4Compliance.process(VISA_PAN)
    assert VISA_PAN not in (report.details or "")

# ── Status ─────────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_tier4_returns_success():
    report = await Tier4Compliance.process(VISA_PAN)
    assert report.status == "SUCCESS"

@pytest.mark.asyncio
async def test_tier4_works_for_amex():
    report = await Tier4Compliance.process(AMEX_PAN)
    assert report.status == "SUCCESS"
    assert report.output["maskedCardNumber"].endswith(AMEX_PAN[-4:])

# ── Latency SLA ────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_tier4_completes_under_20ms():
    import time
    start = time.monotonic()
    await Tier4Compliance.process(VISA_PAN)
    elapsed_ms = (time.monotonic() - start) * 1000
    assert elapsed_ms < 20, f"Tier-4 took {elapsed_ms:.1f}ms — SLA is 20ms"

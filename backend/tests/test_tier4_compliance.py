"""Unit tests — Tier-4 Compliance: HMAC-SHA256 tokenization, card masking, PAN isolation."""
from __future__ import annotations
import hashlib
import hmac
import unittest.mock as mock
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

# ── T2: HMAC-SHA256 key isolation ─────────────────────────────────────────────

@pytest.mark.asyncio
async def test_token_uses_hmac_not_plain_sha256():
    """Token must change when the HMAC key changes — plain SHA-256 would not."""
    report_key_a = await Tier4Compliance.process(VISA_PAN)
    with mock.patch.dict(os.environ, {"HMAC_SECRET": "different_secret_key_xyz"}):
        report_key_b = await Tier4Compliance.process(VISA_PAN)
    assert report_key_a.output["tokenizedCard"] != report_key_b.output["tokenizedCard"], (
        "Same PAN produced same token with different HMAC keys — "
        "implementation must use HMAC, not plain SHA-256"
    )

@pytest.mark.asyncio
async def test_token_matches_manual_hmac_calculation():
    """Token must equal hmac.new(secret, pan, sha256).hexdigest() exactly."""
    secret = "NOVAPAY_2026_DEV_FALLBACK_DO_NOT_USE_IN_PROD"
    with mock.patch.dict(os.environ, {"HMAC_SECRET": secret}):
        report = await Tier4Compliance.process(VISA_PAN)
    expected = hmac.new(secret.encode(), VISA_PAN.encode(), hashlib.sha256).hexdigest()
    assert report.output["tokenizedCard"] == expected

# ── Latency SLA ────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_tier4_completes_under_20ms():
    import time
    start = time.monotonic()
    await Tier4Compliance.process(VISA_PAN)
    elapsed_ms = (time.monotonic() - start) * 1000
    assert elapsed_ms < 20, f"Tier-4 took {elapsed_ms:.1f}ms — SLA is 20ms"

"""Unit tests — DatabaseStore and UserProfileStore: CRUD, overrides, prefill."""
from __future__ import annotations
import pytest
from datetime import datetime, timezone
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from db import DatabaseStore, UserProfileStore
from models import (
    TransactionRecord, CheckoutData, TierReports, AgentReport
)


_TEST_IDS = {"tx_unit_001", "tx_unit_002", "tx_unit_003", "tx_unit_004", "tx_unit_005", "tx_test_001"}


@pytest.fixture(autouse=True)
def isolate_test_transactions():
    """Remove test-only IDs before each test and restore on teardown.
    Prevents test runs from polluting transactions.json with duplicate records."""
    DatabaseStore._transactions = [tx for tx in DatabaseStore._transactions if tx.id not in _TEST_IDS]
    yield
    DatabaseStore._transactions = [tx for tx in DatabaseStore._transactions if tx.id not in _TEST_IDS]
    DatabaseStore._save()


def make_tx(tx_id="tx_test_001", email="test@example.com", amount=100.0, decision="APPROVED") -> TransactionRecord:
    dummy_report = AgentReport(status="SUCCESS", latency_ms=10.0, details="test", output={})
    return TransactionRecord(
        id=tx_id,
        timestamp=datetime.now(timezone.utc).isoformat(),
        checkout_data=CheckoutData(
            name="Test User", email=email, address="1 Test St",
            city="Testville", zip="12345", amount=amount, currency="USD",
        ),
        masked_card="xxxx-xxxx-xxxx-1234",
        tokenized_card="abc123def456" * 4,
        final_decision=decision,
        total_latency_ms=120.0,
        tiers=TierReports(
            tier1=dummy_report, tier2=dummy_report,
            tier3=dummy_report, tier4=dummy_report,
        ),
    )


# ── DatabaseStore ──────────────────────────────────────────────────────────────

def test_create_and_retrieve_transaction():
    tx = make_tx("tx_unit_001")
    DatabaseStore.create(tx)
    result = DatabaseStore.get_by_id("tx_unit_001")
    assert result is not None
    assert result.id == "tx_unit_001"

def test_create_is_upsert_not_duplicate():
    """Creating the same ID twice must replace, not append."""
    tx_v1 = make_tx("tx_unit_001", amount=100.0)
    tx_v2 = make_tx("tx_unit_001", amount=999.0)
    DatabaseStore.create(tx_v1)
    DatabaseStore.create(tx_v2)
    all_ids = [tx.id for tx in DatabaseStore.get_all()]
    assert all_ids.count("tx_unit_001") == 1, "Duplicate IDs found — create() must upsert"
    result = DatabaseStore.get_by_id("tx_unit_001")
    assert result.checkout_data.amount == 999.0, "Second write should overwrite first"

def test_get_all_returns_list():
    assert isinstance(DatabaseStore.get_all(), list)

def test_get_nonexistent_returns_none():
    assert DatabaseStore.get_by_id("tx_does_not_exist") is None

def test_update_decision_approved():
    tx = make_tx("tx_unit_002", decision="REVIEW_QUEUE")
    DatabaseStore.create(tx)
    result = DatabaseStore.update_decision("tx_unit_002", "APPROVED", "Marcus Rivera")
    assert result is True
    updated = DatabaseStore.get_by_id("tx_unit_002")
    assert updated.final_decision == "APPROVED"

def test_update_decision_declined():
    tx = make_tx("tx_unit_003", decision="REVIEW_QUEUE")
    DatabaseStore.create(tx)
    DatabaseStore.update_decision("tx_unit_003", "DECLINED", "Marcus Rivera")
    updated = DatabaseStore.get_by_id("tx_unit_003")
    assert updated.final_decision == "DECLINED"

def test_update_decision_records_reviewer():
    tx = make_tx("tx_unit_004", decision="REVIEW_QUEUE")
    DatabaseStore.create(tx)
    DatabaseStore.update_decision("tx_unit_004", "APPROVED", "Marcus Rivera")
    updated = DatabaseStore.get_by_id("tx_unit_004")
    manual = updated.tiers.tier1.output.get("manualReview", {})
    assert manual.get("overriddenBy") == "Marcus Rivera"

def test_update_decision_nonexistent_returns_false():
    result = DatabaseStore.update_decision("tx_does_not_exist", "APPROVED", "Anyone")
    assert result is False

def test_update_tier5_writes_report():
    tx = make_tx("tx_unit_005")
    DatabaseStore.create(tx)
    audit_report = AgentReport(
        status="SUCCESS", latency_ms=800.0, details="Audit done",
        output={"auditScore": 5, "auditDecision": "CONFIRM_SAFE",
                "fraudVectorsFound": [], "geminiInsight": "All clear.",
                "crossReferenceCount": 0, "historicalPatternMatched": False}
    )
    DatabaseStore.update_tier5("tx_unit_005", audit_report)
    updated = DatabaseStore.get_by_id("tx_unit_005")
    assert updated.tiers.tier5 is not None
    assert updated.tiers.tier5.output["auditDecision"] == "CONFIRM_SAFE"


# ── UserProfileStore ───────────────────────────────────────────────────────────

def test_known_email_returns_profile():
    profile = UserProfileStore.get_by_email("customer@novapay.com")
    assert profile is not None
    assert profile["name"] == "Alex Sterling"

def test_known_legacy_email_returns_profile():
    profile = UserProfileStore.get_by_email("alex.sterling@enterprise.com")
    assert profile is not None

def test_unknown_email_returns_none():
    profile = UserProfileStore.get_by_email("nobody@unknown.com")
    assert profile is None

def test_profile_does_not_contain_card_data():
    profile = UserProfileStore.get_by_email("customer@novapay.com")
    assert "card" not in profile
    assert "cvv" not in profile
    assert "pan" not in profile

def test_case_insensitive_email_lookup():
    profile = UserProfileStore.get_by_email("CUSTOMER@NOVAPAY.COM")
    assert profile is not None

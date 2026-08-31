"""
Transaction store — persists to transactions.json alongside users.json.

Seed data is written once on first startup; subsequent restarts load the
persisted file so analyst overrides and new transactions survive restarts.
"""

from __future__ import annotations
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from models import (
    AgentReport,
    CheckoutData,
    TierReports,
    TransactionRecord,
)

_DB_FILE = Path(__file__).parent / "transactions.json"


def _days_ago(n: int) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=n)).isoformat()


# ─── Seed Data ────────────────────────────────────────────────────────────────

_SEED: list[TransactionRecord] = [
    TransactionRecord(
        id="tx_009",
        timestamp=_days_ago(1),
        checkout_data=CheckoutData(name="Marcus Stone", email="mstone@stone-consulting.com",
                                   address="12 Pine Rd", city="Seattle", zip="98101",
                                   amount=140.00, currency="USD"),
        masked_card="xxxx-xxxx-xxxx-5521",
        tokenized_card="c01826f1fa41de2a70bf93c12a7f054a0f4439c33d838933b93e8293774883ab",
        final_decision="APPROVED", total_latency_ms=105,
        tiers=TierReports(
            tier1=AgentReport(status="SUCCESS", latency_ms=8,
                              details="Valid payload. IP subnet local to Seattle region.",
                              output={"sanitized": True, "ipWhitelistCheck": "Standard Residential",
                                      "rateLimitCheck": "Passed (10req/sec ceiling)", "allowed": True}),
            tier2=AgentReport(status="SUCCESS", latency_ms=14,
                              details="Bank routing optimized through Standard Pacific US route.",
                              output={"regionalBankRoute": "Chase Pay Regional Acquirer",
                                      "optimizedRoutingPath": ["Merchant API Gateway", "Visa Net", "Chase Commerce"]}),
            tier3=AgentReport(status="SUCCESS", latency_ms=62,
                              details="Human telemetry verified: steady stroke speed (140 CPM), normal mouse jitter (22.8%).",
                              output={"riskScore": 14, "riskLevel": "LOW", "decision": "APPROVE",
                                      "telemetryAnalysis": {"keystrokeAnomaly": False, "mousePatternAnomaly": False, "speedAnomaly": False},
                                      "aiModelUsed": "Groq (Llama-3-8B)", "confidenceScore": 0.94}),
            tier4=AgentReport(status="SUCCESS", latency_ms=21,
                              details="HMAC-SHA256 token generated. Raw PAN discarded. PCI-DSS context isolated.",
                              output={"tokenizedCard": "c01826f1...", "maskedCardNumber": "xxxx-xxxx-xxxx-5521",
                                      "maskedCVV": "***", "isPciCompliant": True, "encryptionAlgorithm": "HMAC-SHA256"}),
            tier5=AgentReport(status="SUCCESS", latency_ms=1120,
                              details="Async audit confirms consistent transactional pattern.",
                              output={"auditScore": 11, "auditDecision": "CONFIRM_SAFE",
                                      "fraudVectorsFound": [],
                                      "geminiInsight": "Clean biometrics, consistent regional context.",
                                      "crossReferenceCount": 2, "historicalPatternMatched": True}),
        ),
    ),
    TransactionRecord(
        id="tx_008",
        timestamp=_days_ago(2),
        checkout_data=CheckoutData(name="Clara Vance", email="clara.vance@example.com",
                                   address="742 Evergreen Terrace", city="Springfield", zip="97477",
                                   amount=95.00, currency="USD"),
        masked_card="xxxx-xxxx-xxxx-4242",
        tokenized_card="8b233a59df6e04313f8de42a2af211ae1a3d9029a1b9ac95ef2fe5443fa92e62",
        final_decision="APPROVED", total_latency_ms=98,
        tiers=TierReports(
            tier1=AgentReport(status="SUCCESS", latency_ms=7,
                              details="Valid profile, known whitelisted household account.",
                              output={"sanitized": True, "ipWhitelistCheck": "Standard Residential",
                                      "rateLimitCheck": "Passed", "allowed": True}),
            tier2=AgentReport(status="SUCCESS", latency_ms=11,
                              details="Preferred Chase Pay regional route Northeast utilized.",
                              output={"regionalBankRoute": "Chase Pay Northeast",
                                      "optimizedRoutingPath": ["Merchant API Gateway", "Visa Net", "Chase Commerce"]}),
            tier3=AgentReport(status="SUCCESS", latency_ms=58,
                              details="Human biometrics confirmed. Normal speed and variation.",
                              output={"riskScore": 5, "riskLevel": "LOW", "decision": "APPROVE",
                                      "telemetryAnalysis": {"keystrokeAnomaly": False, "mousePatternAnomaly": False, "speedAnomaly": False},
                                      "aiModelUsed": "Groq (Llama-3-8B)", "confidenceScore": 0.99}),
            tier4=AgentReport(status="SUCCESS", latency_ms=22,
                              details="Sealed secure context storage token.",
                              output={"maskedCardNumber": "xxxx-xxxx-xxxx-4242", "isPciCompliant": True}),
            tier5=AgentReport(status="SUCCESS", latency_ms=1320,
                              details="Verified Springfield resident history checks passed.",
                              output={"auditScore": 4, "auditDecision": "CONFIRM_SAFE",
                                      "fraudVectorsFound": [],
                                      "geminiInsight": "Signature correlates 97.4% with previous Vance card footprint.",
                                      "crossReferenceCount": 5, "historicalPatternMatched": True}),
        ),
    ),
    TransactionRecord(
        id="tx_007",
        timestamp=_days_ago(4),
        checkout_data=CheckoutData(name="Buster Bottington", email="buster@fraudster.net",
                                   address="1 Main St", city="Reykjavik", zip="101",
                                   amount=1200.00, currency="USD"),
        masked_card="xxxx-xxxx-xxxx-3312",
        tokenized_card="d9e83c0fec829ed937ea219ba38fe2a18fbce9d2e13bc9873d12bc87e912bc0f",
        final_decision="DECLINED", total_latency_ms=120,
        tiers=TierReports(
            tier1=AgentReport(status="WARNING", latency_ms=15,
                              details="Flagged: IP identified as a public Tor exit node proxy.",
                              output={"sanitized": True, "ipWhitelistCheck": "TOR Node VPN Flagged",
                                      "rateLimitCheck": "Passed", "allowed": True}),
            tier2=AgentReport(status="SUCCESS", latency_ms=18,
                              details="Card network fallback to International Gateway.",
                              output={"regionalBankRoute": "Citibank EMEA/APAC Gateway",
                                      "optimizedRoutingPath": ["Merchant API Gateway", "Citi Core"]}),
            tier3=AgentReport(status="FAILED", latency_ms=65,
                              details="Robotic automation: mouse trajectory 100% linear, keystroke timing flat 1ms intervals.",
                              output={"riskScore": 98, "riskLevel": "CRITICAL", "decision": "DECLINE",
                                      "telemetryAnalysis": {"keystrokeAnomaly": True, "mousePatternAnomaly": True, "speedAnomaly": True},
                                      "aiModelUsed": "Groq (Llama-3-8B)", "confidenceScore": 1.0}),
            tier4=AgentReport(status="SUCCESS", latency_ms=22,
                              details="PCI logging sanitizer isolated credentials.",
                              output={"maskedCardNumber": "xxxx-xxxx-xxxx-3312", "isPciCompliant": True}),
            tier5=AgentReport(status="FAILED", latency_ms=1040,
                              details="Gemini audit confirms malicious BOT script activity.",
                              output={"auditScore": 98, "auditDecision": "CONFIRMED_FRAUD",
                                      "fraudVectorsFound": ["TOR_EXIT_NODE", "REPETITIVE_BIOMETRICS", "ZERO_VARIANCE_KEYSTROKES"],
                                      "geminiInsight": "Clear non-human telemetry. Keyboard times have 0 variance, mouse follows perfect straight coordinates. Active Tor server origin.",
                                      "crossReferenceCount": 0, "historicalPatternMatched": False}),
        ),
    ),
    TransactionRecord(
        id="tx_006",
        timestamp=_days_ago(6),
        checkout_data=CheckoutData(name="Elena Rostova", email="erostova@techcorp.com",
                                   address="88 Wall St", city="New York", zip="10005",
                                   amount=620.00, currency="USD"),
        masked_card="xxxx-xxxx-xxxx-8012",
        tokenized_card="fc21183dfae98ca019fe21bc98fae4590cfbc12c34d89a2b109e8f1bc201bc93",
        final_decision="REVIEW_QUEUE", total_latency_ms=115,
        tiers=TierReports(
            tier1=AgentReport(status="SUCCESS", latency_ms=9,
                              details="Strict schema validated. High value corporate payload.",
                              output={"sanitized": True, "ipWhitelistCheck": "Standard Residential",
                                      "rateLimitCheck": "Passed", "allowed": True}),
            tier2=AgentReport(status="SUCCESS", latency_ms=15,
                              details="Routed via Chase FastRoute.",
                              output={"regionalBankRoute": "Chase Pay Northeast",
                                      "optimizedRoutingPath": ["Merchant API Gateway", "Visa Net", "Chase Commerce"]}),
            tier3=AgentReport(status="SUCCESS", latency_ms=68,
                              details="Slight mouse micro-trajectory jitter. Typing speed rapid.",
                              output={"riskScore": 55, "riskLevel": "MEDIUM", "decision": "REVIEW",
                                      "telemetryAnalysis": {"keystrokeAnomaly": False, "mousePatternAnomaly": True, "speedAnomaly": False},
                                      "aiModelUsed": "Groq (Llama-3-8B)", "confidenceScore": 0.72}),
            tier4=AgentReport(status="SUCCESS", latency_ms=23,
                              details="Tokenized completely.",
                              output={"maskedCardNumber": "xxxx-xxxx-xxxx-8012", "isPciCompliant": True}),
            tier5=AgentReport(status="FLAGGED", latency_ms=1540,
                              details="Deep audit recommends manual verification.",
                              output={"auditScore": 52, "auditDecision": "USER_SUSPICIOUS",
                                      "fraudVectorsFound": ["CLIPBOARD_PASTE_ATTACK"],
                                      "geminiInsight": "Copy-paste patterns on secure fields. Rare device signature vs corporate norm.",
                                      "crossReferenceCount": 1, "historicalPatternMatched": False}),
        ),
    ),
    TransactionRecord(
        id="tx_005",
        timestamp=_days_ago(8),
        checkout_data=CheckoutData(name="John Doe", email="jdoe@gmail.com",
                                   address="123 Cherry Lane", city="Denver", zip="80202",
                                   amount=12.50, currency="USD"),
        masked_card="xxxx-xxxx-xxxx-1111",
        tokenized_card="c192038bfeea9a2bc201bcdee9aefb41c09ebcd342fed4e8a1bc9aab01cbbc92",
        final_decision="APPROVED", total_latency_ms=82,
        tiers=TierReports(
            tier1=AgentReport(status="SUCCESS", latency_ms=6, details="Standard parameters approved.",
                              output={"sanitized": True, "ipWhitelistCheck": "Standard Residential",
                                      "rateLimitCheck": "Passed", "allowed": True}),
            tier2=AgentReport(status="SUCCESS", latency_ms=10, details="Optimal regional Wells Route selected.",
                              output={"regionalBankRoute": "Wells Fargo West Coast",
                                      "optimizedRoutingPath": ["Merchant API Gateway", "Mastercard Banknet", "Wells Fargo"]}),
            tier3=AgentReport(status="SUCCESS", latency_ms=44,
                              details="Organic human biometrics confirmed. 72 WPM typing velocity.",
                              output={"riskScore": 10, "riskLevel": "LOW", "decision": "APPROVE",
                                      "telemetryAnalysis": {"keystrokeAnomaly": False, "mousePatternAnomaly": False, "speedAnomaly": False},
                                      "aiModelUsed": "NovaPay Local Engine (Fallback)", "confidenceScore": 0.95}),
            tier4=AgentReport(status="SUCCESS", latency_ms=22, details="Standard compliance token stored.",
                              output={"maskedCardNumber": "xxxx-xxxx-xxxx-1111", "isPciCompliant": True}),
        ),
    ),
    TransactionRecord(
        id="tx_004",
        timestamp=_days_ago(10),
        checkout_data=CheckoutData(name="Carding Script V2", email="attack@blackhat.ru",
                                   address="99 Cyber Way", city="Moscow", zip="101000",
                                   amount=450.00, currency="USD"),
        masked_card="xxxx-xxxx-xxxx-2224",
        tokenized_card="a93bcde1021bc827d098e1cb1098ef01bc9cde0bde1b02de92ab1c29e289bc10",
        final_decision="DECLINED", total_latency_ms=110,
        tiers=TierReports(
            tier1=AgentReport(status="WARNING", latency_ms=12,
                              details="IP flagged inside blacklisted subnet.",
                              output={"sanitized": True, "ipWhitelistCheck": "TOR Node VPN Flagged",
                                      "rateLimitCheck": "Passed", "allowed": True}),
            tier2=AgentReport(status="SUCCESS", latency_ms=16,
                              details="Rerouted to Eastern Bloc corridor.",
                              output={"regionalBankRoute": "Citibank EMEA/APAC Gateway",
                                      "optimizedRoutingPath": ["Merchant API Gateway", "Citi Core"]}),
            tier3=AgentReport(status="FAILED", latency_ms=60,
                              details="Robotic signature: uniform keystroke durations (3ms), straight-line mouse sweep.",
                              output={"riskScore": 92, "riskLevel": "CRITICAL", "decision": "DECLINE",
                                      "telemetryAnalysis": {"keystrokeAnomaly": True, "mousePatternAnomaly": True, "speedAnomaly": True},
                                      "aiModelUsed": "Groq (Llama-3-8B)", "confidenceScore": 0.99}),
            tier4=AgentReport(status="SUCCESS", latency_ms=22,
                              details="Sanitized credentials correctly.",
                              output={"maskedCardNumber": "xxxx-xxxx-xxxx-2224", "isPciCompliant": True}),
            tier5=AgentReport(status="FAILED", latency_ms=1100,
                              details="Deep audit classified as automated carding script attempt.",
                              output={"auditScore": 95, "auditDecision": "CONFIRMED_FRAUD",
                                      "fraudVectorsFound": ["ROBOTIC_BIOMETRICS", "BLACKLISTED_SUBNET"],
                                      "geminiInsight": "Suspected credit card testing script. Multiple telemetry indicators flagged.",
                                      "crossReferenceCount": 0, "historicalPatternMatched": False}),
        ),
    ),
    TransactionRecord(
        id="tx_003",
        timestamp=_days_ago(12),
        checkout_data=CheckoutData(name="Clarissa Stark", email="cstark@corporate-ventures.com",
                                   address="500 Madison Ave Fl 14", city="New York", zip="10022",
                                   amount=2450.00, currency="USD"),
        masked_card="xxxx-xxxx-xxxx-9811",
        tokenized_card="5fdd38a7c29be608be6ef04ddfd57e101dfed289a2b161ac9effbe5903bda9a6",
        final_decision="APPROVED", total_latency_ms=140,
        tiers=TierReports(
            tier1=AgentReport(status="SUCCESS", latency_ms=15,
                              details="Sanitization clean. Elevated ticket. IP in corporate subnets.",
                              output={"sanitized": True, "ipWhitelistCheck": "Standard Residential",
                                      "rateLimitCheck": "Passed", "allowed": True}),
            tier2=AgentReport(status="SUCCESS", latency_ms=22,
                              details="Gateway updated to Wells Fargo Commercial Priority.",
                              output={"regionalBankRoute": "Wells Fargo West Coast",
                                      "optimizedRoutingPath": ["Merchant API Gateway", "Mastercard Banknet", "Wells Fargo"]}),
            tier3=AgentReport(status="SUCCESS", latency_ms=75,
                              details="Professional rapid typing (350 CPM). Confident mouse trajectory.",
                              output={"riskScore": 25, "riskLevel": "LOW", "decision": "APPROVE",
                                      "telemetryAnalysis": {"keystrokeAnomaly": False, "mousePatternAnomaly": False, "speedAnomaly": False},
                                      "aiModelUsed": "Groq (Llama-3-8B)", "confidenceScore": 0.89}),
            tier4=AgentReport(status="SUCCESS", latency_ms=28,
                              details="SHA token mapped. Secure TLS containment.",
                              output={"maskedCardNumber": "xxxx-xxxx-xxxx-9811", "isPciCompliant": True}),
            tier5=AgentReport(status="SUCCESS", latency_ms=1650,
                              details="Deep audit verified transaction profile.",
                              output={"auditScore": 15, "auditDecision": "CONFIRM_SAFE",
                                      "fraudVectorsFound": [],
                                      "geminiInsight": "High-value corporate acquisition. IP aligns with Corporate Ventures domain registrar records.",
                                      "crossReferenceCount": 1, "historicalPatternMatched": True}),
        ),
    ),
    TransactionRecord(
        id="tx_002",
        timestamp=_days_ago(15),
        checkout_data=CheckoutData(name="Devin Vance", email="devin.vance@example.com",
                                   address="742 Evergreen Terrace", city="Springfield", zip="97477",
                                   amount=145.00, currency="USD"),
        masked_card="xxxx-xxxx-xxxx-4242",
        tokenized_card="8b233a59df6e04313f8de42a2af211ae1a3d9029a1b9ac95ef2fe5443fa92e62",
        final_decision="APPROVED", total_latency_ms=120,
        tiers=TierReports(
            tier1=AgentReport(status="SUCCESS", latency_ms=10,
                              details="Structure sound. Request matched safe sector.",
                              output={"sanitized": True, "ipWhitelistCheck": "Standard Residential",
                                      "rateLimitCheck": "Passed", "allowed": True}),
            tier2=AgentReport(status="SUCCESS", latency_ms=18,
                              details="Routing optimized through Chase Pay Northeast Gateway.",
                              output={"regionalBankRoute": "Chase Pay Northeast",
                                      "optimizedRoutingPath": ["Merchant API Gateway", "Visa Net", "Chase Commerce"]}),
            tier3=AgentReport(status="SUCCESS", latency_ms=70,
                              details="Regular typing rhythm, normal jitter (19.4%). Low risk.",
                              output={"riskScore": 12, "riskLevel": "LOW", "decision": "APPROVE",
                                      "telemetryAnalysis": {"keystrokeAnomaly": False, "mousePatternAnomaly": False, "speedAnomaly": False},
                                      "aiModelUsed": "Groq (Llama-3-8B)", "confidenceScore": 0.95}),
            tier4=AgentReport(status="SUCCESS", latency_ms=22,
                              details="PCI-DSS compliance checklist processed. Token generated.",
                              output={"maskedCardNumber": "xxxx-xxxx-xxxx-4242", "isPciCompliant": True}),
            tier5=AgentReport(status="SUCCESS", latency_ms=1410,
                              details="Deep audit completed post-auth.",
                              output={"auditScore": 8, "auditDecision": "CONFIRM_SAFE",
                                      "fraudVectorsFound": [],
                                      "geminiInsight": "Device fingerprint identical to tx_001. Keystroke profiles match 94.6% correlation.",
                                      "crossReferenceCount": 4, "historicalPatternMatched": True}),
        ),
    ),
    TransactionRecord(
        id="tx_001",
        timestamp=_days_ago(30),
        checkout_data=CheckoutData(name="Devin Vance", email="devin.vance@example.com",
                                   address="742 Evergreen Terrace", city="Springfield", zip="97477",
                                   amount=89.99, currency="USD"),
        masked_card="xxxx-xxxx-xxxx-4242",
        tokenized_card="8b233a59df6e04313f8de42a2af211ae1a3d9029a1b9ac95ef2fe5443fa92e62",
        final_decision="APPROVED", total_latency_ms=115,
        tiers=TierReports(
            tier1=AgentReport(status="SUCCESS", latency_ms=12,
                              details="Payload validated. IP whitelist approved.",
                              output={"sanitized": True, "ipWhitelistCheck": "Standard Residential",
                                      "rateLimitCheck": "Passed", "allowed": True}),
            tier2=AgentReport(status="SUCCESS", latency_ms=15,
                              details="Optimal gateway: Chase Commerce Regional Route Northeast.",
                              output={"regionalBankRoute": "Chase Pay Northeast",
                                      "optimizedRoutingPath": ["Merchant API Gateway", "Visa Net", "Chase Commerce"]}),
            tier3=AgentReport(status="SUCCESS", latency_ms=65,
                              details="Biometrics validated: standard speed (210 CPM), normal jitter (18.5%). Low risk.",
                              output={"riskScore": 8, "riskLevel": "LOW", "decision": "APPROVE",
                                      "telemetryAnalysis": {"keystrokeAnomaly": False, "mousePatternAnomaly": False, "speedAnomaly": False},
                                      "aiModelUsed": "Groq (Llama-3-8B)", "confidenceScore": 0.98}),
            tier4=AgentReport(status="SUCCESS", latency_ms=23,
                              details="HMAC-SHA256 token generated. Raw CVV masked. Context isolated from logs.",
                              output={"maskedCardNumber": "xxxx-xxxx-xxxx-4242", "isPciCompliant": True, "encryptionAlgorithm": "HMAC-SHA256"}),
            tier5=AgentReport(status="SUCCESS", latency_ms=1250,
                              details="Deep audit completed. Consistent geographic sector.",
                              output={"auditScore": 5, "auditDecision": "CONFIRM_SAFE",
                                      "fraudVectorsFound": [],
                                      "geminiInsight": "Consistent profile from verified Springfield address. Device footprint matches past approved profile.",
                                      "crossReferenceCount": 3, "historicalPatternMatched": True}),
        ),
    ),
]


# ─── User Profile Store ────────────────────────────────────────────────────────
# Simulates a Redis-backed context store as described in the report (Tier 2).
# In production this would be a real database; for capstone scope it's in-memory.
# Card details are deliberately NOT stored here — PCI-DSS prohibits saving PANs.

_USER_PROFILES: dict[str, dict] = {
    "customer@novapay.com": {
        "name": "Alex Sterling",
        "address": "100 Pine Street Ste 1700",
        "city": "San Francisco",
        "zip": "94111",
    },
    "alex.sterling@enterprise.com": {
        "name": "Alex Sterling",
        "address": "100 Pine Street Ste 1700",
        "city": "San Francisco",
        "zip": "94111",
    },
    "mstone@stone-consulting.com": {
        "name": "Marcus Stone",
        "address": "12 Pine Rd",
        "city": "Seattle",
        "zip": "98101",
    },
    "clara.vance@example.com": {
        "name": "Clara Vance",
        "address": "742 Evergreen Terrace",
        "city": "Springfield",
        "zip": "97477",
    },
    "devin.vance@example.com": {
        "name": "Devin Vance",
        "address": "742 Evergreen Terrace",
        "city": "Springfield",
        "zip": "97477",
    },
    "erostova@techcorp.com": {
        "name": "Elena Rostova",
        "address": "88 Wall St",
        "city": "New York",
        "zip": "10005",
    },
    "cstark@corporate-ventures.com": {
        "name": "Clarissa Stark",
        "address": "500 Madison Ave Fl 14",
        "city": "New York",
        "zip": "10022",
    },
    "jdoe@gmail.com": {
        "name": "John Doe",
        "address": "123 Cherry Lane",
        "city": "Denver",
        "zip": "80202",
    },
}


class UserProfileStore:
    """Simulated context store for returning saved user profiles by email."""

    @classmethod
    def get_by_email(cls, email: str) -> dict | None:
        return _USER_PROFILES.get(email.lower().strip())


# ─── Store ─────────────────────────────────────────────────────────────────────

class DatabaseStore:
    """
    JSON-backed transaction store. Persists to transactions.json on every
    mutation so analyst overrides and new transactions survive server restarts.
    FastAPI runs in a single asyncio event loop — no locking needed.
    """

    _transactions: list[TransactionRecord] = []

    # ── Persistence helpers ────────────────────────────────────────────────────

    @classmethod
    def _save(cls) -> None:
        data = [tx.model_dump(by_alias=True) for tx in cls._transactions]
        _DB_FILE.write_text(json.dumps(data, indent=2, default=str))

    @classmethod
    def _load(cls) -> None:
        if _DB_FILE.exists():
            raw = json.loads(_DB_FILE.read_text())
            cls._transactions = [TransactionRecord.model_validate(r) for r in raw]
        else:
            cls._transactions = list(_SEED)
            cls._save()  # write seed to disk on first run

    # ── CRUD ──────────────────────────────────────────────────────────────────

    @classmethod
    def get_all(cls) -> list[TransactionRecord]:
        return cls._transactions

    @classmethod
    def get_by_id(cls, tx_id: str) -> TransactionRecord | None:
        return next((tx for tx in cls._transactions if tx.id == tx_id), None)

    @classmethod
    def create(cls, record: TransactionRecord) -> None:
        # Upsert: if a record with this ID already exists, replace it in-place
        # rather than appending a duplicate (prevents test re-run bloat).
        cls._transactions = [tx for tx in cls._transactions if tx.id != record.id]
        cls._transactions.insert(0, record)   # newest first
        cls._save()

    @classmethod
    def update_decision(cls, tx_id: str, decision: str, reviewed_by: str) -> bool:
        """Manual override by a fraud analyst — updates finalDecision and logs reviewer."""
        tx = cls.get_by_id(tx_id)
        if tx:
            tx.final_decision = decision          # type: ignore[assignment]
            tx.decision_source = "ANALYST"        # type: ignore[assignment]
            tx.override_timestamp = datetime.now(timezone.utc).isoformat()
            tx.override_by = reviewed_by
            tx.tiers.tier1.output = tx.tiers.tier1.output or {}
            tx.tiers.tier1.output["manualReview"] = {
                "overriddenBy": reviewed_by,
                "overrideDecision": decision,
            }
            cls._save()
            return True
        return False

    @classmethod
    def update_tier5(cls, tx_id: str, tier5_report: AgentReport) -> bool:
        tx = cls.get_by_id(tx_id)
        if tx:
            tx.tiers.tier5 = tier5_report
            # Escalate final decision if Gemini confirms fraud post-facto
            if tier5_report.output and tier5_report.output.get("auditDecision") == "CONFIRMED_FRAUD":
                tx.final_decision = "DECLINED"
            cls._save()
            return True
        return False


# Populate on import — loads from transactions.json or falls back to seed data.
DatabaseStore._load()

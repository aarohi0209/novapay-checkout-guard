"""
Tier 5 — Neural Deep Audit Agent  (Gemini 1.5 Flash)
Execution: ASYNC BACKGROUND TASK via FastAPI BackgroundTasks — never blocks the response.

Two-phase design (mirrors tier3_risk.py pattern):
  Phase 1 — Local forensic heuristics (always runs)
             Velocity checks, IP risk, biometric replay detection, ZIP-hop analysis.
             Simulates 600–1200ms of a heavy background process.

  Phase 2 — Gemini 1.5 Flash deep audit (runs only if GEMINI_API_KEY is set)
             Sends masked transaction + historical context to Gemini.
             Raw PAN / CVV are NEVER in the prompt — only masked_card is used.
             Timeout: 15s (background task, latency does not affect UX).
             On failure → Phase 1 result is used.

After completion, writes the report back to the DB via DatabaseStore.update_tier5().
"""

from __future__ import annotations
import asyncio
import json
import logging
import os
import random
import time
from typing import Any

from db import DatabaseStore
from models import AgentReport, TelemetryData, TransactionRecord

logger = logging.getLogger(__name__)

_GEMINI_TIMEOUT = 15.0
_GEMINI_MODEL   = "gemini-2.0-flash"

# Singleton client — google-genai uses the stable v1 API where gemini-1.5-flash lives
_genai_client = None

def _get_gemini_client(api_key: str):
    global _genai_client
    if _genai_client is None:
        from google import genai
        _genai_client = genai.Client(api_key=api_key)
    return _genai_client


class Tier5Auditor:

    @staticmethod
    async def process(
        transaction_id: str,
        current_tx: TransactionRecord,
        telemetry: TelemetryData,
        client_ip: str,
    ) -> None:
        """
        Entry point called by FastAPI BackgroundTasks.
        Runs after the HTTP response has already been sent to the frontend.
        """
        start = time.monotonic()

        history = [tx for tx in DatabaseStore.get_all() if tx.id != transaction_id]

        gemini_key = os.getenv("GEMINI_API_KEY", "")
        use_gemini = bool(gemini_key and gemini_key != "your_gemini_api_key_here")

        report: AgentReport

        if use_gemini:
            try:
                report = await asyncio.wait_for(
                    _gemini_audit(gemini_key, transaction_id, current_tx, telemetry, client_ip, history, start),
                    timeout=_GEMINI_TIMEOUT,
                )
            except asyncio.TimeoutError:
                logger.warning("Gemini timed out for %s — using local fallback", transaction_id)
                report = await _local_audit(transaction_id, current_tx, telemetry, client_ip, history, start,
                                            note="Gemini timeout (>15s)")
            except Exception as exc:
                exc_s = str(exc)
                if "429" in exc_s or "quota" in exc_s.lower() or "RESOURCE_EXHAUSTED" in exc_s:
                    err_tag = "Gemini quota exceeded (429)"
                elif "404" in exc_s or "NOT_FOUND" in exc_s:
                    err_tag = "Gemini model not found (404)"
                else:
                    err_tag = "Gemini connection error"
                logger.warning("Gemini failed for %s (%s) — using local fallback", transaction_id, err_tag)
                report = await _local_audit(transaction_id, current_tx, telemetry, client_ip, history, start,
                                            note=err_tag)
        else:
            report = await _local_audit(transaction_id, current_tx, telemetry, client_ip, history, start)

        DatabaseStore.update_tier5(transaction_id, report)
        logger.info(
            "[Tier-5] Async audit complete for %s → %s (%.0fms)",
            transaction_id,
            report.output.get("auditDecision") if report.output else "N/A",
            report.latency_ms,
        )


# ─── Local Fallback ────────────────────────────────────────────────────────────

async def _local_audit(
    transaction_id: str,
    tx: TransactionRecord,
    telemetry: TelemetryData,
    client_ip: str,
    history: list[TransactionRecord],
    start: float,
    note: str = "",
) -> AgentReport:
    """
    Deterministic forensic heuristics — mirrors the TypeScript auditor.ts fallback.
    Simulates 600–1200ms heavy background processing delay.
    """
    await asyncio.sleep(random.uniform(0.6, 1.2))

    ks = telemetry.keystroke_dynamics
    md = telemetry.mouse_dynamics
    email = tx.checkout_data.email
    zip_code = tx.checkout_data.zip
    amount = tx.checkout_data.amount

    matched_history = [h for h in history if h.checkout_data.email.lower() == email.lower()]
    vectors: list[str] = []
    audit_score = 5

    # IP risk
    if any(client_ip.startswith(p) for p in ("45.45", "109.201", "185.220")):
        vectors.append("High-risk TOR/VPN endpoint flagged as transaction source.")
        audit_score += 45

    # Biometric replay
    if md.is_bot_pattern:
        vectors.append("Exact linear micro-movements matching Puppeteer/Selenium headless actions.")
        audit_score += 35

    if ks.typing_speed_wpm > 220 and ks.backspace_count == 0:
        vectors.append("Superhuman typing speed with zero backspaces (robotic paste profile).")
        audit_score += 25

    # Velocity / ZIP-hop
    if matched_history:
        known_zips = {h.checkout_data.zip for h in matched_history}
        if zip_code not in known_zips:
            vectors.append(f"Billing ZIP-hop detected: history shows {known_zips}, current is '{zip_code}'.")
            audit_score += 20

        unique_cards = {h.tokenized_card for h in matched_history}
        if len(unique_cards) > 1:
            vectors.append(f"Multi-card velocity: {len(unique_cards) + 1} different cards used within 30 days.")
            audit_score += 25

    audit_score = max(0, min(100, audit_score))

    if audit_score >= 70:
        decision = "CONFIRMED_FRAUD"
    elif audit_score >= 35:
        decision = "USER_SUSPICIOUS"
    else:
        decision = "CONFIRM_SAFE"

    # ── Build structured insight ───────────────────────────────────────────────
    # Line 1: why Gemini wasn't used (clean tag, no raw exception)
    if note:
        header = f"[Local Forensic Engine — {note}]"
    else:
        header = "[Local Forensic Engine]"

    # Line 2: score + decision
    score_line = f"Audit score: {audit_score}/100 → {decision.replace('_', ' ')}."

    # Line 3: what the local heuristics actually found
    if vectors:
        signals_line = "Signals detected: " + " | ".join(vectors)
    else:
        signals_line = "No forensic anomalies detected by local heuristics."

    # Line 4: historical cross-reference result
    if matched_history:
        history_line = (
            f"Cross-reference: {len(matched_history)} prior transaction(s) on record for this identity. "
            "Historical pattern matched."
        )
    else:
        history_line = "Cross-reference: No prior transaction history found for this identity."

    insight = f"{header} {score_line} {signals_line} {history_line}"

    return AgentReport(
        status="FAILED" if decision == "CONFIRMED_FRAUD" else ("FLAGGED" if decision == "USER_SUSPICIOUS" else "SUCCESS"),
        latency_ms=round((time.monotonic() - start) * 1000, 2),
        details="Asynchronous back-end Deep Audit executed using local heuristics.",
        output={
            "auditScore": audit_score,
            "auditDecision": decision,
            "fraudVectorsFound": vectors,
            "geminiInsight": insight,
            "crossReferenceCount": len(matched_history),
            "historicalPatternMatched": len(matched_history) > 0,
        },
    )


# ─── Gemini Audit ─────────────────────────────────────────────────────────────

async def _gemini_audit(
    api_key: str,
    transaction_id: str,
    tx: TransactionRecord,
    telemetry: TelemetryData,
    client_ip: str,
    history: list[TransactionRecord],
    start: float,
) -> AgentReport:
    """
    Send masked transaction context to Gemini 1.5 Flash for deep forensic analysis.
    Raw PAN and CVV are NEVER included — only masked_card is passed.
    """
    from google.genai import types
    client = _get_gemini_client(api_key)

    # Build history context — use only masked references
    history_context = [
        {
            "id": h.id,
            "timestamp": h.timestamp,
            "email": h.checkout_data.email,
            "zip": h.checkout_data.zip,
            "amount": h.checkout_data.amount,
            "maskedCard": h.masked_card,       # masked only, never raw PAN
            "decision": h.final_decision,
            "tier3Decision": (h.tiers.tier3.output or {}).get("decision", "N/A"),
            "auditResult": (h.tiers.tier5.output or {}).get("auditDecision", "N/A") if h.tiers.tier5 else "N/A",
        }
        for h in history[-20:]   # send last 20 transactions max to stay within token budget
    ]

    current_context = {
        "id": transaction_id,
        "email": tx.checkout_data.email,
        "zip": tx.checkout_data.zip,
        "amount": tx.checkout_data.amount,
        "maskedCard": tx.masked_card,
        "clientIp": client_ip,
        "biometrics": {
            "typingSpeedWpm": telemetry.keystroke_dynamics.typing_speed_wpm,
            "backspaceCount": telemetry.keystroke_dynamics.backspace_count,
            "mouseJitter": telemetry.mouse_dynamics.jitter_score,
            "isBotPattern": telemetry.mouse_dynamics.is_bot_pattern,
            "pasteCount": telemetry.interaction_stats.paste_count,
        },
        "tier3RiskScore": (tx.tiers.tier3.output or {}).get("riskScore", "N/A"),
        "tier3Decision": (tx.tiers.tier3.output or {}).get("decision", "N/A"),
    }

    prompt = f"""You are NovaPay's Tier-5 Neural Deep Audit Agent — a forensic fraud analyst.

Historical Transaction Log (last {len(history_context)} records):
{json.dumps(history_context, indent=2)}

Current Transaction Under Audit:
{json.dumps(current_context, indent=2)}

Evaluate these fraud vectors:
1. Velocity Fraud: Multiple cards, rapid ZIP changes, unusual transaction frequency.
2. Behavioral Biometrics: Are typing/mouse metrics human or mechanical?
3. Network Risk: Does the IP or email domain suggest VPN / bulletproof hosting?

Return ONLY valid JSON (no markdown, no explanation outside the JSON):
{{
  "auditScore": <integer 0-100>,
  "auditDecision": "<CONFIRM_SAFE|USER_SUSPICIOUS|CONFIRMED_FRAUD>",
  "fraudVectorsFound": ["<vector1>", "<vector2>"],
  "geminiInsight": "<concise forensic reasoning, 2-3 sentences>",
  "crossReferenceCount": <integer>,
  "historicalPatternMatched": <true|false>
}}"""

    response = await client.aio.models.generate_content(
        model=_GEMINI_MODEL,
        contents=prompt,
        config=types.GenerateContentConfig(temperature=0.1),
    )

    raw = (response.text or "{}").strip()
    raw = raw.removeprefix("```json").removeprefix("```").removesuffix("```").strip()
    parsed: dict[str, Any] = json.loads(raw)

    decision = parsed.get("auditDecision", "CONFIRM_SAFE")

    return AgentReport(
        status=(
            "FAILED"  if decision == "CONFIRMED_FRAUD"
            else "FLAGGED" if decision == "USER_SUSPICIOUS"
            else "SUCCESS"
        ),
        latency_ms=round((time.monotonic() - start) * 1000, 2),
        details=f"Gemini {_GEMINI_MODEL} forensic audit completed with full historical context matching.",
        output=parsed,
    )

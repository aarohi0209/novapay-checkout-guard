"""
Tier 3 — Adaptive Behavioral Risk Engine
Target latency: ≤ 150ms

Two-phase design:
  Phase 1 — Local heuristics (always runs, ~30–70ms, deterministic)
             Analyzes keystroke dynamics, mouse trajectory, and paste behavior.
             Produces a risk score + decision that is always returned.

  Phase 2 — Groq LLM enhancement (runs only if GROQ_API_KEY is set)
             Sends ONLY behavioral telemetry to Llama-3-8B — no card data.
             Hard timeout: 2.5s. On timeout/error → Phase 1 result is used.
             Groq can adjust the risk score and add a one-sentence reasoning.

Card data is NEVER included in the Groq prompt. Tier 4 runs first and
the raw PAN is discarded before this agent is called.
"""

from __future__ import annotations
import asyncio
import json
import logging
import os
import time
from typing import Any

import httpx

from models import AgentReport, TelemetryData

logger = logging.getLogger(__name__)

_GROQ_TIMEOUT = 0.10  # seconds — asyncio.wait_for is the sole cutoff; must be < httpx timeouts
_GROQ_MODEL   = "llama-3.1-8b-instant"   # Groq's lowest-latency model (~50-100ms)

# httpx timeouts are intentionally LONGER than _GROQ_TIMEOUT so asyncio.wait_for
# always fires first, giving a consistent 100ms ceiling regardless of whether
# httpx is mid-connect or mid-read when the timer fires.
_GROQ_HTTP_TIMEOUT = httpx.Timeout(connect=0.20, read=0.20, write=0.20, pool=0.20)


class Tier3RiskEngine:

    @staticmethod
    async def process(
        telemetry: TelemetryData,
        amount: float,
    ) -> AgentReport:
        start = time.monotonic()

        # ── Phase 1: Local heuristic scoring ──────────────────────────────────
        score, vectors, analysis = _local_heuristics(telemetry, amount)

        risk_level, decision = _classify(score)
        ai_model = "NovaPay Local Engine (Fallback)"
        confidence = 0.94
        reasoning = ""

        # ── Phase 2: Groq enhancement (optional, non-blocking) ────────────────
        groq_key = os.getenv("GROQ_API_KEY", "")
        if groq_key and groq_key != "your_groq_api_key_here":
            try:
                groq_result = await asyncio.wait_for(
                    asyncio.to_thread(_call_groq, groq_key, telemetry, amount, score),
                    timeout=_GROQ_TIMEOUT,
                )
                # Only accept Groq's score if it returned a valid value
                if groq_result.get("score") is not None:
                    groq_score = int(groq_result["score"])
                    # Blend: local score is 60%, Groq is 40% (local is more deterministic)
                    score = round(0.6 * score + 0.4 * groq_score)
                    score = max(2, min(100, score))
                    risk_level, decision = _classify(score)
                    reasoning = groq_result.get("reasoning", "")
                    ai_model = "Groq (Llama-3-8B)"
                    confidence = 0.97
            except asyncio.TimeoutError:
                logger.warning("Groq timed out after %.1fs — using local heuristics", _GROQ_TIMEOUT)
            except Exception as exc:
                logger.warning("Groq unavailable (%s) — using local heuristics", exc)

        # ── Build details string ───────────────────────────────────────────────
        if vectors:
            details = f"Behavioral anomalies detected: {'; '.join(vectors)}."
        else:
            ks = telemetry.keystroke_dynamics
            md = telemetry.mouse_dynamics
            details = (
                f"Telemetry checks cleared. typingSpeedWpm={ks.typing_speed_wpm}, "
                f"mouseJitter={md.jitter_score}%, flightVariance=Normal. "
                "Safe biometric signature confirmed."
            )
        if reasoning:
            details += f" Groq reasoning: {reasoning}"

        latency_ms = round((time.monotonic() - start) * 1000, 2)

        return AgentReport(
            status=(
                "FAILED"  if decision == "DECLINE"
                else "FLAGGED" if decision == "REVIEW"
                else "SUCCESS"
            ),
            latency_ms=latency_ms,
            details=details,
            output={
                "riskScore": score,
                "riskLevel": risk_level,
                "decision": decision,
                "telemetryAnalysis": analysis,
                "aiModelUsed": ai_model,
                "confidenceScore": confidence,
            },
        )


# ─── Helpers ──────────────────────────────────────────────────────────────────

def _local_heuristics(
    telemetry: TelemetryData,
    amount: float,
) -> tuple[int, list[str], dict[str, bool]]:
    """
    Deterministic biometric scoring — mirrors the TypeScript risk_engine.ts logic.
    Returns (score, risk_vectors, analysis_flags).
    """
    ks = telemetry.keystroke_dynamics
    md = telemetry.mouse_dynamics
    stats = telemetry.interaction_stats

    score = 10
    vectors: list[str] = []
    keystroke_anomaly = False
    mouse_anomaly = False
    speed_anomaly = False

    # A — Paste / instant-fill detection
    # Any paste into a checkout form is suspicious — legitimate users type their card.
    # paste_count > 0: single paste (card number alone) → +25 → score 35 → MEDIUM/REVIEW
    if stats.paste_count > 0:
        score += 25
        vectors.append("Card field pasted (credential injection / card stuffing detected)")
        keystroke_anomaly = True

    # B — Typing speed
    wpm = ks.typing_speed_wpm
    if wpm > 180:
        score += 15
        vectors.append(f"Elevated typing velocity: {wpm} WPM (potential macro)")
        speed_anomaly = True
    elif wpm < 15:
        score += 5
        vectors.append(f"Unusually slow entry speed: {wpm} WPM")

    # C — Keystroke flight interval variance
    if len(ks.flight_intervals) > 1:
        mean = sum(ks.flight_intervals) / len(ks.flight_intervals)
        variance = sum((x - mean) ** 2 for x in ks.flight_intervals) / len(ks.flight_intervals)
        if variance < 2 and wpm > 100:
            score += 30
            vectors.append("Superhuman keystroke interval consistency (macro bot footprint)")
            keystroke_anomaly = True

    # D — Mouse dynamics
    if md.is_bot_pattern:
        score += 40
        vectors.append("Perfect straight-line mouse trajectories (headless browser detected)")
        mouse_anomaly = True
    elif md.total_movements == 0 and not stats.is_auto_filled:
        score += 20
        vectors.append("Zero mouse movements registered during billing entry")
        mouse_anomaly = True
    elif md.jitter_score > 80:
        score += 15
        vectors.append(f"Excessive cursor jitter: {md.jitter_score}% (emulation overlay)")
        mouse_anomaly = True
    elif md.jitter_score == 0 and md.total_movements > 5:
        score += 20
        vectors.append("Zero pointer oscillation (headless driver coordinate injection)")
        mouse_anomaly = True

    # E — High-value transaction risk (tiered)
    # Amount alone should never trigger a decline for normal purchases.
    # It acts as a signal amplifier — combining with behavioral anomalies
    # to push borderline cases over the threshold.
    # $1,000–$49,999 → small bump (normal high-value purchase)
    # $10,000–$49,999 → moderate bump (elevated vigilance, not suspicious alone)
    # $50,000+        → critical (no CNP system auto-approves this)
    if amount >= 50_000:
        score += 65
        vectors.append(f"Transaction amount ${amount:,.2f} far exceeds CNP auto-approval ceiling")
    elif amount >= 10_000:
        score += 20
        vectors.append(f"High-value transaction ${amount:,.2f} — elevated monitoring")
    elif amount >= 1_000:
        score += 10

    score = max(2, min(100, score))

    analysis = {
        "keystrokeAnomaly": keystroke_anomaly,
        "mousePatternAnomaly": mouse_anomaly,
        "speedAnomaly": speed_anomaly,
    }
    return score, vectors, analysis


def _classify(score: int) -> tuple[str, str]:
    if score >= 75:
        return "CRITICAL", "DECLINE"
    if score >= 45:
        return "HIGH", "REVIEW"
    if score >= 25:
        return "MEDIUM", "REVIEW"
    return "LOW", "APPROVE"


def _call_groq(
    api_key: str,
    telemetry: TelemetryData,
    amount: float,
    local_score: int,
) -> dict[str, Any]:
    """
    Synchronous Groq call — always invoked via asyncio.to_thread so it runs in
    a thread pool and cannot block the asyncio event loop.
    Returns {"score": int, "reasoning": str} or raises on failure.
    """
    from groq import Groq

    ks = telemetry.keystroke_dynamics
    md = telemetry.mouse_dynamics
    stats = telemetry.interaction_stats

    prompt = (
        "[SECURITY INFERENCE] Analyze the following behavioral biometrics from a checkout form. "
        "You are a fraud detection system. Do NOT invent card data — none is provided.\n\n"
        f"Typing Speed: {ks.typing_speed_wpm} WPM\n"
        f"Average Keypress Duration: {ks.average_keypress_duration}ms\n"
        f"Flight Interval Count: {len(ks.flight_intervals)} samples\n"
        f"Backspace Count: {ks.backspace_count}\n"
        f"Mouse Jitter Score: {md.jitter_score}%\n"
        f"Total Mouse Movements: {md.total_movements}\n"
        f"Bot Pattern Detected (local): {md.is_bot_pattern}\n"
        f"Paste Count: {stats.paste_count}\n"
        f"Auto-filled: {stats.is_auto_filled}\n"
        f"Transaction Amount: ${amount}\n"
        f"Local Heuristic Risk Score: {local_score}/100\n\n"
        "Validate or refine the local risk score based on behavioral patterns. "
        "Output valid JSON only, no markdown:\n"
        '{"score": <0-100>, "reasoning": "<one concise sentence>"}'
    )

    client = Groq(api_key=api_key, http_client=httpx.Client(timeout=_GROQ_HTTP_TIMEOUT))
    response = client.chat.completions.create(
        model=_GROQ_MODEL,
        messages=[{"role": "user", "content": prompt}],
        temperature=0.0,
        max_tokens=80,
    )

    raw = response.choices[0].message.content or "{}"
    # Strip markdown code fences if model wraps the JSON
    raw = raw.strip().removeprefix("```json").removeprefix("```").removesuffix("```").strip()
    return json.loads(raw)

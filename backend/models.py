"""
Pydantic models for NovaPay Multi-Agent System.
Mirrors TypeScript interfaces in /src/types.ts.

All models use snake_case Python fields and serialize to camelCase JSON
(via alias_generator=to_camel) so the React frontend receives the exact
same key names it already expects.
"""

from __future__ import annotations
from typing import Any, Literal, Optional
from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel


# Base -------------------------------------------------------------------------

class NovapayModel(BaseModel):
    """Base model: snake_case Python, camelCase JSON."""
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
    )


# Inbound Request --------------------------------------------------------------

class CardDetails(NovapayModel):
    number: str
    expiry: str
    cvv: str


class CheckoutPayload(NovapayModel):
    name: str
    email: str
    card: CardDetails
    address: str
    city: str
    zip: str
    amount: float
    currency: str = "USD"
    bank_routing_preferred: Optional[str] = None


class KeystrokeDynamics(NovapayModel):
    average_keypress_duration: float
    flight_intervals: list[float]
    typing_speed_wpm: float
    backspace_count: int


class MouseDynamics(NovapayModel):
    jitter_score: float
    total_movements: int
    idle_time_ms: float
    is_bot_pattern: bool


class DeviceTelemetry(NovapayModel):
    user_agent: str
    screen_width: int
    screen_height: int
    timezone: str
    os: str
    ip_address: Optional[str] = None


class InteractionStats(NovapayModel):
    time_spent_ms: float
    paste_count: int
    is_auto_filled: bool


class TelemetryData(NovapayModel):
    keystroke_dynamics: KeystrokeDynamics
    mouse_dynamics: MouseDynamics
    device_telemetry: DeviceTelemetry
    interaction_stats: InteractionStats


class CheckoutRequest(NovapayModel):
    payload: CheckoutPayload
    telemetry: TelemetryData


# Agent Reports ----------------------------------------------------------------
# output is kept as a plain dict so each tier can choose its own keys freely.
# Keys inside output dicts are written in camelCase to match the TS frontend.

AgentStatus = Literal["SUCCESS", "FAILED", "WARNING", "FLAGGED"]


class AgentReport(NovapayModel):
    status: AgentStatus
    latency_ms: float
    details: str
    output: Optional[dict[str, Any]] = None


# Transaction Record -----------------------------------------------------------

class CheckoutData(NovapayModel):
    name: str
    email: str
    address: str
    city: str
    zip: str
    amount: float
    currency: str


class TierReports(NovapayModel):
    tier1: AgentReport
    tier2: AgentReport
    tier3: AgentReport
    tier4: AgentReport
    tier5: Optional[AgentReport] = None


class TransactionRecord(NovapayModel):
    id: str
    timestamp: str
    checkout_data: CheckoutData
    masked_card: str
    tokenized_card: str
    final_decision: Literal["APPROVED", "REVIEW_QUEUE", "DECLINED"]
    total_latency_ms: float
    tiers: TierReports
    decision_source: Literal["AUTO", "ANALYST"] = "AUTO"
    override_timestamp: Optional[str] = None
    override_by: Optional[str] = None

/**
 * Types & Interfaces for NovaPay Multi-Agent Checkout System
 */

export interface CardDetails {
  number: string;
  expiry: string;
  cvv: string;
}

export interface CheckoutPayload {
  name: string;
  email: string;
  card: CardDetails;
  address: string;
  city: string;
  zip: string;
  amount: number;
  currency: string;
  bankRoutingPreferred?: string;
}

export interface TelemetryData {
  keystrokeDynamics: {
    averageKeypressDuration: number; // millisecond duration of holding down keys
    flightIntervals: number[];       // delay between keystrokes
    typingSpeedWpm: number;
    backspaceCount: number;
  };
  mouseDynamics: {
    jitterScore: number;     // calculated jitter (0 - 100)
    totalMovements: number;  // count of mouse events
    idleTimeMs: number;
    isBotPattern: boolean;   // calculated pattern matching
  };
  deviceTelemetry: {
    userAgent: string;
    screenWidth: number;
    screenHeight: number;
    timezone: string;
    os: string;
    ipAddress?: string;
  };
  interactionStats: {
    timeSpentMs: number;
    pasteCount: number;
    isAutoFilled: boolean;
  };
}

export interface AgentReport {
  status: "SUCCESS" | "FAILED" | "WARNING" | "FLAGGED";
  latencyMs: number;
  details: string;
  output?: Record<string, any>;
}

export interface Tier1Report extends AgentReport {
  output?: {
    sanitized: boolean;
    ipWhitelistCheck: string;
    rateLimitCheck: string;
    allowed: boolean;
  };
}

export interface Tier2Report extends AgentReport {
  output?: {
    regionalBankRoute: string;
    originalBankRoute?: string;
    optimizedRoutingPath: string[];
    suggestedZipFallback?: string;
  };
}

export interface Tier3Report extends AgentReport {
  output?: {
    riskScore: number; // 0 to 100
    riskLevel: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
    decision: "APPROVE" | "REVIEW" | "DECLINE";
    telemetryAnalysis: {
      keystrokeAnomaly: boolean;
      mousePatternAnomaly: boolean;
      speedAnomaly: boolean;
    };
    aiModelUsed: string; // "Groq (Llama-3-8B)" or "NovaPay Sprinter Local Engine (Fallback)"
    confidenceScore: number; // 0.0 - 1.0
  };
}

export interface Tier4Report extends AgentReport {
  output?: {
    tokenizedCard: string; // SHA-256 string
    maskedCardNumber: string; // "xxxx-xxxx-xxxx-1234"
    maskedCVV: string; // "***"
    isPciCompliant: boolean;
    encryptionAlgorithm: "AES-256-GCM";
    contextSanitizationTimeMs: number;
  };
}

export interface Tier5Report extends AgentReport {
  output?: {
    auditScore: number;
    auditDecision: "CONFIRM_SAFE" | "USER_SUSPICIOUS" | "CONFIRMED_FRAUD";
    fraudVectorsFound: string[];
    geminiInsight: string; // The rich post-checkout analysis
    crossReferenceCount: number;
    historicalPatternMatched: boolean;
  };
}

export interface TransactionRecord {
  id: string;
  timestamp: string;
  checkoutData: {
    name: string;
    email: string;
    address: string;
    city: string;
    zip: string;
    amount: number;
    currency: string;
  };
  maskedCard: string;
  tokenizedCard: string;
  finalDecision: "APPROVED" | "REVIEW_QUEUE" | "DECLINED";
  totalLatencyMs: number;
  tiers: {
    tier1: Tier1Report;
    tier2: Tier2Report;
    tier3: Tier3Report;
    tier4: Tier4Report;
    tier5?: Tier5Report; // Triggers asynchronously post-transaction
  };
  decisionSource: "AUTO" | "ANALYST";
  overrideTimestamp?: string;
  overrideBy?: string;
}

export interface SystemStatus {
  tier3Model: "Groq Llama-3-8B" | "Local-Fallback";
  groqConnected: boolean;
  geminiConnected: boolean;
  tier5Model: "Gemini-3.5-Flash" | "Local-Audit-Engine";
  apiLatencyMs: number;
}

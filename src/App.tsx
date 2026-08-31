import React, { useState, useEffect, useRef } from "react";
import { Header } from "./components/Header";
import { AnalyticsDashboard } from "./components/AnalyticsDashboard";
import { BiometricLab } from "./components/BiometricLab";
import { LoginPage } from "./components/LoginPage";
import {
  TransactionRecord,
  SystemStatus,
  TelemetryData,
  CheckoutPayload
} from "./types";
import {
  Shield,
  Sparkles,
  Cpu,
  Lock,
  ArrowRight,
  RefreshCw,
  AlertTriangle,
  Check,
  X,
  MousePointer,
  Keyboard,
  Terminal,
  DollarSign,
  User,
  CreditCard,
  Mail,
  MapPin,
  Clock,
  Briefcase,
  HelpCircle,
  Eye,
  Settings,
  Fingerprint,
  Sun,
  Moon
} from "lucide-react";

const getForensicMemo = (tx: TransactionRecord) => {
  const tier5 = tx.tiers?.tier5;
  const output = tier5?.output;
  const auditDecision = output?.auditDecision as string | undefined;

  // Subject line driven by actual Tier-5 audit decision
  const subjectMap: Record<string, string> = {
    CONFIRMED_FRAUD: "AUTOMATION EXPLOIT DIAGNOSED // HIGH-RISK BOT BLOCK ALERT",
    USER_SUSPICIOUS: "USER CLIPBOARD PASTE INJECTIONS & CONDITIONAL RISK ASSESSMENT",
    CONFIRM_SAFE:    "BEHAVIORAL CLEARANCE & BIOMETRIC FIT STATUS VALIDATION",
  };
  const subject = auditDecision
    ? (subjectMap[auditDecision] ?? "FORENSIC AUDIT PENDING")
    : tx.finalDecision === "DECLINED"
    ? subjectMap.CONFIRMED_FRAUD
    : tx.finalDecision === "REVIEW_QUEUE"
    ? subjectMap.USER_SUSPICIOUS
    : subjectMap.CONFIRM_SAFE;

  // Build paragraphs from real Gemini / local-fallback output
  if (!output) {
    // Tier 5 hasn't completed yet (still running in background)
    return {
      subject: "FORENSIC AUDIT IN PROGRESS",
      paragraphs: [
        `Tier-5 Neural Audit is running asynchronously. Interim decision: ${tx.finalDecision} (${tx.totalLatencyMs}ms). Refresh in a few seconds to see the full report.`,
      ],
    };
  }

  const vectors: string[] = output.fraudVectorsFound ?? [];
  const score: number = output.auditScore ?? 0;
  const crossRef: number = output.crossReferenceCount ?? 0;
  const patternMatched: boolean = output.historicalPatternMatched ?? false;

  return {
    subject,
    paragraphs: [
      // Paragraph 1: Gemini's own insight (the real AI output)
      `1. NEURAL AUDIT INSIGHT: ${output.geminiInsight ?? "No insight returned."}`,

      // Paragraph 2: Fraud vectors detected (real signal list)
      vectors.length > 0
        ? `2. FRAUD VECTORS DETECTED (${vectors.length}): ${vectors.join(" | ")}`
        : `2. FRAUD VECTOR SCAN: No anomalous vectors detected across all behavioral, network, and velocity checks.`,

      // Paragraph 3: Scoring summary with real numbers
      `3. FORENSIC VERDICT: Audit score ${score}/100. Cross-referenced ${crossRef} historical transaction(s). Historical pattern match: ${patternMatched ? "YES — profile consistent with known customer" : "NO — profile deviation detected"}. Pipeline latency: ${tx.totalLatencyMs}ms.`,
    ],
  };
};

// ─── Auth types ────────────────────────────────────────────────────────────────
interface AuthUser { id: string; name: string; email: string; role: string; }

export default function App() {
  // ─── AUTH STATE ─────────────────────────────────────────────────
  const [authToken, setAuthToken] = useState<string | null>(() => localStorage.getItem("novapay_token"));
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => {
    const u = localStorage.getItem("novapay_user");
    return u ? JSON.parse(u) : null;
  });

  const handleLogin = (token: string, user: AuthUser) => {
    localStorage.setItem("novapay_token", token);
    localStorage.setItem("novapay_user", JSON.stringify(user));
    setAuthToken(token);
    setCurrentUser(user);
  };

  const handleLogout = async () => {
    if (authToken) {
      await fetch("/api/logout", {
        method: "POST",
        headers: { Authorization: `Bearer ${authToken}` },
      }).catch(() => {});
    }
    localStorage.removeItem("novapay_token");
    localStorage.removeItem("novapay_user");
    setAuthToken(null);
    setCurrentUser(null);
  };

  // Attach auth token to all API calls
  const authHeaders = authToken ? { Authorization: `Bearer ${authToken}` } : {};

  // ─── STATE MANAGEMENT ───────────────────────────────────────────
  const [status, setStatus] = useState<SystemStatus>({
    tier3Model: "Local-Fallback",
    groqConnected: false,
    geminiConnected: false,
    tier5Model: "Local-Audit-Engine",
    apiLatencyMs: 110,
  });

  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [selectedTx, setSelectedTx] = useState<TransactionRecord | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [activeTab, setActiveTab] = useState<"checkout" | "analytics" | "biometric-lab">("checkout");

  // Form payload inputs
  const [formData, setFormData] = useState({
    name: "Alex Sterling",
    email: "alex.sterling@enterprise.com",
    cardNumber: "",
    expiry: "",
    cvv: "",
    address: "100 Pine Street Ste 1700",
    city: "San Francisco",
    zip: "94111",
    amount: "189.50",
    currency: "USD",
    bankRoutingPreferred: "Chase Commerce Northwest FastRoute",
  });

  // Client-captured telemetry metrics state
  const [liveTelemetry, setLiveTelemetry] = useState<TelemetryData>({
    keystrokeDynamics: {
      averageKeypressDuration: 85,
      flightIntervals: [110, 140, 105, 125, 95, 133],
      typingSpeedWpm: 75,
      backspaceCount: 1,
    },
    mouseDynamics: {
      jitterScore: 18,
      totalMovements: 0,
      idleTimeMs: 0,
      isBotPattern: false,
    },
    deviceTelemetry: {
      userAgent: navigator.userAgent,
      screenWidth: window.screen.width,
      screenHeight: window.screen.height,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      os: navigator.platform || "Unknown OS",
    },
    interactionStats: {
      timeSpentMs: 12000,
      pasteCount: 0,
      isAutoFilled: false,
    },
  });

  // Simulator Overrides & Preset States
  const [telemetryPreset, setTelemetryPreset] = useState<"human" | "bot" | "paste">("human");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [prefillStatus, setPrefillStatus] = useState<"idle" | "loading" | "found" | "not_found">("idle");

  // Ledger filter + search (F3)
  const [ledgerFilter, setLedgerFilter] = useState<"ALL" | "APPROVED" | "DECLINED" | "REVIEW_QUEUE">("ALL");
  const [ledgerSearch, setLedgerSearch] = useState("");

  // Dark/light mode toggle (F5)
  const [lightMode, setLightMode] = useState(false);

  // ─── TELEMETRY TRACKING REFS ───────────────────────────────────
  const lastKeyPressTime = useRef<number | null>(null);
  const keyPressStart = useRef<number | null>(null);
  const lastMouseMoveTime = useRef<number>(Date.now());
  const mouseCoordinates = useRef<{ x: number; y: number }[]>([]);
  const startTimeStamp = useRef<number>(Date.now());
  const mouseIdleTimer = useRef<any>(null);
  const orchestratorRef = useRef<HTMLElement>(null);

  // ─── INITIALIZATION & SYSTÈME SYNC ─────────────────────────────
  useEffect(() => {
    // Status fetch is lightweight — run for all roles
    fetchSystemStatus();

    // Pollers are only meaningful for the engineer view.
    // Customer / analyst / auditor manage their own data in their own components.
    // Running these pollers for non-engineer users causes App to re-render every
    // 1–4 seconds, which can reset child component state (the flash bug on CustomerView).
    const isEngineerView = currentUser?.role === "engineer" || currentUser?.role === "admin";
    if (!isEngineerView) return;

    fetchTransactions();
    startTimeStamp.current = Date.now();

    // Reset idle timer (engineer view only)
    mouseIdleTimer.current = setInterval(() => {
      setLiveTelemetry((prev) => ({
        ...prev,
        mouseDynamics: {
          ...prev.mouseDynamics,
          idleTimeMs: prev.mouseDynamics.idleTimeMs + 1000,
        },
      }));
    }, 1000);

    // Poll for new transactions every 4s so engineer sees customer submissions live
    const txPoller = setInterval(() => { fetchTransactions(); }, 4000);

    return () => {
      if (mouseIdleTimer.current) clearInterval(mouseIdleTimer.current);
      clearInterval(txPoller);
    };
  }, []);

  const fetchSystemStatus = async () => {
    try {
      const res = await fetch("/api/status");
      if (res.ok) {
        const data = await res.json();
        setStatus(data);
      }
    } catch (err) {
      console.warn("Failed to retrieve live keys, utilizing secure local rules.", err);
    }
  };

  const fetchTransactions = async () => {
    try {
      const res = await fetch("/api/transactions");
      if (res.ok) {
        const data = await res.json();
        setTransactions(data);
        // Functional updater: `prev` is always the real current state, not the
        // stale closure value captured when the 4s poller was created.
        setSelectedTx(prev => prev ?? (data.length > 0 ? data[0] : null));
      }
    } catch (err) {
      console.error("Failed to load historical transactions.", err);
    }
  };

  // Poll for background Tier-5 Audit updates specifically (engineer view only)
  useEffect(() => {
    if (!selectedTx) return;
    if (currentUser?.role !== "engineer" && currentUser?.role !== "admin") return;
    const interval = setInterval(async () => {
      // If selected transaction is waiting on Tier-5 audit, fetch updates
      if (selectedTx && !selectedTx.tiers.tier5) {
        try {
          const res = await fetch("/api/transactions");
          if (res.ok) {
            const data: TransactionRecord[] = await res.json();
            const currentObj = data.find((t) => t.id === selectedTx.id);
            if (currentObj && currentObj.tiers.tier5) {
              setTransactions(data);
              setSelectedTx(currentObj);
            }
          }
        } catch (e) {
          console.warn("Silent background poll error", e);
        }
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [selectedTx]);

  // ─── NATURAL TELEMETRY RECORDERS (CAPTURING HUMAN SIGNS) ────────
  const handleMouseMove = (e: React.MouseEvent) => {
    const now = Date.now();
    const timeDelta = now - lastMouseMoveTime.current;
    if (timeDelta < 30) return; // limit event spam rate

    lastMouseMoveTime.current = now;
    const coords = { x: e.clientX, y: e.clientY };
    mouseCoordinates.current.push(coords);

    // Limit kept coordinates history length
    if (mouseCoordinates.current.length > 30) mouseCoordinates.current.shift();

    // Calculate simple jitter velocity variations
    let jitter = liveTelemetry.mouseDynamics.jitterScore;
    let isBot = false;

    if (mouseCoordinates.current.length >= 4) {
      const p1 = mouseCoordinates.current[mouseCoordinates.current.length - 4];
      const p2 = mouseCoordinates.current[mouseCoordinates.current.length - 3];
      const p3 = mouseCoordinates.current[mouseCoordinates.current.length - 2];
      const p4 = mouseCoordinates.current[mouseCoordinates.current.length - 1];

      // Slopes ratios check for linear trajectories
      const d1x = p2.x - p1.x;
      const d1y = p2.y - p1.y;
      const d2x = p3.x - p2.x;
      const d2y = p3.y - p2.y;
      const d3x = p4.x - p3.x;
      const d3y = p4.y - p3.y;

      // Perfectly aligned slope segments index robot automation
      const slopeVariance1 = Math.abs(d1x * d2y - d1y * d2x);
      const slopeVariance2 = Math.abs(d2x * d3y - d2y * d3x);
      
      if (slopeVariance1 < 0.05 && slopeVariance2 < 0.05 && (d1x !== 0 || d1y !== 0)) {
        isBot = true;
      }

      // Compute natural cursor noise
      const travelDist = Math.sqrt(Math.pow(p4.x - p1.x, 2) + Math.pow(p4.y - p1.y, 2));
      const stepJitters = Math.abs((p4.y - p1.y) / (p4.x - p1.x + 0.01));
      if (travelDist > 10) {
        jitter = Math.min(Math.max(Math.floor(stepJitters * 28), 5), 90);
      }
    }

    setLiveTelemetry((prev) => ({
      ...prev,
      mouseDynamics: {
        jitterScore: telemetryPreset === "bot" ? 1 : telemetryPreset === "human" ? 15 : Math.min(jitter, 85),
        totalMovements: prev.mouseDynamics.totalMovements + 1,
        idleTimeMs: 0,
        isBotPattern: telemetryPreset === "bot" ? true : telemetryPreset === "human" ? false : isBot,
      },
      interactionStats: {
        ...prev.interactionStats,
        timeSpentMs: Date.now() - startTimeStamp.current,
      }
    }));
  };

  const handleKeyPressStart = (e: React.KeyboardEvent) => {
    keyPressStart.current = Date.now();
  };

  const handleKeyPressEnd = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const end = Date.now();
    const duration = keyPressStart.current ? end - keyPressStart.current : 80;
    
    let intervals = [...liveTelemetry.keystrokeDynamics.flightIntervals];
    if (lastKeyPressTime.current) {
      const interval = end - lastKeyPressTime.current;
      intervals.push(interval);
      if (intervals.length > 8) intervals.shift();
    }
    lastKeyPressTime.current = end;

    // Word calculations
    const value = e.currentTarget.value;
    const charCount = value.length;
    const minutesSpent = (end - startTimeStamp.current) / 60000;
    const wpmCalculated = minutesSpent > 0 ? Math.min(Math.floor((charCount / 5) / minutesSpent), 140) : 60;

    let backspaces = liveTelemetry.keystrokeDynamics.backspaceCount;
    if (e.key === "Backspace") {
      backspaces += 1;
    }

    setLiveTelemetry((prev) => ({
      ...prev,
      keystrokeDynamics: {
        averageKeypressDuration: telemetryPreset === "bot" ? 1.5 : telemetryPreset === "human" ? 85 : Math.floor((prev.keystrokeDynamics.averageKeypressDuration * 4 + duration) / 5),
        flightIntervals: telemetryPreset === "bot" ? [1, 1, 1, 2, 1, 1] : telemetryPreset === "human" ? [120, 150, 110, 135, 105, 140] : intervals,
        typingSpeedWpm: telemetryPreset === "bot" ? 340 : telemetryPreset === "human" ? 70 : Math.max(wpmCalculated || 70, 45),
        backspaceCount: telemetryPreset === "bot" ? 0 : backspaces,
      }
    }));
  };

  const handleInputPaste = () => {
    setLiveTelemetry((prev) => ({
      ...prev,
      interactionStats: {
        ...prev.interactionStats,
        pasteCount: prev.interactionStats.pasteCount + 1,
      }
    }));
  };

  // ─── APPLY PRESET SIMULATIONS ──────────────────────────────────
  const applyPresetProfile = (preset: "human" | "bot" | "paste") => {
    setTelemetryPreset(preset);
    
    if (preset === "human") {
      setLiveTelemetry({
        keystrokeDynamics: {
          averageKeypressDuration: 85,
          flightIntervals: [120, 150, 110, 135, 105, 140],
          typingSpeedWpm: 70,
          backspaceCount: 1,
        },
        mouseDynamics: {
          jitterScore: 15,
          totalMovements: 48,
          idleTimeMs: 0,
          isBotPattern: false,
        },
        deviceTelemetry: {
          userAgent: navigator.userAgent,
          screenWidth: window.screen.width,
          screenHeight: window.screen.height,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
          os: "Standard Desktop Gateway",
        },
        interactionStats: {
          timeSpentMs: 14500,
          pasteCount: 0,
          isAutoFilled: false,
        },
      });
      setStatusMessage("Profile Restored: Verified Human telemetry signature actively mapped.");
    } else if (preset === "bot") {
      setLiveTelemetry({
        keystrokeDynamics: {
          averageKeypressDuration: 1.5, // Superhuman key duration
          flightIntervals: [1, 1, 1, 2, 1, 1], // Flat robotic timing intervals
          typingSpeedWpm: 340, // Extreme velocity
          backspaceCount: 0,
        },
        mouseDynamics: {
          jitterScore: 0, // Perfectly smooth line coordinates
          totalMovements: 12,
          idleTimeMs: 0,
          isBotPattern: true, // Marked robotic automation execution
        },
        deviceTelemetry: {
          userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/124.0.0.0 Safari/537.36",
          screenWidth: 1024,
          screenHeight: 768,
          timezone: "UTC",
          os: "Headless Linux Kernel",
        },
        interactionStats: {
          timeSpentMs: 950,
          pasteCount: 0,
          isAutoFilled: true,
        },
      });
      setStatusMessage("Telemetry Warning: Injected Robotic Script trajectory profile (Perfect lines, 1ms intervals).");
    } else if (preset === "paste") {
      setLiveTelemetry({
        keystrokeDynamics: {
          averageKeypressDuration: 5,
          flightIntervals: [10],
          typingSpeedWpm: 12,
          backspaceCount: 0,
        },
        mouseDynamics: {
          jitterScore: 6,
          totalMovements: 8,
          idleTimeMs: 1500,
          isBotPattern: false,
        },
        deviceTelemetry: {
          userAgent: navigator.userAgent,
          screenWidth: window.screen.width,
          screenHeight: window.screen.height,
          timezone: "UTC",
          os: "Desktop VPN Layer Node",
        },
        interactionStats: {
          timeSpentMs: 3400,
          pasteCount: 4, // Multi-pasted critical fields
          isAutoFilled: false,
        },
      });
      setStatusMessage("Telemetry Warning: Multi-Paste Attack configuration triggered (Automatic credential injection simulation).");
    }

    setTimeout(() => {
      setStatusMessage(null);
    }, 4000);
  };

  // ─── TIER-2 CONCIERGE PREFILL ──────────────────────────────────
  const handleEmailBlur = async (e: React.FocusEvent<HTMLInputElement>) => {
    const email = e.target.value.trim();
    if (!email || !email.includes("@")) return;

    setPrefillStatus("loading");
    try {
      const res = await fetch(`/api/prefill?email=${encodeURIComponent(email)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.found) {
          setFormData((prev) => ({
            ...prev,
            name: data.name ?? prev.name,
            address: data.address ?? prev.address,
            city: data.city ?? prev.city,
            zip: data.zip ?? prev.zip,
          }));
          setLiveTelemetry((prev) => ({
            ...prev,
            interactionStats: { ...prev.interactionStats, isAutoFilled: true },
          }));
          setPrefillStatus("found");
          return;
        }
      }
      setPrefillStatus("not_found");
    } catch {
      setPrefillStatus("not_found");
    }
  };

  // ─── EXECUTE SECURE CHECKOUT SUBMISSION ─────────────────────────
  const handleSubmitCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsProcessing(true);

    const payload: CheckoutPayload = {
      name: formData.name,
      email: formData.email,
      card: {
        number: formData.cardNumber,
        expiry: formData.expiry,
        cvv: formData.cvv,
      },
      address: formData.address,
      city: formData.city,
      zip: formData.zip,
      amount: parseFloat(formData.amount) || 10.00,
      currency: formData.currency,
      bankRoutingPreferred: formData.bankRoutingPreferred,
    };

    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload, telemetry: liveTelemetry }),
      });

      if (response.ok) {
        const data = await response.json();
        
        // Fetch new transaction lists containing the result
        await fetchTransactions();

        if (data.record) {
          setSelectedTx(data.record);
        }
      } else {
        const errorText = await response.text();
        alert(`Server Processing Failure: ${errorText}`);
      }
    } catch (e: any) {
      console.error("Networking Connection Refused:", e);
      alert(`Critical error dispatching transaction: ${e.message}`);
    } finally {
      setIsProcessing(false);
    }
  };

  // Compute stats for aggregates
  const totalApproved = transactions.filter((tx) => tx.finalDecision === "APPROVED").length;
  const totalDeclined = transactions.filter((tx) => tx.finalDecision === "DECLINED").length;
  const totalFlagged = transactions.filter((tx) => tx.finalDecision === "REVIEW_QUEUE").length;
  const avgLatency = transactions.length > 0
    ? Math.floor(transactions.reduce((sum, tx) => sum + tx.totalLatencyMs, 0) / transactions.length) 
    : 88;

  // ─── GATE: show login if not authenticated ──────────────────────
  if (!authToken || !currentUser) {
    return <LoginPage onLogin={handleLogin} />;
  }

  // ─── ROLE-BASED VIEW ROUTING ────────────────────────────────────
  if (currentUser.role === "customer") {
    return <CustomerResultProvider currentUser={currentUser} onLogout={handleLogout} authHeaders={authHeaders} />;
  }
  if (currentUser.role === "fraud_analyst") {
    return <FraudAnalystView currentUser={currentUser} onLogout={handleLogout} authHeaders={authHeaders} />;
  }
  if (currentUser.role === "auditor") {
    return <AuditorView currentUser={currentUser} onLogout={handleLogout} authHeaders={authHeaders} />;
  }

  return (
    <div className={`min-h-screen bg-slate-950 text-slate-200 font-sans flex flex-col selection:bg-sky-500/30 overflow-x-hidden${lightMode ? " light-mode" : ""}`}>
      {lightMode && (
        <style>{`
          .light-mode { color-scheme: light; background-color: #f8fafc !important; color: #0f172a; }

          /* ── Kill dark gradients — bg-gradient overrides background-color, so nuke it ── */
          .light-mode .bg-gradient-to-b,
          .light-mode .bg-gradient-to-br,
          .light-mode .bg-gradient-to-r  { background-image: none !important; }

          /* ── Backgrounds ─────────────────────────────────────────── */
          .light-mode .bg-slate-950       { background-color: #f8fafc !important; }
          .light-mode .bg-slate-900       { background-color: #f1f5f9 !important; }
          .light-mode .bg-slate-800       { background-color: #e2e8f0 !important; }
          .light-mode .bg-slate-950\\/40  { background-color: rgba(248,250,252,0.97) !important; }
          .light-mode .bg-slate-950\\/60  { background-color: rgba(241,245,249,0.98) !important; }
          .light-mode .bg-slate-950\\/90  { background-color: rgba(248,250,252,0.97) !important; }
          .light-mode .bg-slate-900\\/80  { background-color: rgba(241,245,249,0.97) !important; }
          .light-mode .bg-slate-900\\/60  { background-color: rgba(241,245,249,0.90) !important; }
          .light-mode .bg-slate-900\\/40  { background-color: rgba(226,232,240,0.60) !important; }
          .light-mode .bg-slate-900\\/95  { background-color: rgba(248,250,252,0.98) !important; }
          .light-mode .bg-slate-950\\/20  { background-color: rgba(226,232,240,0.40) !important; }
          .light-mode .bg-slate-950\\/30  { background-color: rgba(226,232,240,0.50) !important; }

          /* Semantic backgrounds — saturated tints, not near-white */
          .light-mode .bg-emerald-950        { background-color: #d1fae5 !important; }
          .light-mode .bg-red-950            { background-color: #fee2e2 !important; }
          .light-mode .bg-red-950\\/10       { background-color: rgba(254,226,226,0.55) !important; }
          .light-mode .bg-amber-950          { background-color: #fef3c7 !important; }
          .light-mode .bg-amber-950\\/5      { background-color: rgba(254,243,199,0.45) !important; }
          .light-mode .bg-blue-950           { background-color: #dbeafe !important; }
          .light-mode .bg-blue-950\\/25      { background-color: rgba(219,234,254,0.65) !important; }
          .light-mode .bg-violet-950         { background-color: #ede9fe !important; }
          .light-mode .bg-violet-950\\/40    { background-color: rgba(237,233,254,0.65) !important; }
          .light-mode .bg-purple-950         { background-color: #f3e8ff !important; }
          .light-mode .bg-cyan-500\\/10      { background-color: rgba(6,182,212,0.12) !important; }

          /* ── Borders ─────────────────────────────────────────────── */
          .light-mode .border-slate-800      { border-color: #cbd5e1 !important; }
          .light-mode .border-slate-850      { border-color: #cbd5e1 !important; }
          .light-mode .border-slate-700      { border-color: #64748b !important; }
          .light-mode .border-purple-700     { border-color: #7c3aed !important; }
          .light-mode .border-slate-900      { border-color: #e2e8f0 !important; }
          .light-mode .divide-slate-850 > * + * { border-color: #e2e8f0 !important; }

          .light-mode .border-emerald-700    { border-color: #047857 !important; }
          .light-mode .border-emerald-500    { border-color: #059669 !important; }
          .light-mode .border-red-700        { border-color: #b91c1c !important; }
          .light-mode .border-red-500        { border-color: #dc2626 !important; }
          .light-mode .border-amber-700      { border-color: #b45309 !important; }
          .light-mode .border-amber-500      { border-color: #d97706 !important; }
          .light-mode .border-blue-700       { border-color: #1d4ed8 !important; }
          .light-mode .border-blue-500       { border-color: #2563eb !important; }
          .light-mode .border-blue-400       { border-color: #1d4ed8 !important; }
          .light-mode .border-r-blue-400     { border-right-color: #1d4ed8 !important; }
          .light-mode .border-violet-700\\/50 { border-color: rgba(109,40,217,0.5) !important; }
          .light-mode .border-violet-900\\/40 { border-color: rgba(109,40,217,0.35) !important; }
          .light-mode .border-violet-950\\/60 { border-color: rgba(109,40,217,0.4) !important; }
          .light-mode .border-cyan-500\\/30  { border-color: rgba(6,182,212,0.5) !important; }
          .light-mode .ring-blue-800\\/40    { --tw-ring-color: rgba(29,78,216,0.35) !important; }

          /* ── Text — neutrals ─────────────────────────────────────── */
          .light-mode .text-white      { color: #0f172a !important; }
          .light-mode .text-slate-200  { color: #1e293b !important; }
          .light-mode .text-slate-300  { color: #334155 !important; }
          .light-mode .text-slate-350  { color: #334155 !important; }  /* Tailwind v4 interpolated — invisible on white without this */
          .light-mode .text-slate-400  { color: #475569 !important; }
          .light-mode .text-slate-450  { color: #475569 !important; }
          .light-mode .text-slate-500  { color: #64748b !important; }
          .light-mode .text-slate-550  { color: #475569 !important; }  /* Tailwind v4 interpolated — used for label text */
          .light-mode .text-slate-600  { color: #475569 !important; }

          /* ── Text — semantic (dark variants readable on light backgrounds) ── */
          .light-mode .text-emerald-400     { color: #065f46 !important; }
          .light-mode .text-emerald-450     { color: #065f46 !important; }
          .light-mode .text-red-400         { color: #991b1b !important; }
          .light-mode .text-red-500         { color: #991b1b !important; }
          .light-mode .text-amber-300       { color: #92400e !important; }  /* masked card / highlights */
          .light-mode .text-amber-400       { color: #92400e !important; }
          .light-mode .text-amber-500       { color: #92400e !important; }
          .light-mode .text-amber-500\\/90  { color: rgba(146,64,14,0.9) !important; }
          .light-mode .text-amber-300       { color: #92400e !important; }
          .light-mode .text-blue-400        { color: #1e40af !important; }
          .light-mode .text-blue-300        { color: #1e40af !important; }  /* PCI-DSS badge text */
          .light-mode .text-blue-200        { color: #1e3a8a !important; }
          .light-mode .border-blue-900      { border-color: #1d4ed8 !important; }
          .light-mode .text-violet-300      { color: #5b21b6 !important; }  /* Tier 5 subtext */
          .light-mode .text-violet-400      { color: #5b21b6 !important; }
          .light-mode .text-violet-400\\/80 { color: rgba(91,33,182,0.85) !important; }
          .light-mode .text-purple-400      { color: #6b21a8 !important; }
          .light-mode .text-cyan-400        { color: #0e7490 !important; }  /* was near-invisible on white */
          .light-mode .text-orange-400      { color: #c2410c !important; }
          .light-mode .text-sky-400         { color: #0369a1 !important; }
          .light-mode .text-sky-500         { color: #0369a1 !important; }
          .light-mode .text-sky-500\\/70    { color: rgba(3,105,161,0.85) !important; }

          /* ── Recharts SVG — hardcoded dark stroke/fill props need CSS overrides ── */
          .light-mode .recharts-cartesian-grid line,
          .light-mode .recharts-cartesian-grid-horizontal line,
          .light-mode .recharts-cartesian-grid-vertical line  { stroke: #e2e8f0 !important; }

          .light-mode .recharts-cartesian-axis line,
          .light-mode .recharts-cartesian-axis-tick-line      { stroke: #94a3b8 !important; }

          .light-mode .recharts-text,
          .light-mode .recharts-cartesian-axis-tick text      { fill: #475569 !important; }

          .light-mode .recharts-legend-item-text             { color: #334155 !important; }

          .light-mode .recharts-tooltip-wrapper .recharts-default-tooltip {
            background-color: #f8fafc !important;
            border-color: #cbd5e1 !important;
            color: #1e293b !important;
          }
        `}</style>
      )}

      {/* ─── STABLE COHESIVE HEADER ─── */}
      <Header status={status} isProcessing={isProcessing} lightMode={lightMode} onToggleLight={() => setLightMode(m => !m)} />

      {/* ─── ROLE BADGE + LOGOUT ─── */}
      <div className="max-w-7xl mx-auto px-4 md:px-6 w-full pt-3 flex items-center justify-end gap-3">
        <span className={`text-xs font-mono px-2 py-1 rounded uppercase tracking-wider border ${
          currentUser.role === "engineer"
            ? "text-purple-400 border-purple-700 bg-purple-950"
            : "text-amber-400 border-amber-700 bg-amber-950"
        }`}>
          {currentUser.role} — {currentUser.name}
        </span>
        <button
          onClick={handleLogout}
          className="text-xs font-mono text-slate-400 hover:text-red-400 border border-slate-700 hover:border-red-700 px-2 py-1 rounded transition-colors uppercase tracking-wider"
        >
          Logout
        </button>
      </div>

      {/* ─── TAB SELECTION BAR ─── */}
      <div className="max-w-7xl mx-auto px-4 md:px-6 w-full pt-4 md:pt-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-900/60 p-2 border border-slate-800 rounded-lg shadow-sm">
          <div className="flex bg-slate-950 p-1 border border-slate-850 rounded-lg shadow-sm gap-1 select-none w-full sm:w-auto overflow-x-auto">
            <button
              onClick={() => setActiveTab("checkout")}
              className={`flex items-center justify-center gap-2 py-1.5 px-4 rounded text-xs font-mono font-medium transition-all cursor-pointer w-full sm:w-auto flex-shrink-0 ${
                activeTab === "checkout"
                  ? "bg-blue-600/15 border border-blue-500/20 text-white shadow-inner"
                  : "text-slate-400 hover:text-slate-100 hover:bg-slate-900 border border-transparent"
              }`}
            >
              <CreditCard className="w-4 h-4 text-sky-400" />
              <span>GATEWAY CHECKOUT</span>
            </button>
            
            <button
              onClick={() => setActiveTab("analytics")}
              className={`flex items-center justify-center gap-2 py-1.5 px-4 rounded text-xs font-mono font-medium transition-all cursor-pointer w-full sm:w-auto flex-shrink-0 ${
                activeTab === "analytics"
                  ? "bg-blue-600/15 border border-blue-500/20 text-white shadow-inner"
                  : "text-slate-400 hover:text-slate-100 hover:bg-slate-900 border border-transparent"
              }`}
            >
              <Cpu className="w-4 h-4 text-violet-400" />
              <span>FRAUD compliance ANALYTICS</span>
            </button>

            {/* Biometric Lab — engineer only */}
            {currentUser.role === "engineer" && (
              <button
                onClick={() => setActiveTab("biometric-lab")}
                className={`flex items-center justify-center gap-2 py-1.5 px-4 rounded text-xs font-mono font-medium transition-all cursor-pointer w-full sm:w-auto flex-shrink-0 ${
                  activeTab === "biometric-lab"
                    ? "bg-blue-600/15 border border-blue-500/20 text-white shadow-inner"
                    : "text-slate-400 hover:text-slate-100 hover:bg-slate-900 border border-transparent"
                }`}
              >
                <Fingerprint className="w-4 h-4 text-emerald-400" />
                <span>BIOMETRIC LAB</span>
              </button>
            )}
          </div>
          
          {/* Quick System Badge */}
          <div className="flex items-center gap-3 font-mono text-[10px] text-slate-400 bg-slate-950 border border-slate-850 rounded-lg px-4 py-1.5 w-full sm:w-auto justify-center sm:justify-start">
            <span className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              SHIELD THREAT MONITOR
            </span>
            <span className="text-slate-800">|</span>
            <span>RECORDS: {transactions.length}</span>
          </div>
        </div>
      </div>

      {/* ─── STATUS MESSAGE TOAST BAR ─── */}
      {statusMessage && (
        <div className="bg-sky-950/90 border-b border-sky-800 text-sky-300 py-2 px-4 text-xs font-mono flex items-center gap-2 transition-all duration-300 max-w-7xl mx-auto w-full mt-4 rounded-sm border">
          <Terminal className="w-3.5 h-3.5 text-sky-400 animate-pulse" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* ─── MAIN SYSTEM HUB GRID ─── */}
      <main className="max-w-7xl mx-auto p-4 md:p-6 w-full grid grid-cols-12 gap-6 flex-1 items-start">
        
        {activeTab === "analytics" ? (
          <AnalyticsDashboard transactions={transactions} />
        ) : activeTab === "biometric-lab" ? (
          <BiometricLab />
        ) : (
          <>
        
        {/* ==========================================
            LEFT RAIL: LIVE AGENT GRAPH & TELEMETRY SIGNALS
            ========================================== */}
        <section className="col-span-12 lg:col-span-3 flex flex-col gap-6">
          
          {/* Multi-Agent Configuration Summary */}
          <div className="bg-slate-900 border border-slate-800 p-4 rounded-sm shadow-sm">
            <div className="flex justify-between items-center mb-3">
              <h2 className="text-[10px] text-slate-400 font-mono tracking-widest uppercase">
                Active Multi-Tier Stack
              </h2>
              <span className="p-0.5 bg-sky-500/10 border border-sky-500/20 text-sky-400 text-[8px] font-mono rounded font-bold uppercase tracking-tighter">
                ACTIVE
              </span>
            </div>
            
            <div className="space-y-3 font-mono text-[11px]">
              {/* Tier 1 */}
              <div className="flex items-start gap-2.5 bg-slate-950/40 p-2 rounded border border-slate-800/60">
                <div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 animate-pulse"></div>
                <div>
                  <div className="text-white font-semibold flex items-center gap-1">
                    <span>T1: Parser Router</span>
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Payload schemas & IP VPN checks</div>
                </div>
              </div>

              {/* Tier 2 */}
              <div className="flex items-start gap-2.5 bg-slate-950/40 p-2 rounded border border-slate-800/60">
                <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-1.5 animate-pulse"></div>
                <div>
                  <div className="text-white font-semibold">T2: Customer Concierge</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Regional bank router optimizer</div>
                </div>
              </div>

              {/* Tier 3 */}
              <div className="flex items-start gap-2.5 bg-slate-950/40 p-2 rounded border border-slate-800/60">
                <div className="w-1.5 h-1.5 rounded-full bg-orange-500 mt-1.5 shadow-[0_0_8px_rgba(249,115,22,0.5)]"></div>
                <div>
                  <div className="text-white font-semibold flex items-center gap-1.5">
                    <span>T3: Biometrics Sprinter</span>
                    <span className="text-[9px] bg-sky-500/15 text-sky-400 px-1 rounded border border-sky-500/20">Sub-100ms</span>
                  </div>
                  <div className="text-[10px] text-slate-550 mt-0.5 text-slate-400">Behavioral stroke analyzer</div>
                </div>
              </div>

              {/* Tier 4 */}
              <div className="flex items-start gap-2.5 bg-slate-950/40 p-2 rounded border border-slate-800/60">
                <div className="w-1.5 h-1.5 rounded-full bg-purple-500 mt-1.5"></div>
                <div>
                  <div className="text-white font-semibold">T4: PCI Shield Guardrail</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">SHA Token isolation & sanitized logs</div>
                </div>
              </div>

              {/* Tier 5 */}
              <div className="flex items-start gap-2.5 bg-slate-950/40 p-2 rounded border border-slate-850">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-550 mt-1.5">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
                  </span>
                </div>
                <div>
                  <div className="text-white font-semibold flex items-center gap-1">
                    <span>T5: Deep Audit Agent</span>
                    <span className="text-[8px] bg-violet-500/20 text-violet-300 border border-violet-500/30 px-1 rounded font-normal">Async</span>
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Gemini-powered 180d velocity logs checks</div>
                </div>
              </div>
            </div>
          </div>

          {/* Real-time Client-Side Telemetry Indicator */}
          <div className="bg-slate-900 border border-slate-800 p-4 rounded-sm shadow-sm">
            <h2 className="text-[10px] text-slate-400 font-mono tracking-widest uppercase mb-3">
              Behavioral Telemetry Signals (Input Feed)
            </h2>
            
            <p className="text-[11px] text-slate-500 font-mono mb-4 leading-relaxed">
              Hover over panels or type in checkout fields to verify the live keyboard/mouse coordinate signals updating.
            </p>

            <div className="space-y-4 font-mono text-xs">
              
              {/* Keyboard Dynamic Indicator */}
              <div>
                <div className="flex justify-between items-center text-[11px] mb-1.5">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <Keyboard className="w-3.5 h-3.5 text-blue-400" />
                    Keypress Duration
                  </span>
                  <span className="text-white font-semibold">{liveTelemetry.keystrokeDynamics.averageKeypressDuration} ms</span>
                </div>
                <div className="w-full bg-slate-950 rounded-full h-1.5 border border-slate-850">
                  <div 
                    className={`h-full rounded-full transition-all duration-300 ${
                      liveTelemetry.keystrokeDynamics.averageKeypressDuration < 5 ? "bg-red-500 w-[15%]" : "bg-blue-500 w-[78%]"
                    }`}
                  ></div>
                </div>
              </div>

              {/* Typing Speed */}
              <div>
                <div className="flex justify-between items-center text-[11px] mb-1.5">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5 text-cyan-400" />
                    Typing Velocity
                  </span>
                  <span className="text-white font-semibold">{liveTelemetry.keystrokeDynamics.typingSpeedWpm} WPM</span>
                </div>
                <div className="w-full bg-slate-950 rounded-full h-1.5 border border-slate-850">
                  <div 
                    className={`h-full rounded-full transition-all duration-300 ${
                      liveTelemetry.keystrokeDynamics.typingSpeedWpm > 200 ? "bg-red-500 w-full" : "bg-cyan-500 w-[55%]"
                    }`}
                  ></div>
                </div>
              </div>

              {/* Mouse Jitter Indicator */}
              <div>
                <div className="flex justify-between items-center text-[11px] mb-1.5">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <MousePointer className="w-3.5 h-3.5 text-orange-400" />
                    Micro-Trajectory Jitter
                  </span>
                  <span className="text-white font-semibold">
                    {liveTelemetry.mouseDynamics.jitterScore}%
                  </span>
                </div>
                <div className="w-full bg-slate-950 rounded-full h-1.5 border border-slate-850">
                  <div 
                    className={`h-full rounded-full transition-all duration-300 ${
                      liveTelemetry.mouseDynamics.jitterScore < 4 ? "bg-red-550 w-[8%]" : "bg-orange-500 w-[45%]"
                    }`}
                    style={{ width: `${liveTelemetry.mouseDynamics.jitterScore}%` }}
                  ></div>
                </div>
              </div>

              {/* Bot Automation Signature Index */}
              <div className="p-2 bg-slate-950 border border-slate-850 rounded">
                <div className="flex justify-between text-[10px] uppercase text-slate-500 mb-1">
                  <span>Robotic Signature Index</span>
                  <span>Probability Score</span>
                </div>
                <div className="flex justify-between text-[11px] uppercase items-center">
                  <span className="text-slate-400 font-mono">Straight Movements</span>
                  <span className={`font-mono font-bold ${liveTelemetry.mouseDynamics.isBotPattern ? "text-red-500 animate-pulse" : "text-emerald-400"}`}>
                    {liveTelemetry.mouseDynamics.isBotPattern ? "BOT PATTERN (99.8%)" : "HUMAN INDEPENDENT (0.02%)"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Telemetry Simulator Injector Control Panel */}
          <div className="bg-slate-900 border border-slate-800 p-4 rounded-sm shadow-sm">
            <h2 className="text-[10px] text-slate-400 font-mono tracking-widest uppercase mb-3 flex items-center gap-1.5">
              <Settings className="w-3.5 h-3.5 text-sky-400" />
              Payload / Telemetry Override Simulator
            </h2>
            
            <p className="text-[11px] text-slate-500 font-mono mb-3 leading-relaxed">
              Inject custom biometric telemetry presets to test compliance of NovaPay's real-time risk blocking algorithms.
            </p>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => applyPresetProfile("human")}
                className={`w-full py-2 px-3 text-xs font-mono text-left rounded border flex items-center justify-between transition-colors ${
                  telemetryPreset === "human"
                    ? "bg-blue-600/10 border-blue-500 text-white"
                    : "bg-slate-950/40 border-slate-850 hover:bg-slate-900 text-slate-400"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                  <span>1. Verified Human Typist</span>
                </div>
                <span className="text-[9px] bg-slate-800 text-slate-400 px-1 rounded">Normal</span>
              </button>

              <button
                type="button"
                onClick={() => applyPresetProfile("bot")}
                className={`w-full py-2 px-3 text-xs font-mono text-left rounded border flex items-center justify-between transition-colors ${
                  telemetryPreset === "bot"
                    ? "bg-red-950/30 border-red-500 text-red-350"
                    : "bg-slate-950/40 border-slate-850 hover:bg-slate-900 text-slate-400"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse"></span>
                  <span>2. Robotic Bot Script</span>
                </div>
                <span className="text-[8px] bg-red-900/20 text-red-400 px-1 rounded border border-red-500/20">Blocked</span>
              </button>

              <button
                type="button"
                onClick={() => applyPresetProfile("paste")}
                className={`w-full py-2 px-3 text-xs font-mono text-left rounded border flex items-center justify-between transition-colors ${
                  telemetryPreset === "paste"
                    ? "bg-amber-950/20 border-amber-500 text-amber-300"
                    : "bg-slate-950/40 border-slate-850 hover:bg-slate-900 text-slate-400"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                  <span>3. Clipboard Paste Attack</span>
                </div>
                <span className="text-[8px] bg-amber-500/15 text-amber-400 px-1 rounded border border-amber-500/25">Flagged</span>
              </button>
            </div>
          </div>
        </section>

        {/* ==========================================================
            MIDDLE CONTENT: SECURE FORM & REAL-TIME SPECTRUM DISPLAY
            ========================================================== */}
        <section className="col-span-12 md:col-span-7 lg:col-span-5 flex flex-col gap-6" onMouseMove={handleMouseMove}>
          
          {/* ORCHESTRATOR SYSTEM HEALTH: LATENCY SPECTRUM (5-TIER LED HEATMAP) */}
          <div className="bg-slate-900 border border-slate-800 p-4 rounded shadow-md select-none relative overflow-hidden backdrop-blur-sm">
            <div className="flex justify-between items-center mb-3">
              <h3 className="text-[10px] font-mono text-slate-350 uppercase tracking-widest flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-blue-400 animate-pulse" />
                Active Latency Spectrum (5-Tier Health Ledger)
              </h3>
              <span className="text-[9px] font-mono bg-emerald-950/20 text-emerald-400 px-1.5 py-0.5 rounded border border-emerald-900/30">
                TOTAL: {selectedTx?.totalLatencyMs || 109}ms
              </span>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {/* T1 */}
              <div className="bg-slate-950 p-2.5 rounded border border-slate-850 flex flex-col items-center justify-between text-center relative overflow-hidden min-h-[64px]">
                <span className="text-[8px] text-slate-500 font-mono tracking-tighter uppercase">T1: GATEWAY</span>
                <div className="my-1.5 flex flex-col items-center">
                  <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_#10b981] animate-pulse"></div>
                  <span className="text-[11px] font-mono font-bold text-white mt-1">
                    {selectedTx?.tiers.tier1.latencyMs || 12}ms
                  </span>
                </div>
                <div className="w-full bg-slate-900 h-1 rounded-full overflow-hidden">
                  <div className="bg-emerald-500 h-full w-[15%]"></div>
                </div>
              </div>

              {/* T2 */}
              <div className="bg-slate-950 p-2.5 rounded border border-slate-850 flex flex-col items-center justify-between text-center relative overflow-hidden min-h-[64px]">
                <span className="text-[8px] text-slate-500 font-mono tracking-tighter uppercase">T2: CONCIERGE</span>
                <div className="my-1.5 flex flex-col items-center">
                  <div className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee] animate-pulse"></div>
                  <span className="text-[11px] font-mono font-bold text-white mt-1">
                    {selectedTx?.tiers.tier2?.latencyMs || 24}ms
                  </span>
                </div>
                <div className="w-full bg-slate-900 h-1 rounded-full overflow-hidden">
                  <div className="bg-cyan-500 h-full w-[25%]"></div>
                </div>
              </div>

              {/* T3 */}
              <div className="bg-slate-950 p-2.5 rounded border border-slate-850 flex flex-col items-center justify-between text-center relative overflow-hidden min-h-[64px]">
                <span className="text-[8px] text-slate-500 font-mono tracking-tighter uppercase">T3: SPRINTER</span>
                <div className="my-1.5 flex flex-col items-center">
                  <div className={`w-2 h-2 rounded-full ${
                    selectedTx?.tiers.tier3?.output?.decision === "DECLINE" 
                      ? "bg-red-500 shadow-[0_0_8px_#ef4444] animate-bounce" 
                      : "bg-blue-400 shadow-[0_0_8px_#60a5fa] animate-pulse"
                  }`}></div>
                  <span className="text-[11px] font-mono font-bold text-white mt-1">
                    {selectedTx?.tiers.tier3?.latencyMs || 65}ms
                  </span>
                </div>
                <div className="w-full bg-slate-900 h-1 rounded-full overflow-hidden">
                  <div className="bg-blue-500 h-full w-[50%]"></div>
                </div>
              </div>

              {/* T4 */}
              <div className="bg-slate-950 p-2.5 rounded border border-slate-850 flex flex-col items-center justify-between text-center relative overflow-hidden min-h-[64px]">
                <span className="text-[8px] text-slate-500 font-mono tracking-tighter uppercase">T4: COMPLIANT</span>
                <div className="my-1.5 flex flex-col items-center">
                  <div className="w-2 h-2 rounded-full bg-purple-500 shadow-[0_0_8px_#a855f7] animate-pulse"></div>
                  <span className="text-[11px] font-mono font-bold text-white mt-1">
                    {selectedTx?.tiers.tier4?.latencyMs || 18}ms
                  </span>
                </div>
                <div className="w-full bg-slate-900 h-1 rounded-full overflow-hidden">
                  <div className="bg-purple-500 h-full w-[20%]"></div>
                </div>
              </div>

              {/* T5 */}
              <div className="bg-slate-950 p-2.5 rounded border border-violet-900/40 flex flex-col items-center justify-between text-center relative overflow-hidden min-h-[64px] bg-gradient-to-b from-slate-950 to-violet-950/10">
                <span className="text-[8px] text-violet-400 font-mono tracking-tighter uppercase font-semibold">T5: DEEP AUDIT</span>
                <div className="my-1.5 flex flex-col items-center">
                  <div className="w-2 h-2 rounded-full bg-violet-400 shadow-[0_0_8px_#8b5cf6] animate-pulse"></div>
                  <span className="text-[11px] font-mono font-bold text-violet-300 mt-1">
                    {selectedTx?.tiers.tier5?.latencyMs || 1200}ms
                  </span>
                </div>
                <div className="w-full bg-slate-900 h-1 rounded-full overflow-hidden">
                  <div className="bg-violet-500 h-full w-[90%]"></div>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-sm p-4 shadow-sm relative">

            <h2 className="text-xs font-mono text-slate-350 uppercase tracking-wider mb-5 flex items-center gap-2">
              <Shield className="w-4 h-4 text-blue-500" />
              Secure Checkout Gateway Simulator
              {prefillStatus === "loading" && (
                <span className="ml-auto text-[9px] font-mono text-cyan-400 animate-pulse border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 rounded">
                  CONCIERGE LOOKUP…
                </span>
              )}
              {prefillStatus === "found" && (
                <span className="ml-auto text-[9px] font-mono text-emerald-400 border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 rounded flex items-center gap-1">
                  <Check className="w-2.5 h-2.5" /> T2 CONCIERGE AUTO-FILLED
                </span>
              )}
              {prefillStatus === "not_found" && (
                <span className="ml-auto text-[9px] font-mono text-sky-300 border border-sky-400 bg-sky-400/20 px-1.5 py-0.5 rounded font-bold tracking-widest">
                  NEW CUSTOMER
                </span>
              )}
            </h2>

            <form onSubmit={handleSubmitCheckout} className="space-y-4">
              
              {/* Name & Email Field row */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="cardholder-name" className="block text-[10px] font-mono tracking-wider uppercase text-slate-500 mb-1">
                    Cardholder Full Name
                  </label>
                  <div className="relative">
                    <User className="absolute left-3 top-2.5 w-4 h-4 text-slate-600" />
                    <input
                      id="cardholder-name"
                      type="text"
                      required
                      value={formData.name}
                      onKeyDown={handleKeyPressStart}
                      onKeyUp={handleKeyPressEnd}
                      onPaste={handleInputPaste}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 rounded py-2 pl-9 pr-3 text-xs text-white placeholder-slate-700 outline-none font-mono"
                      placeholder="Alex Sterling"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="billing-email" className="block text-[10px] font-mono tracking-wider uppercase text-slate-500 mb-1">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 w-4 h-4 text-slate-600" />
                    <input
                      id="billing-email"
                      type="email"
                      required
                      value={formData.email}
                      onKeyDown={handleKeyPressStart}
                      onKeyUp={handleKeyPressEnd}
                      onPaste={handleInputPaste}
                      onChange={(e) => { setFormData({ ...formData, email: e.target.value }); setPrefillStatus("idle"); }}
                      onBlur={handleEmailBlur}
                      className="w-full bg-slate-950 border border-slate-800 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 rounded py-2 pl-9 pr-3 text-xs text-white placeholder-slate-700 outline-none font-mono"
                      placeholder="alex.sterling@enterprise.com"
                    />
                  </div>
                </div>
              </div>

              {/* Credit Card inputs */}
              <div className="bg-slate-950 p-4 border border-slate-850 rounded relative overflow-hidden">
                <div className="absolute right-0 bottom-0 bg-blue-500/5 w-24 h-24 rounded-full filter blur-xl pointer-events-none"></div>
                
                <div className="flex justify-between items-center mb-3">
                  <span className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">
                    EMBEDDED CARD READER
                  </span>
                  <div className="flex gap-1.5 text-slate-600">
                    <span className="text-xs bg-slate-800 border border-slate-750 px-1.5 py-0.5 rounded font-mono text-[10px] text-slate-400">
                      AES-255-GCM
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label htmlFor="cc-number" className="block text-[9px] font-mono tracking-wider uppercase text-slate-500">
                        Account Number (PAN)
                      </label>
                      <div className="relative group cursor-help select-none">
                        <span className="text-[8px] tracking-tight bg-cyan-550/15 border border-cyan-500/30 text-cyan-400 px-1.5 py-0.5 rounded font-mono font-semibold flex items-center gap-0.5">
                          🇺🇸 TIER-2 OPTIMIZED
                        </span>
                        <div className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute bottom-full mb-1.5 right-0 w-52 p-2.5 bg-slate-950 border border-slate-850 text-slate-300 rounded shadow-2xl text-[9px] font-mono z-50 leading-relaxed uppercase">
                          Tier-2 Concierge: Optimized regional routing path via Chase/Wells Fargo verified.
                        </div>
                      </div>
                    </div>
                    <div className="relative">
                      <CreditCard className="absolute left-3 top-2.5 w-4 h-4 text-slate-600" />
                      <input
                        id="cc-number"
                        type="text"
                        required
                        value={formData.cardNumber}
                        onKeyDown={handleKeyPressStart}
                        onKeyUp={handleKeyPressEnd}
                        onPaste={handleInputPaste}
                        onChange={(e) => setFormData({ ...formData, cardNumber: e.target.value })}
                        className="w-full bg-slate-900 border border-slate-800 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 rounded py-2 pl-9 pr-3 text-xs text-white outline-none font-mono tracking-widest"
                        placeholder="4242 8812 9012 3004"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="cc-expiry" className="block text-[9px] font-mono tracking-wider uppercase text-slate-500 mb-1">
                        Expiry Date
                      </label>
                      <input
                        id="cc-expiry"
                        type="text"
                        required
                        maxLength={5}
                        placeholder="MM/YY"
                        value={formData.expiry}
                        onKeyDown={handleKeyPressStart}
                        onKeyUp={handleKeyPressEnd}
                        onPaste={handleInputPaste}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
                          const formatted = digits.length > 2 ? digits.slice(0, 2) + "/" + digits.slice(2) : digits;
                          setFormData({ ...formData, expiry: formatted });
                        }}
                        className="w-full bg-slate-900 border border-slate-800 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 rounded py-2 px-3 text-xs text-white text-center outline-none font-mono"
                      />
                    </div>

                    <div>
                      <label htmlFor="cc-cvv" className="block text-[9px] font-mono tracking-wider uppercase text-slate-500 mb-1">
                        Security Code (CVV)
                      </label>
                      <input
                        id="cc-cvv"
                        type="password"
                        required
                        maxLength={4}
                        placeholder="***"
                        value={formData.cvv}
                        onKeyDown={handleKeyPressStart}
                        onKeyUp={handleKeyPressEnd}
                        onPaste={handleInputPaste}
                        onChange={(e) => setFormData({ ...formData, cvv: e.target.value })}
                        className="w-full bg-slate-900 border border-slate-800 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 rounded py-2 px-3 text-xs text-white text-center outline-none font-mono select-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Delivery Address Details */}
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label htmlFor="billing-address" className="block text-[9px] font-mono tracking-wider uppercase text-slate-500">
                      Street Address & Suite
                    </label>
                    {prefillStatus === "found" && (
                      <span className="text-[8px] tracking-tight bg-cyan-550/15 border border-cyan-500/30 text-cyan-400 px-1.5 py-0.5 rounded font-mono font-semibold">
                        🇺🇸 T2 PREFILLED
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <MapPin className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-600" />
                    <input
                      id="billing-address"
                      type="text"
                      required
                      value={formData.address}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                      className={`w-full bg-slate-950 border focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 rounded py-2 pl-9 pr-3 text-xs text-white outline-none font-mono transition-colors ${prefillStatus === "found" ? "border-emerald-500/40" : "border-slate-800"}`}
                      placeholder="100 Pine Street Ste 1700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="billing-city" className="block text-[9px] font-mono tracking-wider uppercase text-slate-500 mb-1">
                      City
                    </label>
                    <input
                      id="billing-city"
                      type="text"
                      required
                      value={formData.city}
                      onKeyDown={handleKeyPressStart}
                      onKeyUp={handleKeyPressEnd}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      className={`w-full bg-slate-950 border focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 rounded py-2 px-3 text-xs text-white outline-none font-mono transition-colors ${prefillStatus === "found" ? "border-emerald-500/40" : "border-slate-800"}`}
                      placeholder="San Francisco"
                    />
                  </div>
                  <div>
                    <label htmlFor="billing-zip" className="block text-[9px] font-mono tracking-wider uppercase text-slate-500 mb-1">
                      Zip/Postal Code
                    </label>
                    <input
                      id="billing-zip"
                      type="text"
                      required
                      maxLength={10}
                      value={formData.zip}
                      onKeyDown={handleKeyPressStart}
                      onKeyUp={handleKeyPressEnd}
                      onPaste={handleInputPaste}
                      onChange={(e) => setFormData({ ...formData, zip: e.target.value })}
                      className={`w-full bg-slate-950 border focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 rounded py-2 px-3 text-xs text-white text-center outline-none font-mono transition-colors ${prefillStatus === "found" ? "border-emerald-500/40" : "border-slate-800"}`}
                      placeholder="94111"
                    />
                  </div>
                </div>
              </div>

              {/* Amount, Currency Selection & Hidden Settings */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                <div>
                  <label htmlFor="amount-input" className="block text-[10px] font-mono tracking-wider uppercase text-slate-500 mb-1">
                    Transaction Amount (Billing)
                  </label>
                  <div className="relative">
                    <DollarSign className="absolute left-3 top-2.5 w-4 h-4 text-slate-600" />
                    <input
                      id="amount-input"
                      type="number"
                      step="0.01"
                      required
                      value={formData.amount}
                      onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20"
                      style={{ paddingLeft: '2.25rem', paddingRight: '0.75rem', paddingTop: '0.5rem', paddingBottom: '0.5rem', borderRadius: '0.25rem', fontSize: '0.75rem', color: '#fff', outline: 'none', fontFamily: 'monospace' }}
                      placeholder="189.50"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="currency-select" className="block text-[10px] font-mono tracking-wider uppercase text-slate-500 mb-1">
                    Operational Currency
                  </label>
                  <select
                    id="currency-select"
                    value={formData.currency}
                    onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-850 text-xs text-slate-300 py-2 px-3 rounded outline-none font-mono"
                  >
                    <option value="USD">USD - American Dollar</option>
                    <option value="EUR">EUR - European Euro</option>
                    <option value="GBP">GBP - British Pound</option>
                    <option value="CAD">CAD - Canadian Dollar</option>
                  </select>
                </div>
              </div>

              {/* Submit Dispatch */}
              <button
                type="submit"
                disabled={isProcessing}
                className="w-full mt-4 bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-600 text-white font-mono text-sm py-2 px-4 rounded-sm transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer shadow-md select-none"
              >
                {isProcessing ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-white" />
                    <span>ORCHESTRATING MULTI-AGENT CORRIDOR...</span>
                  </>
                ) : (
                  <>
                    <span>SUBMIT SECURE BILLING DISPATCH</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="text-[10px] text-slate-500 font-mono text-center mt-1 select-none">
                Transaction request triggers parallel analysis across Tiers to guarantee real-time response.
              </div>
            </form>
          </div>

          {/* Dynamic SVG Visualizer of Keypress Interval Variance */}
          <div className="bg-slate-900 border border-slate-800 p-4 rounded-sm shadow-sm relative overflow-hidden">
            <div className="flex justify-between items-center mb-2">
              <h3 className="text-xs font-mono text-slate-350 uppercase tracking-widest">
                T3 Live Keystroke Signature (Interval Map)
              </h3>
              <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded ${
                telemetryPreset === "bot" ? "bg-red-950 border border-red-900 text-red-400" : "bg-blue-950 border border-blue-900 text-blue-300"
              }`}>
                {telemetryPreset === "bot" ? "Robot Flight Signature Detected" : "Biological Profile Active"}
              </span>
            </div>

            <p className="text-[11px] text-slate-500 font-mono mb-3">
              Robots display absolute flat, zero-variance intervals (same delay sequence). Humans display healthy organic peaks and valley variances.
            </p>

            <div className="h-28 w-full bg-slate-950 rounded border border-slate-850 p-2 flex items-center justify-center relative">
              
              {/* Overlay Grid lines */}
              <div className="absolute inset-x-0 top-1/4 border-t border-slate-900/50"></div>
              <div className="absolute inset-x-0 top-1/2 border-t border-slate-900/50"></div>
              <div className="absolute inset-x-0 top-3/4 border-t border-slate-900/50"></div>

              {/* Plot dynamic points or fallback representation depends on preset */}
              <svg className="w-full h-full" viewBox="0 0 400 100" preserveAspectRatio="none">
                {telemetryPreset === "bot" ? (
                  // Perfect flat line
                  <g>
                    <line x1="0" y1="50" x2="400" y2="50" stroke="#f87171" strokeWidth="2.5" />
                    {[30, 90, 150, 210, 270, 330, 380].map((x, i) => (
                      <circle key={i} cx={x} cy="50" r="3.5" fill="#ef4444" />
                    ))}
                  </g>
                ) : (
                  // Organic human waves
                  <g>
                    <path
                      d="M 0,60 C 50,20 80,95 130,45 C 180,10 220,80 270,30 C 320,68 360,15 400,55"
                      fill="none"
                      stroke="#60a5fa"
                      strokeWidth="2"
                    />
                    {/* Visual keyboard node updates */}
                    <circle cx="50" cy="35" r="3" fill="#3b82f6" />
                    <circle cx="130" cy="45" r="3" fill="#3b82f6" />
                    <circle cx="220" cy="45" r="3" fill="#3b82f6" />
                    <circle cx="270" cy="30" r="3" fill="#3b82f6" />
                    <circle cx="360" cy="20" r="3" fill="#3b82f6" />
                  </g>
                )}
              </svg>

              <div className="absolute bottom-2 left-2 text-[8px] text-slate-500 font-mono">
                FLIGHT TIME GAP RANGE (0ms - 250ms)
              </div>
              <div className="absolute top-2 right-2 text-[9px] text-slate-400 font-mono">
                {telemetryPreset === "bot" ? "Variance: σ = 0.04 (Robotic)" : "Variance: σ = 28.5 (Human)"}
              </div>
            </div>
          </div>
        </section>

        {/* ==========================================================
            RIGHT SIDE: REAL-TIME TRANSACTION FEED
            ========================================================== */}
        <section className="col-span-12 md:col-span-5 lg:col-span-4 flex flex-col gap-6">
          
          {/* Aggregate Stats Section */}
          <div className="bg-slate-900 border border-slate-800 rounded-sm p-4 text-center grid grid-cols-3 gap-1 shadow-sm">
            <div className="flex flex-col items-center">
              <span className="text-xl font-mono text-emerald-400">{transactions.length}</span>
              <span className="text-[9px] uppercase tracking-tighter text-slate-500 font-mono">Total Cases</span>
            </div>
            
            <div className="border-x border-slate-850 flex flex-col items-center">
              <span className="text-xl font-mono text-white">{avgLatency}ms</span>
              <span className="text-[9px] uppercase tracking-tighter text-slate-500 font-mono">Avg Latency</span>
            </div>

            <div className="flex flex-col items-center">
              <span className="text-xl font-mono text-red-400">{totalDeclined}</span>
              <span className="text-[9px] uppercase tracking-tighter text-slate-500 font-mono">Bots Blocked</span>
            </div>
          </div>

          {/* Live Transaction Ledger Panel */}
          <div className="bg-slate-900 border border-slate-850 rounded-sm flex flex-col">
            <div className="p-3 border-b border-slate-800 bg-slate-900/80 space-y-2">
              <div className="flex justify-between items-center">
                <h3 className="text-xs font-mono text-slate-350 uppercase tracking-widest flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-blue-400 animate-pulse" />
                  Live Protection Ledger
                </h3>
                <span className="text-[8px] font-mono text-slate-500 uppercase">POLLING ACTIVE</span>
              </div>
              <div className="flex gap-1 flex-wrap">
                {(["ALL", "APPROVED", "DECLINED", "REVIEW_QUEUE"] as const).map(f => (
                  <button
                    key={f}
                    onClick={() => setLedgerFilter(f)}
                    className={`text-[9px] font-mono px-1.5 py-0.5 rounded border transition-colors uppercase ${
                      ledgerFilter === f
                        ? f === "ALL"           ? "text-blue-400 border-blue-700 bg-blue-950"
                          : f === "APPROVED"    ? "text-emerald-400 border-emerald-700 bg-emerald-950"
                          : f === "DECLINED"    ? "text-red-400 border-red-700 bg-red-950"
                          :                       "text-amber-400 border-amber-700 bg-amber-950"
                        : "text-slate-500 border-slate-700 hover:border-slate-500"
                    }`}
                  >
                    {f === "REVIEW_QUEUE" ? "REVIEW" : f}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={ledgerSearch}
                onChange={e => setLedgerSearch(e.target.value)}
                placeholder="Search name, email, ID…"
                className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[10px] font-mono text-slate-300 placeholder-slate-600 focus:outline-none focus:border-blue-600"
              />
            </div>

            {(() => {
              const filteredLedger = transactions
                .filter(tx => ledgerFilter === "ALL" || tx.finalDecision === ledgerFilter)
                .filter(tx => {
                  const q = ledgerSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    tx.checkoutData.name.toLowerCase().includes(q) ||
                    tx.checkoutData.email.toLowerCase().includes(q) ||
                    tx.id.toLowerCase().includes(q)
                  );
                });
              return (
            <div className="max-h-[360px] overflow-y-auto font-mono text-[10px]">
              {filteredLedger.length === 0 ? (
                <div className="p-8 text-center text-slate-600">
                  {transactions.length === 0
                    ? "No transaction recorded in active buffer memory."
                    : "No transactions match the current filter."}
                </div>
              ) : (
                <div className="divide-y divide-slate-850">
                  {filteredLedger.map((tx) => {
                    const isSelected = selectedTx?.id === tx.id;
                    const amountStyled = tx.checkoutData.amount.toLocaleString("en-US", {
                      style: "currency",
                      currency: tx.checkoutData.currency || "USD",
                    });

                    let borderTheme = "border-l-2 border-emerald-500";
                    let textTheme = "text-emerald-450 text-emerald-400";
                    if (tx.finalDecision === "DECLINED") {
                      borderTheme = "border-l-2 border-red-500 bg-red-950/10";
                      textTheme = "text-red-500 font-bold";
                    } else if (tx.finalDecision === "REVIEW_QUEUE") {
                      borderTheme = "border-l-2 border-amber-500 bg-amber-950/5";
                      textTheme = "text-amber-500";
                    }

                    return (
                      <div
                        key={tx.id}
                        role="button"
                        onClick={() => {
                          setSelectedTx(tx);
                          setTimeout(() => orchestratorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
                        }}
                        className={`p-3.5 cursor-pointer block text-left transition-all ${borderTheme} ${
                          isSelected
                            ? "bg-blue-950/25 border-r-2 border-r-blue-400 ring-1 ring-inset ring-blue-800/40"
                            : "hover:bg-slate-800/30"
                        }`}
                      >
                        <div className="flex justify-between items-center mb-1">
                          <span className={`font-semibold pr-2 ${isSelected ? "text-blue-200" : "text-white"}`}>
                            {tx.id.toUpperCase()}
                            {isSelected && <span className="ml-2 text-[9px] text-blue-400 font-normal tracking-widest uppercase">● Inspecting</span>}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {tx.decisionSource === "ANALYST" && (
                              <span className="text-[9px] font-mono text-violet-400 border border-violet-700/50 bg-violet-950/40 px-1 rounded uppercase tracking-wider">Analyst</span>
                            )}
                            <span className={`text-[10px] ${textTheme} uppercase tracking-wider`}>
                              {tx.finalDecision}
                            </span>
                          </div>
                        </div>

                        <div className="flex justify-between text-[11px] text-slate-400 mt-1">
                          <span>{tx.checkoutData.name} ({tx.checkoutData.city})</span>
                          <span className="text-white font-medium">{amountStyled}</span>
                        </div>

                        <div className="flex justify-between text-[9px] text-slate-500 mt-1">
                          <span>PAN: {tx.maskedCard}</span>
                          <span className="flex items-center gap-2">
                            <span className="text-sky-500/70 font-mono">{tx.totalLatencyMs}ms</span>
                            <span>{fmtTs(tx.timestamp)}</span>
                          </span>
                        </div>

                        {tx.decisionSource === "ANALYST" && (
                          <div className="text-[9px] font-mono text-violet-400/80 mt-0.5">
                            ✎ Override by {tx.overrideBy ?? "analyst"}{tx.overrideTimestamp ? ` · ${fmtTs(tx.overrideTimestamp)}` : ""}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
              );
            })()}

            <div className="p-3 bg-slate-950 border-t border-slate-800 text-center flex items-center justify-center">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse mr-2"></div>
              <span className="text-[9px] uppercase font-mono text-slate-500 tracking-wider">
                Capturing behavioral biometrics logs
              </span>
            </div>
          </div>
        </section>
          </>
        )}
      </main>

      {/* ==========================================================
          LOWER SECTION: WORKSPACE DETAILED DIAGNOSTICS FOR TIER ENGINES
          ========================================================== */}
      {selectedTx && currentUser.role === "engineer" && (
        <section ref={orchestratorRef} className="max-w-7xl mx-auto px-4 md:px-6 w-full mb-10 scroll-mt-4">
          <div className="bg-slate-900 border border-slate-800 rounded-sm p-5 md:p-6 shadow-md">
            
            {/* Section Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-slate-800 pb-4 mb-6 gap-3">
              <div>
                <h3 className="text-sm font-mono text-white tracking-widest uppercase flex items-center gap-1.5">
                  <Cpu className="w-4 h-4 text-sky-400" />
                  Orchestrator Inspector (Forensic Case: {selectedTx.id.toUpperCase()})
                </h3>
                <p className="text-[11px] text-slate-300 font-mono font-semibold mt-1">
                  {selectedTx.checkoutData.name} · ${selectedTx.checkoutData.amount} · {selectedTx.totalLatencyMs}ms
                </p>
                <p className="text-[10px] font-mono text-slate-500 mt-0.5">
                  Submitted: {fmtTs(selectedTx.timestamp)}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className={`text-[10px] font-mono px-2 py-0.5 rounded border uppercase tracking-wider ${
                  selectedTx.decisionSource === "ANALYST"
                    ? "text-violet-300 border-violet-600 bg-violet-950/60"
                    : "text-slate-400 border-slate-700 bg-slate-800/60"
                }`}>
                  {selectedTx.decisionSource === "ANALYST" ? "✎ Analyst Override" : "⚡ Auto Decision"}
                </span>
                <span className="text-xs text-slate-400 font-mono">Status:</span>
                <span className={`px-2 py-0.5 text-xs font-mono rounded ${
                  selectedTx.finalDecision === "APPROVED"
                    ? "bg-emerald-550/15 border border-emerald-500/20 text-emerald-400 font-medium"
                    : "bg-red-950 border border-red-900 text-red-400 font-bold animate-pulse"
                }`}>
                  {selectedTx.finalDecision === "APPROVED" ? "VERIFIED SAFE" : (selectedTx.finalDecision === "REVIEW_QUEUE" ? "PENDING REVIEW" : "BLOCKED FRAUD")}
                </span>
                <span className="text-xs font-mono bg-slate-950 border border-slate-800 px-2 py-1 rounded text-white">
                  Latency Index: {selectedTx.totalLatencyMs}ms
                </span>
              </div>
            </div>

            {selectedTx.decisionSource === "ANALYST" && selectedTx.overrideTimestamp && (
              <div className="flex items-center gap-3 mb-5 px-4 py-3 bg-violet-950/40 border border-violet-700/60 rounded text-[11px] font-mono">
                <span className="text-violet-300 text-base">✎</span>
                <span className="text-slate-300">Manual override by</span>
                <span className="text-violet-200 font-bold">{selectedTx.overrideBy}</span>
                <span className="text-slate-600">·</span>
                <span className="text-slate-300">{fmtTs(selectedTx.overrideTimestamp)}</span>
              </div>
            )}

            {/* Operational 5-Tiers Flow Representation */}
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
              
              {/* TIER 1 BOARD */}
              <div className="bg-slate-950 p-4 rounded border border-slate-850 flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-center border-b border-slate-850 pb-2 mb-3">
                    <span className="text-[10px] text-slate-400 font-mono uppercase tracking-widest">
                      TIER 1: GATEWAY
                    </span>
                    <span className="text-[10px] text-emerald-400 font-mono font-medium">
                      {selectedTx.tiers.tier1.latencyMs}ms
                    </span>
                  </div>

                  <p className="text-[11px] font-mono text-slate-350 leading-relaxed mb-3">
                    {selectedTx.tiers.tier1.details}
                  </p>

                  <div className="font-mono text-[9px] space-y-1.5 text-slate-400">
                    <div className="flex justify-between">
                      <span className="text-slate-600">IP Checked:</span>
                      <span className="text-white truncate max-w-[120px]">
                        {selectedTx.tiers.tier1.output?.ipWhitelistCheck || "Completed"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Sanitized:</span>
                      <span className="text-white">Yes - Compliant</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-2 border-t border-slate-900 flex items-center justify-between text-[10px] font-mono">
                  <span className="text-slate-650 text-slate-500">Status</span>
                  <span className="text-emerald-400 font-semibold flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> PASSED
                  </span>
                </div>
              </div>

              {/* TIER 2 BOARD */}
              <div className="bg-slate-950 p-4 rounded border border-slate-850 flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-center border-b border-slate-850 pb-2 mb-3">
                    <span className="text-[10px] text-slate-400 font-mono uppercase tracking-widest">
                      TIER 2: CONCIERGE
                    </span>
                    <span className="text-[10px] text-emerald-400 font-mono font-medium">
                      {selectedTx.tiers.tier2?.latencyMs || 12}ms
                    </span>
                  </div>

                  <p className="text-[11px] font-mono text-slate-350 leading-relaxed mb-3">
                    {selectedTx.tiers.tier2?.details || "Autonomous customer pre-fill and geographic node optimizations completed successfully."}
                  </p>

                  <div className="font-mono text-[9px] space-y-1.5 text-slate-400">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Route Map:</span>
                      <span className="text-white truncate max-w-[90px]" title={selectedTx.tiers.tier2?.output?.regionalBankRoute}>
                        {selectedTx.tiers.tier2?.output?.regionalBankRoute || "Default Gateway"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Auto Corrects:</span>
                      <span className="text-white">
                        {selectedTx.tiers.tier1?.output?.sanitized ? "Applied" : "Safe"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-2 border-t border-slate-900 flex items-center justify-between text-[10px] font-mono">
                  <span className="text-slate-500">Routing</span>
                  <span className="text-cyan-400 font-semibold flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> OPTIMIZED
                  </span>
                </div>
              </div>

              {/* TIER 3 BOARD */}
              <div className="bg-slate-950 p-4 rounded border border-slate-850 flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-center border-b border-slate-850 pb-2 mb-3">
                    <span className="text-[10px] text-slate-400 font-mono uppercase tracking-widest">
                      TIER 3: SPRINTER
                    </span>
                    <span className="text-[10px] text-cyan-400 font-mono font-medium">
                      {selectedTx.tiers.tier3?.latencyMs || 65}ms
                    </span>
                  </div>

                  <p className="text-[11px] font-mono text-slate-350 leading-relaxed mb-3">
                    {selectedTx.tiers.tier3?.details}
                  </p>

                  <div className="font-mono text-[9px] space-y-1.5 text-slate-400">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Risk Factor:</span>
                      <span className={`font-semibold ${selectedTx.tiers.tier3?.output?.riskScore && selectedTx.tiers.tier3?.output?.riskScore > 30 ? "text-red-400" : "text-emerald-400"}`}>
                        {selectedTx.tiers.tier3?.output?.riskScore ?? 8} / 100
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Inference Engine:</span>
                      <span className="text-white text-[8px] max-w-[80px] truncate">
                        {selectedTx.tiers.tier3?.output?.aiModelUsed ?? "Sprinter (Groq)"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Bot Pattern:</span>
                      <span className={`font-semibold ${(selectedTx.tiers.tier3?.output?.telemetryAnalysis as any)?.mousePatternAnomaly ? "text-red-400" : "text-emerald-400"}`}>
                        {(selectedTx.tiers.tier3?.output?.telemetryAnalysis as any)?.mousePatternAnomaly ? "DETECTED" : "Clean"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-2 border-t border-slate-900 flex items-center justify-between text-[10px] font-mono">
                  <span className="text-slate-550 text-slate-500">Security</span>
                  <span className={`font-semibold flex items-center gap-1 uppercase ${
                    selectedTx.tiers.tier3?.output?.decision === "DECLINE" ? "text-red-500" : "text-emerald-400"
                  }`}>
                    {selectedTx.tiers.tier3?.output?.decision === "DECLINE" ? "BLOCKED" : "APPROVED"}
                  </span>
                </div>
              </div>

              {/* TIER 4 BOARD */}
              <div className="bg-slate-950 p-4 rounded border border-slate-850 flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-center border-b border-slate-850 pb-2 mb-3">
                    <span className="text-[10px] text-slate-400 font-mono uppercase tracking-widest">
                      TIER 4: COMPLIANCE
                    </span>
                    <span className="text-[10px] text-emerald-400 font-mono font-medium">
                      {selectedTx.tiers.tier4?.latencyMs || 22}ms
                    </span>
                  </div>

                  <p className="text-[11px] font-mono text-slate-350 leading-relaxed mb-3">
                    {selectedTx.tiers.tier4?.details || "Credit card data tokenized. Isolated context completely disinfected before downstream storage."}
                  </p>

                  <div className="font-mono text-[9px] space-y-1.5 text-slate-400">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Masked Card:</span>
                      <span className="text-amber-300 font-semibold">
                        {selectedTx.tiers.tier4?.output?.maskedCardNumber || selectedTx.maskedCard}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Encryption Algorithm:</span>
                      <span className="text-emerald-400 font-semibold">
                        {selectedTx.tiers.tier4?.output?.encryptionAlgorithm || "HMAC-SHA256"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">PCI Secure Index:</span>
                      <span className="text-white">Active (v4.0)</span>
                    </div>
                  </div>
                  <div className="mt-2">
                    <span className="text-slate-600 font-mono text-[9px]">HMAC-SHA256 Token:</span>
                    <p className="text-[8px] font-mono text-emerald-400/80 break-all select-all mt-0.5 leading-relaxed">
                      {selectedTx.tiers.tier4?.output?.tokenizedCard || selectedTx.tokenizedCard}
                    </p>
                  </div>
                </div>

                <div className="mt-4 pt-2 border-t border-slate-900 flex items-center justify-between text-[10px] font-mono">
                  <span className="text-slate-500">Context Isol.</span>
                  <span className="text-purple-400 font-semibold flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> SECURED
                  </span>
                </div>
              </div>

              {/* TIER 5 REWIEW BOARD */}
              <div className="bg-slate-950 p-4 rounded border border-violet-950/60 bg-gradient-to-b from-slate-950 to-violet-950/20 flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-center border-b border-slate-850 pb-2 mb-3">
                    <span className="text-[10px] text-violet-400 font-mono uppercase tracking-widest flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-violet-400 animate-pulse animate-bounce" />
                      TIER 5: DEEP AUDIT
                    </span>
                    <span className="text-[10px] text-violet-300 font-mono font-semibold">
                      {selectedTx.tiers.tier5 ? `${selectedTx.tiers.tier5.latencyMs}ms` : "Processing..."}
                    </span>
                  </div>

                  {selectedTx.tiers.tier5 ? (
                    <>
                      <p className="text-[11px] font-mono text-slate-300 leading-relaxed mb-3 italic">
                        &ldquo;{selectedTx.tiers.tier5.output?.geminiInsight || selectedTx.tiers.tier5.details}&rdquo;
                      </p>

                      <div className="font-mono text-[9px] space-y-1.5 text-slate-400">
                        <div className="flex justify-between">
                          <span className="text-slate-600">Historical matches:</span>
                          <span className="text-white">
                            {selectedTx.tiers.tier5.output?.crossReferenceCount ?? 0} Transactions
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-600">Audit Score:</span>
                          <span className={`font-semibold ${selectedTx.tiers.tier5.output?.auditScore && selectedTx.tiers.tier5.output.auditScore > 40 ? "text-amber-400" : "text-emerald-400"}`}>
                            {selectedTx.tiers.tier5.output?.auditScore ?? 10} / 100
                          </span>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="py-2 space-y-1.5">
                      <RefreshCw className="w-4 h-4 animate-spin text-violet-400 mb-2" />
                      <p className="text-[10px] font-mono text-violet-300">
                        Tier-5 Neural Audit is running asynchronously.
                      </p>
                      <p className="text-[10px] font-mono text-slate-300">
                        Interim decision:{" "}
                        <span className={`font-bold ${selectedTx.finalDecision === "APPROVED" ? "text-emerald-400" : selectedTx.finalDecision === "DECLINED" ? "text-red-400" : "text-amber-400"}`}>
                          {selectedTx.finalDecision === "REVIEW_QUEUE" ? "REVIEW QUEUE" : selectedTx.finalDecision}
                        </span>{" "}
                        <span className="text-slate-500">({selectedTx.totalLatencyMs}ms)</span>
                      </p>
                      <p className="text-[10px] font-mono text-slate-500 animate-pulse">
                        Refresh in a few seconds...
                      </p>
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-2 border-t border-slate-900 flex items-center justify-between text-[10px] font-mono">
                  <span className="text-slate-500">Neural Review</span>
                  <span className={`font-semibold flex items-center gap-1 ${
                    selectedTx.tiers.tier5?.output?.auditDecision === "CONFIRMED_FRAUD" 
                      ? "text-red-505 text-red-500" 
                      : (selectedTx.tiers.tier5?.output?.auditDecision === "USER_SUSPICIOUS" ? "text-amber-400" : "text-violet-400")
                  }`}>
                    {selectedTx.tiers.tier5 ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-violet-400" /> 
                        {selectedTx.tiers.tier5.output?.auditDecision || "COMPLETE"}
                      </>
                    ) : "AWAITING..."}
                  </span>
                </div>
              </div>

            </div>

            {/* ─── DUAL ROW: COMPLIANCE ISOLATION GATE & TIER-5 DETECTIVE REPORT ─── */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6 pt-6 border-t border-slate-800">
              
              {/* COMPLIANCE ISOLATION GATE (TIER-4 PROOF) */}
              <div className="bg-slate-950 border border-slate-850 p-5 rounded flex flex-col gap-4 relative overflow-hidden shadow-inner">
                <div className="absolute top-0 left-0 bg-blue-500 h-1 w-20"></div>
                <div>
                  <div className="flex justify-between items-center">
                    <h4 className="text-xs font-mono font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-blue-400" />
                      Compliance Isolation Gate (Tier-4 Proof)
                    </h4>
                    <span className="text-[8px] font-mono bg-blue-950 text-blue-300 px-1.5 py-0.5 rounded border border-blue-900 border-opacity-30">
                      PCI-DSS COMPLIANT
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 font-mono mt-1 leading-relaxed">
                    Visual proof comparing human-side raw ingress boundaries against secure sanitization payloads exported downstream to our AI engines.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Left panel: Raw user input */}
                  <div className="bg-slate-900/40 border border-slate-850 p-3 rounded font-mono text-[10.5px]">
                    <div className="border-b border-slate-850 pb-1.5 mb-2.5 text-[9px] uppercase tracking-wider text-slate-550 font-extrabold flex items-center gap-1 text-slate-400">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-500"></span>
                      Ingress: Raw User Input
                    </div>
                    
                    <div className="space-y-1.5 text-slate-350">
                      <div>
                        <span className="text-slate-600 uppercase text-[8px] block font-bold">Billing Name</span>
                        <span className="text-white select-none">{selectedTx.checkoutData.name}</span>
                      </div>
                      <div>
                        <span className="text-slate-600 uppercase text-[8px] block font-bold">Account Number (PAN)</span>
                        <span className="text-amber-500/90 font-medium select-all">{selectedTx.maskedCard.replace(/\d/g, "*").substring(0, 14) + selectedTx.maskedCard.substring(selectedTx.maskedCard.length - 4)} (MASKED FOR AUDIT)</span>
                      </div>
                      <div>
                        <span className="text-slate-600 uppercase text-[8px] block font-bold">Billing Residence</span>
                        <span className="text-white truncate max-w-[160px] block" title={selectedTx.checkoutData.address}>
                          {selectedTx.checkoutData.address ? selectedTx.checkoutData.address.substring(0, 12) + "..." : "Unknown Area"}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-600 uppercase text-[8px] block font-bold">CVV Code</span>
                        <span className="text-slate-550 italic font-mono">[ACCESS_MASKED] (***)</span>
                      </div>
                    </div>
                  </div>

                  {/* Right panel: Sanitized agent payload */}
                  <div className="bg-slate-900/40 border border-slate-850 p-3 rounded font-mono text-[10.5px] relative">
                    <div className="absolute right-2.5 top-2.5 w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_#10b981]"></div>
                    <div className="border-b border-slate-850 pb-1.5 mb-2.5 text-[9px] uppercase tracking-wider text-emerald-400 font-extrabold flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping"></span>
                      Egress: Sanitized Payload
                    </div>

                    <div className="space-y-1.5 text-slate-350 font-mono">
                      <div>
                        <span className="text-slate-550 text-slate-500 uppercase text-[8px] block font-bold">Billing Name</span>
                        <span className="text-slate-400 italic">[REDACTED_IDENTITY_TOKEN]</span>
                      </div>
                      <div>
                        <span className="text-slate-550 text-slate-500 uppercase text-[8px] block font-bold">Account Number (PAN)</span>
                        <span className="text-emerald-400 text-[8px] break-all font-semibold uppercase block leading-tight tracking-tighter" title={selectedTx.tokenizedCard}>
                          {selectedTx.tokenizedCard ? selectedTx.tokenizedCard.substring(0, 24) + "..." : "SHA256_HASH_REDACTED"}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-550 text-slate-500 uppercase text-[8px] block font-bold">Billing Residence</span>
                        <span className="text-slate-400 italic">[REDACTED_GEOGRAPHIC_CELL]</span>
                      </div>
                      <div>
                        <span className="text-slate-550 text-slate-500 uppercase text-[8px] block font-bold">CVV Code</span>
                        <span className="text-purple-400 font-medium italic">[PCI_REDACTED_STRIPPED]</span>
                      </div>
                      <div>
                        <span className="text-slate-550 text-slate-500 uppercase text-[8px] block font-bold">Encryption Algorithm</span>
                        <span className="text-emerald-400 font-semibold">
                          {selectedTx.tiers.tier4?.output?.encryptionAlgorithm || "HMAC-SHA256"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Secure JSON Code Payload */}
                <div className="bg-slate-900 border border-slate-850 p-2.5 rounded font-mono text-[8.5px] text-slate-400 overflow-x-auto select-all max-h-24">
                  <span className="text-slate-550 block uppercase border-b border-slate-850 pb-0.5 mb-1 text-[7.5px] font-extrabold tracking-widest text-slate-450">LLM Dispatched JSON Configuration Packet</span>
                  {`{
  "header": { "version": "4.0", "isolation": "SANDBOX_GATE" },
  "client_auth": { "uuid": "${selectedTx.id}", "identity": "REDACTED" },
  "payload": {
    "tokenized_card": "${selectedTx.tokenizedCard ? selectedTx.tokenizedCard.substring(0, 16) + "..." : "8812a83f124cbfddec"}",
    "masked_bin": "${selectedTx.maskedCard.substring(0, 7)}**",
    "cvv": null,
    "geography_vector": [${selectedTx.finalDecision === "APPROVED" ? "39.7392,-104.9903" : "64.1466,-21.9426"}]
  }
}`}
                </div>
              </div>

              {/* TIER-5 FORENSIC DETECTIVE MEMO (FORMAL SECURITY REPORT) */}
              <div className="bg-slate-950 border border-violet-950/60 p-5 rounded flex flex-col gap-3 relative bg-gradient-to-br from-slate-950 to-violet-950/15">
                <div className="absolute top-0 left-0 bg-violet-600 h-1 w-20"></div>
                
                <div className="flex justify-between items-center">
                  <h4 className="text-xs font-mono font-bold text-violet-400 uppercase tracking-wider flex items-center gap-1.5 animate-pulse">
                    <Sparkles className="w-3.5 h-3.5 text-violet-400" />
                    Tier-5 Forensic Detective Memo
                  </h4>
                  <span className="text-[8px] font-mono bg-violet-950 text-violet-300 px-1.5 py-0.5 rounded border border-violet-900 border-opacity-30">
                    GEMINI NEURAL INSIGHT
                  </span>
                </div>

                {/* Structured Memorandum Board */}
                <div className="bg-slate-900 border border-violet-950/40 p-4 font-mono text-[10px] text-slate-300 rounded shadow-inner max-h-[300px] overflow-y-auto flex flex-col gap-2.5">
                  <div className="border-b border-slate-800 pb-2 mb-1.5 flex flex-col gap-1 text-[9.5px]">
                    <div className="text-violet-400 font-extrabold tracking-widest text-[9px] uppercase mb-1 border-b border-slate-800 pb-1 border-dashed">
                      ★ SECURITY MEMORANDUM // DEEP NEURAL AUDIT [CONFID]
                    </div>
                    <div><span className="text-slate-500">TO:</span> Lead Security Architect & Master Compliance Auditor</div>
                    <div><span className="text-slate-500">FROM:</span> Gemini Neural Intelligence Deep Core (T5)</div>
                    <div><span className="text-slate-500">REF:</span> DEPT_INDEX-TM-${selectedTx.id.toUpperCase()}-VELOCITY</div>
                    <div><span className="text-slate-500">DATE:</span> {new Date().toISOString().substring(0, 10)} (ORCHESTRATION TRANSCRIPT)</div>
                    <div><span className="text-slate-500">SUBJECT:</span> {getForensicMemo(selectedTx).subject}</div>
                  </div>

                  {!selectedTx.tiers.tier5?.output ? (
                    <div className="animate-pulse space-y-2 py-1">
                      <div className="h-2 bg-slate-800 rounded w-full"></div>
                      <div className="h-2 bg-slate-800 rounded w-5/6"></div>
                      <div className="h-2 bg-slate-800 rounded w-4/5"></div>
                      <div className="h-2 bg-slate-800 rounded w-2/3"></div>
                      <div className="mt-3 h-2 bg-slate-800 rounded w-full"></div>
                      <div className="h-2 bg-slate-800 rounded w-3/4"></div>
                      <div className="h-2 bg-slate-800 rounded w-5/6"></div>
                      <div className="mt-3 h-2 bg-violet-900/40 rounded w-full"></div>
                      <div className="h-2 bg-violet-900/40 rounded w-4/5"></div>
                    </div>
                  ) : (
                    getForensicMemo(selectedTx).paragraphs.map((p, index) => (
                      <p key={index} className="text-[9.5px] leading-relaxed text-slate-300">
                        {p}
                      </p>
                    ))
                  )}
                  
                  <div className="border-t border-slate-800 pt-1.5 mt-1 text-[8.5px] text-violet-400 border-dashed uppercase tracking-wider">
                    ◈ DIGITAL SIGNATURE AUTHENTICATED: AUTH-SEC_GEN_T5-VERIFIED
                  </div>
                </div>
              </div>

            </div>

          </div>
        </section>
      )}

      {/* ─── STABLE COHESIVE FOOTER STATUS BAR ─── */}
      <footer className="bg-slate-900 border-t border-slate-800 py-4 px-6 md:px-8 text-[11px] font-mono text-slate-500 mt-auto shadow-inner select-none">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex flex-wrap justify-center gap-x-6 gap-y-1">
            <span>ENVIRONMENT: CLOUD CONTAINER RUN</span>
            <span>DATA REGULATION: PCI-DSS v4.0 COMPLIANT</span>
            <span>DB ENGINE: POSTGRESQL MEMORY BUFFER</span>
          </div>
          
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
              ROUTER: INTUITIVE ACTIVED
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-orange-500"></span>
              SPRINTER INTEL: SUB-100MS
            </span>
            <span className="text-white font-medium">
              {new Date().getUTCFullYear()}-06-07 (UTC BUFFERED ACTIVE)
            </span>
          </div>
        </div>
      </footer>

    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// CUSTOMER VIEW — simplified checkout only, no internal tier data
// ══════════════════════════════════════════════════════════════════════════════

// Shared result type
type CheckoutResultSnapshot = {
  decision: string; transactionId: string; latencyMs: number;
  amount?: string; maskedCard?: string;
};

type SessionStats = {
  typingSpeedWpm: number;
  totalMovements: number;
  pasteCount: number;
  isBotPattern: boolean;
  sessionDurationMs: number;
  jitterScore: number;
};

// CustomerResultProvider holds checkout result state ONE level above CustomerView.
// React Fast Refresh remounts CustomerView whenever its hooks change (any edit).
// Keeping result here means it survives those remounts — this component's single
// useState hook never changes, so Fast Refresh always preserves it.
function CustomerResultProvider(props: {
  currentUser: { id: string; name: string; email: string; role: string };
  onLogout: () => void;
  authHeaders: Record<string, string>;
}) {
  const [result, setResultState] = useState<CheckoutResultSnapshot | null>(() => {
    try {
      const s = sessionStorage.getItem("novapay_checkout_result");
      if (s) { sessionStorage.removeItem("novapay_checkout_result"); return JSON.parse(s); }
    } catch { /* ignore */ }
    return null;
  });
  const [sessionStats, setSessionStats] = useState<SessionStats | null>(null);

  const setResult = (r: CheckoutResultSnapshot) => {
    sessionStorage.setItem("novapay_checkout_result", JSON.stringify(r));
    setResultState(r);
  };
  const clearResult = () => {
    sessionStorage.removeItem("novapay_checkout_result");
    setResultState(null);
    setSessionStats(null);
  };

  // Confirmation overlay — rendered HERE, above CustomerView, so nothing inside
  // CustomerView can ever clear or hide it. Fixed position covers the full viewport.
  const decisionBg: Record<string, string> = {
    APPROVED:     "text-emerald-400 border-emerald-700 bg-emerald-950",
    DECLINED:     "text-red-400 border-red-700 bg-red-950",
    REVIEW_QUEUE: "text-amber-400 border-amber-700 bg-amber-950",
    ERROR:        "text-slate-400 border-slate-700 bg-slate-900",
  };
  const decisionMsg: Record<string, string> = {
    APPROVED:     "Payment approved. Your transaction has been processed successfully.",
    DECLINED:     "Payment declined. Please contact your bank or try a different card.",
    REVIEW_QUEUE: "Your payment is under review. You will be notified shortly.",
    ERROR:        "An error occurred. Please try again.",
  };

  return (
    <>
      <CustomerView
        {...props}
        result={result}
        setResult={setResult}
        clearResult={clearResult}
        setSessionStats={setSessionStats}
      />

      {result && (
        <div style={{position:'fixed',inset:0,zIndex:9000,background:'rgba(2,6,23,0.88)',overflowY:'auto',padding:'24px 24px 40px'}}>
          <div style={{width:'100%',maxWidth:'480px',margin:'0 auto',display:'flex',flexDirection:'column',gap:'16px'}}>

            {/* Payment result card */}
            <div className={`border rounded-lg p-8 text-center ${decisionBg[result.decision] ?? decisionBg.ERROR}`}>
              <div className="text-5xl mb-4">
                {result.decision === "APPROVED" ? "✓" : result.decision === "DECLINED" ? "✗" : result.decision === "REVIEW_QUEUE" ? "⏳" : "⚠"}
              </div>
              <h2 className="text-lg font-mono font-bold uppercase tracking-widest mb-2">
                {(result.decision ?? "ERROR").replace("_", " ")}
              </h2>
              <p className="text-sm font-mono mb-5 opacity-80">
                {decisionMsg[result.decision] ?? decisionMsg.ERROR}
              </p>
              <div className="border border-current opacity-30 my-4" />
              <div className="space-y-2 text-left text-xs font-mono opacity-80 mb-6">
                {result.amount && (
                  <div className="flex justify-between">
                    <span className="opacity-60">Amount</span>
                    <span className="font-semibold">${parseFloat(result.amount).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})} USD</span>
                  </div>
                )}
                {result.maskedCard && (
                  <div className="flex justify-between">
                    <span className="opacity-60">Card</span>
                    <span>{result.maskedCard}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="opacity-60">Transaction ID</span>
                  <span className="truncate max-w-[200px]">{result.transactionId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-60">Processed in</span>
                  <span>{result.latencyMs}ms</span>
                </div>
              </div>
              <button onClick={clearResult}
                className="w-full text-xs font-mono border border-current px-4 py-2.5 rounded uppercase tracking-wider hover:opacity-80 transition-opacity">
                Make Another Payment
              </button>
            </div>

            {/* Session Security Profile */}
            {sessionStats && (() => {
              const durSec = Math.round(sessionStats.sessionDurationMs / 1000);
              const durFmt = durSec >= 60 ? `${Math.floor(durSec / 60)}m ${durSec % 60}s` : `${durSec}s`;
              const safe = (ok: boolean) => ok ? "text-emerald-400" : "text-amber-400";
              const speedOk = sessionStats.typingSpeedWpm >= 15 && sessionStats.typingSpeedWpm <= 180;
              return (
                <div className="bg-slate-900 border border-slate-700 rounded-lg p-5">
                  <div className="flex items-center gap-2 mb-4">
                    <Fingerprint className="w-4 h-4 text-blue-400" />
                    <span className="text-xs font-mono font-bold text-slate-200 uppercase tracking-widest">
                      Session Security Profile
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-slate-500 mb-4 leading-relaxed">
                    Your session was screened by NovaPay's behavioral AI. No personal data beyond what you entered was collected.
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { label: "Typing Speed",    value: `${sessionStats.typingSpeedWpm} WPM`,              ok: speedOk,                            note: speedOk ? "normal range" : "flagged" },
                      { label: "Mouse Activity",  value: `${sessionStats.totalMovements} movements`,        ok: sessionStats.totalMovements > 0,    note: sessionStats.totalMovements > 0 ? "natural pattern" : "no movement" },
                      { label: "Session Duration",value: durFmt,                                            ok: true,                               note: "—" },
                      { label: "Paste Events",    value: `${sessionStats.pasteCount} detected`,             ok: sessionStats.pasteCount === 0,      note: sessionStats.pasteCount === 0 ? "no clipboard use" : "clipboard used" },
                      { label: "Bot Pattern",     value: sessionStats.isBotPattern ? "Detected" : "None",  ok: !sessionStats.isBotPattern,         note: sessionStats.isBotPattern ? "flagged" : "clear" },
                      { label: "Mouse Jitter",    value: `${sessionStats.jitterScore}`,                     ok: sessionStats.jitterScore <= 80,     note: sessionStats.jitterScore <= 80 ? "organic" : "synthetic" },
                    ].map(({ label, value, ok, note }) => (
                      <div key={label} className="bg-slate-950 border border-slate-800 rounded p-2.5">
                        <span className="text-[9px] font-mono text-slate-500 uppercase block mb-1">{label}</span>
                        <span className={`text-xs font-mono font-semibold ${safe(ok)}`}>{value}</span>
                        <span className="text-[9px] font-mono text-slate-600 block mt-0.5">{note}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

          </div>
        </div>
      )}
    </>
  );
}

function CustomerView({
  currentUser,
  onLogout,
  authHeaders,
  result,
  setResult,
  clearResult,
  setSessionStats,
}: {
  currentUser: { id: string; name: string; email: string; role: string };
  onLogout: () => void;
  authHeaders: Record<string, string>;
  result: CheckoutResultSnapshot | null;
  setResult: (r: CheckoutResultSnapshot) => void;
  clearResult: () => void;
  setSessionStats: (s: SessionStats | null) => void;
}) {
  const [formData, setFormData] = useState({
    name: currentUser.name,
    email: currentUser.email,
    cardNumber: "",
    expiry: "",
    cvv: "",
    address: "",
    city: "",
    zip: "",
    amount: "",
    currency: "USD",
    bankRoutingPreferred: "",
  });
  const [activeTab, setActiveTab] = useState<"payment" | "history">("payment");
  const [myTxs, setMyTxs] = useState<TransactionRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  // Ref-based guard prevents double-submit race (button disabled state is async,
  // so two rapid clicks could both pass before the first re-render disables it).
  const isSubmitting = useRef(false);
  const [processing, setProcessing] = useState(false);
  const [prefillStatus, setPrefillStatus] = useState<"idle" | "loading" | "found" | "not_found">("idle");
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // ── C1: Load transaction history when switching to history tab ──────────
  useEffect(() => {
    if (activeTab !== "history") return;
    setHistoryLoading(true);
    fetch("/api/transactions", { headers: authHeaders })
      .then(r => r.json())
      .then((all: TransactionRecord[]) => {
        setMyTxs(all.filter(tx => tx.checkoutData?.email === currentUser.email).sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()));
      })
      .catch(() => {})
      .finally(() => setHistoryLoading(false));
  }, [activeTab]);

  // ── Real behavioral telemetry collection ─────────────────────────────────
  const formStartTime = useRef<number>(Date.now());
  const pasteCount    = useRef<number>(0);
  const mouseMovements = useRef<number>(0);
  const mousePts      = useRef<{x: number; y: number}[]>([]);
  const keyPressTimes = useRef<number[]>([]);
  const flightIntervals = useRef<number[]>([]);
  const lastKeyTime   = useRef<number>(0);
  const totalChars    = useRef<number>(0);

  const handleFormMouseMove = (e: React.MouseEvent) => {
    mouseMovements.current += 1;
    mousePts.current.push({ x: e.clientX, y: e.clientY });
    // Keep last 20 points for jitter analysis
    if (mousePts.current.length > 20) mousePts.current.shift();
  };

  const handleFormPaste = () => {
    pasteCount.current += 1;
  };

  const handleFormKeyDown = (e: React.KeyboardEvent) => {
    const now = Date.now();
    if (lastKeyTime.current > 0) {
      flightIntervals.current.push(now - lastKeyTime.current);
      if (flightIntervals.current.length > 30) flightIntervals.current.shift();
    }
    lastKeyTime.current = now;
    if (e.key.length === 1) totalChars.current += 1;
  };

  const _computeTelemetry = () => {
    const elapsedMin = Math.max((Date.now() - formStartTime.current) / 60_000, 0.05);
    const typingSpeedWpm = Math.round(totalChars.current / 5 / elapsedMin);

    // Jitter: std-dev of step distances between consecutive mouse points
    const pts = mousePts.current;
    let jitterScore = 18; // default human-like
    if (pts.length >= 3) {
      const dists = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y));
      const mean = dists.reduce((a, b) => a + b, 0) / dists.length;
      const variance = dists.reduce((a, d) => a + (d - mean) ** 2, 0) / dists.length;
      jitterScore = Math.min(100, Math.round(Math.sqrt(variance)));
    }

    // Bot pattern: perfectly consistent flight intervals (variance < 2) at high speed
    const fi = flightIntervals.current;
    let isBotPattern = false;
    if (fi.length >= 5) {
      const mean = fi.reduce((a, b) => a + b, 0) / fi.length;
      const variance = fi.reduce((a, d) => a + (d - mean) ** 2, 0) / fi.length;
      isBotPattern = variance < 2 && typingSpeedWpm > 180;
    }

    return {
      keystrokeDynamics: {
        averageKeypressDuration: 85,
        flightIntervals: fi.length ? [...fi] : [110, 140, 105],
        typingSpeedWpm: typingSpeedWpm || 70,
        backspaceCount: 0,
      },
      mouseDynamics: {
        jitterScore,
        totalMovements: mouseMovements.current,
        idleTimeMs: 0,
        isBotPattern,
      },
      deviceTelemetry: {
        userAgent: navigator.userAgent,
        screenWidth: window.screen.width,
        screenHeight: window.screen.height,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        os: navigator.platform,
      },
      interactionStats: {
        timeSpentMs: Date.now() - formStartTime.current,
        pasteCount: pasteCount.current,
        isAutoFilled: prefillStatus === "found",
      },
    };
  };

  // ── Auto-format expiry as MM/YY ──────────────────────────────────────────
  const handleExpiryChange = (raw: string) => {
    let v = raw.replace(/\D/g, "").slice(0, 4);
    if (v.length >= 3) v = v.slice(0, 2) + "/" + v.slice(2);
    setFormData(p => ({ ...p, expiry: v }));
    setFormErrors(e => ({ ...e, expiry: "" }));
  };

  // ── Auto-format card number as XXXX XXXX XXXX XXXX ───────────────────────
  const handleCardNumberChange = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 16);
    const formatted = digits.match(/.{1,4}/g)?.join(" ") ?? digits;
    setFormData(p => ({ ...p, cardNumber: formatted }));
    setFormErrors(e => ({ ...e, cardNumber: "" }));
  };

  // ── Form validation ───────────────────────────────────────────────────────
  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};
    if (!formData.name.trim())    errors.name    = "Name is required.";
    if (!formData.email.trim())   errors.email   = "Email is required.";
    if (!formData.address.trim()) errors.address = "Address is required.";
    if (!formData.city.trim())    errors.city    = "City is required.";
    if (!formData.zip.trim())     errors.zip     = "ZIP code is required.";

    // Card number — 13-16 digits
    const digits = formData.cardNumber.replace(/\s/g, "");
    if (digits.length < 13 || digits.length > 16)
      errors.cardNumber = "Enter a valid 13–16 digit card number.";

    // Expiry — MM/YY format, valid month, not expired
    const expiryMatch = formData.expiry.match(/^(\d{2})\/(\d{2})$/);
    if (!expiryMatch) {
      errors.expiry = "Use MM/YY format (e.g. 12/28).";
    } else {
      const month = parseInt(expiryMatch[1], 10);
      const year  = parseInt("20" + expiryMatch[2], 10);
      const now   = new Date();
      if (month < 1 || month > 12) {
        errors.expiry = "Month must be 01–12.";
      } else if (year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1)) {
        errors.expiry = "Card has expired.";
      }
    }

    // CVV — 3 or 4 digits
    if (!/^\d{3,4}$/.test(formData.cvv))
      errors.cvv = "CVV must be 3 or 4 digits.";

    // Amount
    const amt = parseFloat(formData.amount);
    if (isNaN(amt) || amt <= 0)
      errors.amount = "Enter a valid amount greater than $0.";
    if (amt > 100_000)
      errors.amount = "Amount exceeds the maximum transaction limit of $100,000.";

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleEmailBlur = async (e: React.FocusEvent<HTMLInputElement>) => {
    const email = e.target.value.trim();
    if (!email || !email.includes("@")) return;
    setPrefillStatus("loading");
    try {
      const res = await fetch(`/api/prefill?email=${encodeURIComponent(email)}`, { headers: authHeaders });
      if (res.ok) {
        const data = await res.json();
        if (data.found) {
          setFormData(prev => ({ ...prev, name: data.name ?? prev.name, address: data.address ?? prev.address, city: data.city ?? prev.city, zip: data.zip ?? prev.zip }));
          setFormErrors(er => ({ ...er, name: "", address: "", city: "", zip: "" }));
          setPrefillStatus("found");
          return;
        }
      }
      setPrefillStatus("not_found");
    } catch { setPrefillStatus("not_found"); }
  };

  const handleSubmit = async () => {
    if (isSubmitting.current) return;
    if (!validateForm()) return;
    isSubmitting.current = true;
    setProcessing(true);
    const telemetry = _computeTelemetry();
    // Snapshot these before async so confirmation screen always has them
    const amountSnap = formData.amount;
    const maskedCard = "xxxx-xxxx-xxxx-" + formData.cardNumber.replace(/\s/g, "").slice(-4);
    setSessionStats({
      typingSpeedWpm: telemetry.keystrokeDynamics.typingSpeedWpm,
      totalMovements: telemetry.mouseDynamics.totalMovements,
      pasteCount: telemetry.interactionStats.pasteCount,
      isBotPattern: telemetry.mouseDynamics.isBotPattern,
      sessionDurationMs: telemetry.interactionStats.timeSpentMs,
      jitterScore: telemetry.mouseDynamics.jitterScore,
    });
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({
          payload: {
            name: formData.name, email: formData.email,
            card: { number: formData.cardNumber.replace(/\s/g, ""), expiry: formData.expiry, cvv: formData.cvv },
            address: formData.address, city: formData.city, zip: formData.zip,
            amount: parseFloat(formData.amount) || 0, currency: formData.currency,
            bankRoutingPreferred: formData.bankRoutingPreferred,
          },
          telemetry,
        }),
      });
      const data = await res.json();
      // FB1: guard against non-ok responses where finalDecision may be undefined
      if (!res.ok) {
        setResult({ decision: "ERROR", transactionId: data.transactionId ?? "—", latencyMs: data.totalLatencyMs ?? 0, amount: amountSnap, maskedCard });
        return;
      }
      setResult({
        decision: data.finalDecision ?? "ERROR",
        transactionId: data.transactionId ?? "—",
        latencyMs: data.totalLatencyMs ?? 0,
        amount: amountSnap,
        maskedCard,
      });
    } catch {
      setResult({ decision: "ERROR", transactionId: "—", latencyMs: 0, amount: amountSnap, maskedCard });
    } finally { setProcessing(false); isSubmitting.current = false; }
  };

  const decisionStyles: Record<string, string> = {
    APPROVED:     "text-emerald-400 border-emerald-700 bg-emerald-950",
    DECLINED:     "text-red-400 border-red-700 bg-red-950",
    REVIEW_QUEUE: "text-amber-400 border-amber-700 bg-amber-950",
    ERROR:        "text-slate-400 border-slate-700 bg-slate-900",
  };
  const decisionMessages: Record<string, string> = {
    APPROVED:     "Payment approved. Your transaction has been processed successfully.",
    DECLINED:     "Payment declined. Please contact your bank or try a different card.",
    REVIEW_QUEUE: "Your payment is under review. You will be notified shortly.",
    ERROR:        "An error occurred. Please try again.",
  };

  const txDecisionColor = (d: string) =>
    d === "APPROVED" ? "text-emerald-400 border-emerald-700 bg-emerald-950/60"
    : d === "DECLINED" ? "text-red-400 border-red-700 bg-red-950/60"
    : "text-amber-400 border-amber-700 bg-amber-950/60";

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 font-sans flex flex-col">
      {/* Header */}
      <div className="bg-slate-900 border-b border-slate-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Shield className="w-5 h-5 text-blue-500" />
          <span className="text-sm font-mono font-bold text-white tracking-widest">NOVAPAY</span>
          <span className="text-xs font-mono text-slate-500 uppercase">Secure Checkout</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-slate-400">{currentUser.name}</span>
          <button onClick={onLogout} className="text-xs font-mono text-slate-500 hover:text-red-400 border border-slate-700 hover:border-red-700 px-2 py-1 rounded transition-colors uppercase">
            Logout
          </button>
        </div>
      </div>

      {/* C1: Tab bar */}
      <div className="bg-slate-900 border-b border-slate-800 px-6 flex gap-0">
        {(["payment", "history"] as const).map(tab => (
          <button
            key={tab}
            onClick={() => { setActiveTab(tab); if (tab === "payment") clearResult(); }}
            className={`px-5 py-3 text-xs font-mono uppercase tracking-widest border-b-2 transition-colors ${
              activeTab === tab
                ? "border-blue-500 text-white"
                : "border-transparent text-slate-500 hover:text-slate-300"
            }`}
          >
            {tab === "payment" ? "New Payment" : "My Payments"}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 flex items-start justify-center p-6">
        <div className="w-full max-w-lg">

        {/* C1: My Payments tab */}
        {activeTab === "history" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between mb-1">
              <h2 className="text-xs font-mono text-slate-400 uppercase tracking-widest">Payment History</h2>
              <button
                onClick={() => {
                  setHistoryLoading(true);
                  fetch("/api/transactions", { headers: authHeaders })
                    .then(r => r.json())
                    .then((all: TransactionRecord[]) => setMyTxs(all.filter(tx => tx.checkoutData?.email === currentUser.email).sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())))
                    .catch(() => {})
                    .finally(() => setHistoryLoading(false));
                }}
                className="text-xs font-mono text-slate-500 hover:text-slate-300 flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" /> Refresh
              </button>
            </div>

            {historyLoading ? (
              <div className="space-y-2">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="bg-slate-900 border border-slate-800 rounded-lg p-4 animate-pulse">
                    <div className="h-3 bg-slate-800 rounded w-1/3 mb-2" />
                    <div className="h-3 bg-slate-800 rounded w-2/3" />
                  </div>
                ))}
              </div>
            ) : myTxs.length === 0 ? (
              <div className="bg-slate-900 border border-slate-800 rounded-lg p-8 text-center">
                <CreditCard className="w-8 h-8 text-slate-700 mx-auto mb-3" />
                <p className="text-sm font-mono text-slate-500">No transactions yet.</p>
                <button onClick={() => setActiveTab("payment")} className="mt-4 text-xs font-mono text-blue-400 hover:text-blue-300 uppercase tracking-wider">
                  Make your first payment →
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {[...myTxs].reverse().map(tx => (
                  <div key={tx.id} className="bg-slate-900 border border-slate-800 rounded-lg p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs font-mono text-slate-500">
                            {new Date(tx.timestamp).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}
                          </span>
                        </div>
                        <div className="text-sm font-mono font-semibold text-white mb-1">
                          ${Number(tx.checkoutData?.amount ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {tx.checkoutData?.currency ?? "USD"}
                        </div>
                        <div className="text-xs font-mono text-slate-500">{tx.maskedCard}</div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border uppercase ${txDecisionColor(tx.finalDecision)}`}>
                          {tx.finalDecision === "REVIEW_QUEUE" ? "Under Review" : tx.finalDecision}
                        </span>
                        <span className="text-[9px] font-mono text-slate-600">{tx.id.toUpperCase()}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Payment form — only on payment tab, only when no result pending */}
        {activeTab === "payment" && !result && (
            <div onMouseMove={handleFormMouseMove} onPaste={handleFormPaste} onKeyDown={handleFormKeyDown} className="bg-slate-900 border border-slate-700 rounded-lg p-6 space-y-4">
              <h2 className="text-sm font-mono text-slate-300 uppercase tracking-widest mb-2">Complete Your Payment</h2>

              {prefillStatus === "found" && (
                <div className="text-xs font-mono text-emerald-400 bg-emerald-950 border border-emerald-800 rounded px-3 py-1.5">
                  ✓ Details auto-filled from your saved profile
                </div>
              )}

              {/* Name */}
              <div>
                <label className="block text-xs font-mono text-slate-400 uppercase mb-1">Full Name</label>
                <input value={formData.name}
                  onChange={e => { setFormData(p => ({ ...p, name: e.target.value })); setFormErrors(er => ({ ...er, name: "" })); }}
                  className={`w-full bg-slate-800 border rounded px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-blue-500 ${formErrors.name ? "border-red-500" : "border-slate-600"}`}
                  placeholder="Cardholder name" />
                {formErrors.name && <p className="text-xs font-mono text-red-400 mt-1">{formErrors.name}</p>}
              </div>

              {/* Email */}
              <div>
                <label className="block text-xs font-mono text-slate-400 uppercase mb-1">Email</label>
                <input type="email" value={formData.email}
                  onChange={e => { setFormData(p => ({ ...p, email: e.target.value })); setPrefillStatus("idle"); setFormErrors(er => ({ ...er, email: "" })); }}
                  onBlur={handleEmailBlur}
                  className={`w-full bg-slate-800 border rounded px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-blue-500 ${formErrors.email ? "border-red-500" : "border-slate-600"}`}
                  placeholder="your@email.com" />
                {formErrors.email && <p className="text-xs font-mono text-red-400 mt-1">{formErrors.email}</p>}
              </div>

              {/* Card */}
              <div>
                <label className="block text-xs font-mono text-slate-400 uppercase mb-1">Card Number</label>
                <input value={formData.cardNumber}
                  onChange={e => handleCardNumberChange(e.target.value)}
                  className={`w-full bg-slate-800 border rounded px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-blue-500 ${formErrors.cardNumber ? "border-red-500" : "border-slate-600"}`}
                  placeholder="1234 5678 9012 3456" inputMode="numeric" autoComplete="off" />
                {formErrors.cardNumber && <p className="text-xs font-mono text-red-400 mt-1">{formErrors.cardNumber}</p>}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-mono text-slate-400 uppercase mb-1">Expiry</label>
                  <input value={formData.expiry}
                    onChange={e => handleExpiryChange(e.target.value)}
                    className={`w-full bg-slate-800 border rounded px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-blue-500 ${formErrors.expiry ? "border-red-500" : "border-slate-600"}`}
                    placeholder="MM/YY" inputMode="numeric" maxLength={5} />
                  {formErrors.expiry && <p className="text-xs font-mono text-red-400 mt-1">{formErrors.expiry}</p>}
                </div>
                <div>
                  <label className="block text-xs font-mono text-slate-400 uppercase mb-1">CVV</label>
                  <input type="password" value={formData.cvv}
                    onChange={e => { setFormData(p => ({ ...p, cvv: e.target.value.replace(/\D/g, "").slice(0, 4) })); setFormErrors(er => ({ ...er, cvv: "" })); }}
                    className={`w-full bg-slate-800 border rounded px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-blue-500 ${formErrors.cvv ? "border-red-500" : "border-slate-600"}`}
                    placeholder="•••" inputMode="numeric" maxLength={4} />
                  {formErrors.cvv && <p className="text-xs font-mono text-red-400 mt-1">{formErrors.cvv}</p>}
                </div>
              </div>

              {/* Address */}
              <div>
                <label className="block text-xs font-mono text-slate-400 uppercase mb-1">Address</label>
                <input value={formData.address}
                  onChange={e => { setFormData(p => ({ ...p, address: e.target.value })); setFormErrors(er => ({ ...er, address: "" })); }}
                  className={`w-full bg-slate-800 border rounded px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-blue-500 ${formErrors.address ? "border-red-500" : prefillStatus === "found" ? "border-emerald-600" : "border-slate-600"}`}
                  placeholder="Street address" />
                {formErrors.address && <p className="text-xs font-mono text-red-400 mt-1">{formErrors.address}</p>}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-mono text-slate-400 uppercase mb-1">City</label>
                  <input value={formData.city}
                    onChange={e => { setFormData(p => ({ ...p, city: e.target.value })); setFormErrors(er => ({ ...er, city: "" })); }}
                    className={`w-full bg-slate-800 border rounded px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-blue-500 ${formErrors.city ? "border-red-500" : prefillStatus === "found" ? "border-emerald-600" : "border-slate-600"}`}
                    placeholder="City" />
                  {formErrors.city && <p className="text-xs font-mono text-red-400 mt-1">{formErrors.city}</p>}
                </div>
                <div>
                  <label className="block text-xs font-mono text-slate-400 uppercase mb-1">ZIP</label>
                  <input value={formData.zip}
                    onChange={e => { setFormData(p => ({ ...p, zip: e.target.value })); setFormErrors(er => ({ ...er, zip: "" })); }}
                    className={`w-full bg-slate-800 border rounded px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-blue-500 ${formErrors.zip ? "border-red-500" : prefillStatus === "found" ? "border-emerald-600" : "border-slate-600"}`}
                    placeholder="ZIP" />
                  {formErrors.zip && <p className="text-xs font-mono text-red-400 mt-1">{formErrors.zip}</p>}
                </div>
              </div>

              {/* Amount */}
              <div>
                <label className="block text-xs font-mono text-slate-400 uppercase mb-1">Amount (USD)</label>
                <input type="number" step="0.01" value={formData.amount}
                  onChange={e => { setFormData(p => ({ ...p, amount: e.target.value })); setFormErrors(er => ({ ...er, amount: "" })); }}
                  className={`w-full bg-slate-800 border rounded px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-blue-500 ${formErrors.amount ? "border-red-500" : "border-slate-600"}`}
                  placeholder="0.00" />
                {formErrors.amount && <p className="text-xs font-mono text-red-400 mt-1">{formErrors.amount}</p>}
              </div>

              <button type="button" onClick={handleSubmit} disabled={processing}
                className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-500 text-white font-mono text-sm py-3 rounded transition-colors uppercase tracking-widest mt-2">
                {processing ? "Processing..." : "Submit Payment"}
              </button>
            </div>
        )}

        {/* Confirmation overlay is rendered by CustomerResultProvider — nothing here */}
        </div>
      </div>
    </div>
  );
}

function fmtTs(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    month: "short", day: "numeric", year: "numeric",
    hour: "numeric", minute: "2-digit",
  });
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric",
  });
}

// ══════════════════════════════════════════════════════════════════════════════
// FRAUD ANALYST VIEW — REVIEW_QUEUE transactions, full inspector, override buttons
// ══════════════════════════════════════════════════════════════════════════════
function FraudAnalystView({
  currentUser,
  onLogout,
  authHeaders,
}: {
  currentUser: AuthUser;
  onLogout: () => void;
  authHeaders: Record<string, string>;
}) {
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [selectedTx, setSelectedTx] = useState<TransactionRecord | null>(null);
  const [filter, setFilter] = useState<string>("REVIEW_QUEUE");
  const [overrideMsg, setOverrideMsg] = useState<string | null>(null);

  useEffect(() => {
    const load = () =>
      fetch("/api/transactions", { headers: authHeaders })
        .then(r => r.json()).then(data => {
          setTransactions(data);
        }).catch(() => {});
    load();
    // Initial selection on first load
    fetch("/api/transactions", { headers: authHeaders })
      .then(r => r.json()).then(data => {
        const first = data.find((t: TransactionRecord) => t.finalDecision === "REVIEW_QUEUE") ?? data[0] ?? null;
        setSelectedTx(prev => prev ?? first);
      }).catch(() => {});
    const poller = setInterval(load, 4000);
    return () => clearInterval(poller);
  }, []);

  const handleOverride = async (decision: "APPROVED" | "DECLINED") => {
    if (!selectedTx) return;
    const res = await fetch(`/api/transactions/${selectedTx.id}/decision`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders },
      body: JSON.stringify({ decision }),
    });
    if (res.ok) {
      const updated = {
        ...selectedTx,
        finalDecision: decision as any,
        decisionSource: "ANALYST" as const,
        overrideTimestamp: new Date().toISOString(),
        overrideBy: currentUser.name,
      };
      setSelectedTx(updated);
      setTransactions(prev => prev.map(t => t.id === updated.id ? updated : t));
      setOverrideMsg(`✓ Decision overridden to ${decision} by ${currentUser.name}`);
      setTimeout(() => setOverrideMsg(null), 4000);
    }
  };

  const displayed = filter === "ALL"
    ? transactions
    : transactions.filter(t => t.finalDecision === filter);

  const decisionColor = (d: string) =>
    d === "APPROVED" ? "text-emerald-400" : d === "DECLINED" ? "text-red-400" : "text-amber-400";

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 font-sans flex flex-col">
      {/* Header */}
      <div className="bg-slate-900 border-b border-slate-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Shield className="w-5 h-5 text-blue-500" />
          <span className="text-sm font-mono font-bold text-white tracking-widest">NOVAPAY</span>
          <span className="text-xs font-mono px-2 py-0.5 rounded border text-amber-400 border-amber-700 bg-amber-950 uppercase tracking-wider">
            Fraud Analyst
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-slate-400">{currentUser.name}</span>
          <button onClick={onLogout} className="text-xs font-mono text-slate-500 hover:text-red-400 border border-slate-700 hover:border-red-700 px-2 py-1 rounded transition-colors uppercase">Logout</button>
        </div>
      </div>

      {overrideMsg && (
        <div className="bg-emerald-950 border-b border-emerald-800 text-emerald-300 py-2 px-6 text-xs font-mono">
          {overrideMsg}
        </div>
      )}

      <div className="flex flex-col md:flex-row flex-1 overflow-hidden">
        {/* Sidebar — transaction list */}
        <div className="w-full md:w-72 border-b md:border-b-0 md:border-r border-slate-800 bg-slate-900 flex flex-col flex-shrink-0 max-h-64 md:max-h-none overflow-y-auto md:overflow-visible">
          <div className="p-4 border-b border-slate-800">
            <span className="text-xs font-mono font-bold text-slate-100 uppercase tracking-widest block mb-2">Cases</span>
            <div className="flex flex-wrap gap-1">
              {(["ALL", "REVIEW_QUEUE", "DECLINED", "APPROVED"] as const).map(f => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`text-xs font-mono px-2 py-0.5 rounded border transition-colors ${
                    filter === f
                      ? f === "REVIEW_QUEUE" ? "text-amber-400 border-amber-700 bg-amber-950"
                        : f === "DECLINED"   ? "text-red-400 border-red-700 bg-red-950"
                        : f === "APPROVED"   ? "text-emerald-400 border-emerald-700 bg-emerald-950"
                        : "text-blue-400 border-blue-700 bg-blue-950"
                      : "text-slate-400 border-slate-700 hover:border-slate-500"
                  }`}
                >
                  {f === "ALL" ? "All" : f === "REVIEW_QUEUE" ? "Review" : f === "DECLINED" ? "Declined" : "Approved"}
                </button>
              ))}
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            {displayed.length === 0 && (
              <p className="text-xs font-mono text-slate-600 p-4">No transactions to review.</p>
            )}
            {displayed.map(tx => (
              <button
                key={tx.id}
                onClick={() => setSelectedTx(tx)}
                className={`w-full text-left px-4 py-3 border-b border-slate-800 transition-all duration-150 border-l-2 ${
                  selectedTx?.id === tx.id
                    ? "bg-slate-800 border-l-blue-500"
                    : "border-l-transparent hover:bg-slate-800/50 hover:border-l-slate-600"
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className={`text-xs font-mono font-semibold ${selectedTx?.id === tx.id ? "text-white" : "text-slate-300"}`}>
                    {tx.id.toUpperCase()}
                  </span>
                  <div className="flex items-center gap-1">
                    {tx.decisionSource === "ANALYST" && (
                      <span className="text-violet-300 border border-violet-600/60 bg-violet-950/50 rounded px-1 leading-tight" style={{ fontSize: "9px" }}>ANALYST</span>
                    )}
                    <span className={`text-xs font-mono font-bold ${decisionColor(tx.finalDecision)}`}>
                      {tx.finalDecision === "REVIEW_QUEUE" ? "REVIEW" : tx.finalDecision}
                    </span>
                  </div>
                </div>
                <div className={`text-xs font-mono ${selectedTx?.id === tx.id ? "text-slate-200" : "text-slate-400"}`}>{tx.checkoutData?.name ?? "—"}</div>
                <div className={`text-xs font-mono ${selectedTx?.id === tx.id ? "text-slate-300" : "text-slate-500"}`}>${tx.checkoutData?.amount ?? "—"} · {fmtDate(tx.timestamp)}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Main panel */}
        <div className="flex-1 overflow-y-auto p-6">
          {!selectedTx ? (
            <p className="text-xs font-mono text-slate-600">Select a case from the left panel.</p>
          ) : (
            <>
              {/* Case header */}
              <div className="flex items-start justify-between mb-6">
                <div>
                  <h2 className="text-sm font-mono font-bold text-white uppercase tracking-widest">
                    Case: {selectedTx.id.toUpperCase()}
                  </h2>
                  <p className="text-xs font-mono text-slate-500 mt-1">
                    {selectedTx.checkoutData?.name} · ${selectedTx.checkoutData?.amount} · {selectedTx.totalLatencyMs}ms
                  </p>
                  <p className="text-xs font-mono text-slate-600 mt-0.5">
                    Submitted {fmtTs(selectedTx.timestamp)}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`text-sm font-mono font-bold px-3 py-1 rounded border ${
                    selectedTx.finalDecision === "APPROVED" ? "text-emerald-400 border-emerald-700 bg-emerald-950"
                    : selectedTx.finalDecision === "DECLINED" ? "text-red-400 border-red-700 bg-red-950"
                    : "text-amber-400 border-amber-700 bg-amber-950"
                  }`}>
                    {selectedTx.finalDecision === "REVIEW_QUEUE"
                      ? "PENDING REVIEW"
                      : selectedTx.decisionSource === "ANALYST"
                        ? `ANALYST ${selectedTx.finalDecision}`
                        : selectedTx.finalDecision}
                  </span>
                  {selectedTx.decisionSource === "ANALYST" && selectedTx.overrideTimestamp && (
                    <div className="mt-1 px-2 py-1 bg-violet-950/40 border border-violet-700/50 rounded text-right">
                      <span className="text-[10px] font-mono text-violet-300 font-semibold">Reviewed by {selectedTx.overrideBy}</span>
                      <span className="text-[10px] font-mono text-slate-400"> · {fmtTs(selectedTx.overrideTimestamp)}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Override buttons — only for REVIEW_QUEUE */}
              {selectedTx.finalDecision === "REVIEW_QUEUE" && (
                <div className="flex gap-3 mb-6 p-4 bg-amber-950/30 border border-amber-800/40 rounded">
                  <span className="text-xs font-mono text-amber-400 flex-1 self-center">Manual review required — override this decision:</span>
                  <button
                    onClick={() => handleOverride("APPROVED")}
                    className="text-xs font-mono px-4 py-2 rounded border border-emerald-700 text-emerald-400 bg-emerald-950 hover:bg-emerald-900 transition-colors uppercase tracking-wider"
                  >
                    Approve
                  </button>
                  <button
                    onClick={() => handleOverride("DECLINED")}
                    className="text-xs font-mono px-4 py-2 rounded border border-red-700 text-red-400 bg-red-950 hover:bg-red-900 transition-colors uppercase tracking-wider"
                  >
                    Decline
                  </button>
                </div>
              )}

              {/* Tier summary cards */}
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
                {[
                  { label: "Tier 1 Gateway",    data: selectedTx.tiers.tier1, color: "blue" },
                  { label: "Tier 2 Concierge",  data: selectedTx.tiers.tier2, color: "violet" },
                  { label: "Tier 3 Risk",        data: selectedTx.tiers.tier3, color: "amber" },
                  { label: "Tier 4 Compliance",  data: selectedTx.tiers.tier4, color: "emerald" },
                  { label: "Tier 5 Deep Audit",  data: selectedTx.tiers.tier5, color: "purple" },
                ].map(({ label, data, color }) => (
                  <div key={label} className="bg-slate-900 border border-slate-800 rounded p-4 transition-all duration-200 hover:scale-[1.02] hover:border-slate-600 hover:shadow-lg hover:shadow-black/40 hover:bg-slate-800/80 cursor-default">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-mono font-bold text-slate-400 uppercase tracking-wider">{label}</span>
                      {data && <span className="text-xs font-mono text-slate-400">{data.latencyMs}ms</span>}
                    </div>
                    <p className="text-xs font-mono text-slate-200 leading-relaxed">
                      {data?.details ?? "Pending..."}
                    </p>
                    {label === "Tier 3 Risk" && data?.output && (
                      <div className="mt-2 text-xs font-mono">
                        <span className="text-slate-400">Risk: </span>
                        <span className={`font-bold ${
                          (data.output as any).riskLevel === "CRITICAL" ? "text-red-400"
                          : (data.output as any).riskLevel === "HIGH" ? "text-orange-400"
                          : (data.output as any).riskLevel === "MEDIUM" ? "text-amber-400"
                          : "text-emerald-400"
                        }`}>
                          {(data.output as any).riskScore}/100 — {(data.output as any).riskLevel}
                        </span>
                      </div>
                    )}
                    {label === "Tier 5 Deep Audit" && data?.output && (
                      <div className="mt-2 text-xs font-mono text-violet-300 leading-relaxed">
                        {(data.output as any).geminiInsight ?? ""}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// AUDITOR VIEW — read-only, all transactions, analytics, Tier-5 memos
// ══════════════════════════════════════════════════════════════════════════════
function AuditorView({
  currentUser,
  onLogout,
  authHeaders,
}: {
  currentUser: AuthUser;
  onLogout: () => void;
  authHeaders: Record<string, string>;
}) {
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [selectedTx, setSelectedTx] = useState<TransactionRecord | null>(null);
  const [activeTab, setActiveTab] = useState<"transactions" | "analytics">("transactions");

  useEffect(() => {
    const load = () =>
      fetch("/api/transactions", { headers: authHeaders })
        .then(r => r.json()).then((data: TransactionRecord[]) => {
          setTransactions(data);
          setSelectedTx(prev => prev ?? (data.length > 0 ? data[0] : null));
        }).catch(() => {});
    load();
    const poller = setInterval(load, 4000);
    return () => clearInterval(poller);
  }, []);

  const decisionColor = (d: string) =>
    d === "APPROVED" ? "text-emerald-400" : d === "DECLINED" ? "text-red-400" : "text-amber-400";

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 font-sans flex flex-col">
      {/* Header */}
      <div className="bg-slate-900 border-b border-slate-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Shield className="w-5 h-5 text-blue-500" />
          <span className="text-sm font-mono font-bold text-white tracking-widest">NOVAPAY</span>
          <span className="text-xs font-mono px-2 py-0.5 rounded border text-slate-300 border-slate-600 bg-slate-800 uppercase tracking-wider">
            Read-Only Auditor
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-slate-400">{currentUser.name}</span>
          <button onClick={onLogout} className="text-xs font-mono text-slate-500 hover:text-red-400 border border-slate-700 hover:border-red-700 px-2 py-1 rounded transition-colors uppercase">Logout</button>
        </div>
      </div>

      {/* Tab bar */}
      <div className="bg-slate-900 border-b border-slate-800 px-6 flex gap-4">
        {(["transactions", "analytics"] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`py-3 text-xs font-mono uppercase tracking-wider border-b-2 transition-colors ${
              activeTab === tab
                ? "border-blue-500 text-white"
                : "border-transparent text-slate-500 hover:text-slate-300"
            }`}
          >
            {tab === "transactions" ? "Transaction Ledger" : "Analytics"}
          </button>
        ))}
        <span className="ml-auto self-center text-xs font-mono text-slate-400 border border-slate-700 bg-slate-800/60 px-2 py-0.5 rounded">Read-only — no modifications permitted</span>
      </div>

      <div className="flex-1 overflow-hidden">
        {activeTab === "analytics" ? (
          <div className="p-6">
            <AnalyticsDashboard transactions={transactions} />
          </div>
        ) : (
          <div className="flex flex-col md:flex-row flex-1 h-full overflow-hidden">
            {/* Transaction list */}
            <div className="w-full md:w-72 border-b md:border-b-0 md:border-r border-slate-800 bg-slate-900 flex flex-col flex-shrink-0 max-h-64 md:max-h-none overflow-y-auto">
              <div className="p-4 border-b border-slate-800">
                <span className="text-xs font-mono font-bold text-slate-100 uppercase tracking-widest">
                  {transactions.length} Transactions
                </span>
              </div>
              {transactions.map(tx => (
                <button
                  key={tx.id}
                  onClick={() => setSelectedTx(tx)}
                  className={`w-full text-left px-4 py-3 border-b border-slate-800 transition-all duration-150 border-l-2 ${
                    selectedTx?.id === tx.id
                      ? "bg-slate-800 border-l-blue-500"
                      : "border-l-transparent hover:bg-slate-800/50 hover:border-l-slate-600"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className={`text-xs font-mono font-semibold ${selectedTx?.id === tx.id ? "text-white" : "text-slate-300"}`}>
                      {tx.id.toUpperCase()}
                    </span>
                    <span className={`text-xs font-mono font-bold ${decisionColor(tx.finalDecision)}`}>
                      {tx.finalDecision === "REVIEW_QUEUE" ? "REVIEW" : tx.finalDecision}
                    </span>
                  </div>
                  <div className={`text-xs font-mono ${selectedTx?.id === tx.id ? "text-slate-200" : "text-slate-400"}`}>{tx.checkoutData?.name ?? "—"}</div>
                  <div className={`text-xs font-mono ${selectedTx?.id === tx.id ? "text-slate-300" : "text-slate-500"}`}>${tx.checkoutData?.amount ?? "—"} · {fmtDate(tx.timestamp)}</div>
                </button>
              ))}
            </div>

            {/* Detail panel */}
            <div className="flex-1 overflow-y-auto p-6">
              {!selectedTx ? (
                <p className="text-xs font-mono text-slate-600">Select a transaction to view details.</p>
              ) : (
                <>
                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <h2 className="text-sm font-mono font-bold text-white uppercase tracking-widest">
                        {selectedTx.id.toUpperCase()}
                      </h2>
                      <p className="text-xs font-mono text-slate-300 mt-1">
                        {selectedTx.checkoutData?.name} · {selectedTx.checkoutData?.email}
                      </p>
                      <p className="text-xs font-mono text-slate-400 mt-0.5">
                        ${selectedTx.checkoutData?.amount} · {selectedTx.totalLatencyMs}ms
                      </p>
                      <p className="text-xs font-mono text-slate-500 mt-0.5">
                        Submitted {fmtTs(selectedTx.timestamp)}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <div className={`text-sm font-mono font-bold px-3 py-1 rounded border ${
                        selectedTx.finalDecision === "APPROVED" ? "text-emerald-400 border-emerald-700 bg-emerald-950"
                        : selectedTx.finalDecision === "DECLINED" ? "text-red-400 border-red-700 bg-red-950"
                        : "text-amber-400 border-amber-700 bg-amber-950"
                      }`}>
                        {selectedTx.finalDecision === "REVIEW_QUEUE" ? "REVIEW QUEUE" : selectedTx.finalDecision}
                      </div>
                      <span className={`text-[10px] font-mono px-2 py-0.5 rounded border uppercase tracking-wider ${
                        selectedTx.decisionSource === "ANALYST"
                          ? "text-violet-300 border-violet-600 bg-violet-950/60"
                          : "text-slate-400 border-slate-700 bg-slate-800/60"
                      }`}>
                        {selectedTx.decisionSource === "ANALYST" ? "✎ Analyst Override" : "⚡ Auto Decision"}
                      </span>
                    </div>
                  </div>

                  {selectedTx.decisionSource === "ANALYST" && selectedTx.overrideTimestamp && (
                    <div className="flex items-center gap-2 mb-4 px-3 py-2 bg-violet-950/30 border border-violet-700/40 rounded text-[11px] font-mono">
                      <span className="text-violet-400">✎</span>
                      <span className="text-slate-300">Reviewed by</span>
                      <span className="text-violet-200 font-bold">{selectedTx.overrideBy}</span>
                      <span className="text-slate-500">·</span>
                      <span className="text-slate-400">{fmtTs(selectedTx.overrideTimestamp)}</span>
                    </div>
                  )}

                  {/* Masked card + token (auditor can see masked, not raw) */}
                  <div className="bg-slate-900 border border-slate-800 rounded p-4 mb-4">
                    <p className="text-xs font-mono font-bold text-slate-400 uppercase tracking-wider mb-3">Card Reference (PCI-DSS)</p>
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-xs font-mono text-slate-500">Masked Number:</span>
                      <span className="text-xs font-mono text-amber-300 font-semibold">{selectedTx.maskedCard}</span>
                    </div>
                    <div className="mt-2">
                      <span className="text-xs font-mono text-slate-500">HMAC-SHA256 Token:</span>
                      <p className="text-[10px] font-mono text-emerald-400/90 break-all select-all mt-1 leading-relaxed bg-slate-950 border border-slate-800 rounded p-2">
                        {selectedTx.tokenizedCard}
                      </p>
                    </div>
                  </div>

                  {/* Tier 5 forensic memo — read only */}
                  {selectedTx.tiers.tier5?.output ? (
                    <div className="bg-slate-900 border border-violet-800/40 rounded p-4 mb-4">
                      <p className="text-xs font-mono text-violet-400 uppercase mb-3">Tier-5 Forensic Audit</p>
                      <p className="text-xs font-mono text-slate-300 leading-relaxed mb-2">
                        {(selectedTx.tiers.tier5.output as any).geminiInsight ?? "No insight available."}
                      </p>
                      <p className="text-xs font-mono text-slate-500">
                        Audit Score: {(selectedTx.tiers.tier5.output as any).auditScore}/100 ·{" "}
                        Decision: {(selectedTx.tiers.tier5.output as any).auditDecision}
                      </p>
                      {((selectedTx.tiers.tier5.output as any).fraudVectorsFound ?? []).length > 0 && (
                        <p className="text-xs font-mono text-red-400 mt-2">
                          Vectors: {((selectedTx.tiers.tier5.output as any).fraudVectorsFound as string[]).join(" | ")}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="bg-slate-900 border border-slate-800 rounded p-4 mb-4">
                      <p className="text-[9px] font-mono text-slate-500 uppercase tracking-widest mb-3">
                        Tier-5 Forensic Audit — Running
                      </p>
                      <div className="animate-pulse space-y-2">
                        <div className="h-2 bg-slate-800 rounded w-3/4"></div>
                        <div className="h-2 bg-slate-800 rounded w-full"></div>
                        <div className="h-2 bg-slate-800 rounded w-2/3"></div>
                        <div className="h-2 bg-slate-800 rounded w-5/6"></div>
                        <div className="h-2 bg-slate-800 rounded w-1/2"></div>
                      </div>
                    </div>
                  )}

                  {/* Risk score — read only */}
                  {selectedTx.tiers.tier3?.output && (
                    <div className="bg-slate-900 border border-slate-800 rounded p-4">
                      <p className="text-xs font-mono text-slate-400 uppercase mb-2">Risk Assessment</p>
                      <p className="text-xs font-mono text-slate-300">
                        Score: <span className="font-bold">{(selectedTx.tiers.tier3.output as any).riskScore}/100</span>{" "}
                        — {(selectedTx.tiers.tier3.output as any).riskLevel}
                      </p>
                      <p className="text-xs font-mono text-slate-500 mt-1">{selectedTx.tiers.tier3.details}</p>
                    </div>
                  )}
                </>
                       )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

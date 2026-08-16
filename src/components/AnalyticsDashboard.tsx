import React, { useMemo, useState } from "react";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  AreaChart,
  Area,
  Cell,
} from "recharts";
import {
  TrendingUp,
  ShieldAlert,
  Activity,
  DollarSign,
  Cpu,
  AlertTriangle,
  CheckCircle,
  HelpCircle,
  Briefcase,
  Layers,
  ArrowUpRight,
  ShieldCheck,
  User,
  Info,
  X,
} from "lucide-react";
import { TransactionRecord } from "../types";

interface AnalyticsDashboardProps {
  transactions: TransactionRecord[];
}

export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({ transactions }) => {
  const [hoveredDataPoint, setHoveredDataPoint] = useState<any | null>(null);
  const [drillDown, setDrillDown] = useState<string | null>(null);
  const [modalTx, setModalTx] = useState<TransactionRecord | null>(null);

  // ─── 1. HISTORICAL TRENDS DATA PREPARATION ──────────────────────
  const chartData = useMemo(() => {
    // Sort transactions chronologically
    const sorted = [...transactions].sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

    // Group transactions by date string
    const groups: {
      [key: string]: {
        dateLabel: string;
        timestamp: number;
        total: number;
        approved: number;
        blocked: number;
        review: number;
        riskScoreSum: number;
        riskScoreCount: number;
        totalAmount: number;
      };
    } = {};

    sorted.forEach((tx) => {
      const dt = new Date(tx.timestamp);
      const dateLabel = dt.toLocaleDateString("en-US", { month: "short", day: "numeric" });

      if (!groups[dateLabel]) {
        groups[dateLabel] = {
          dateLabel,
          timestamp: dt.getTime(),
          total: 0,
          approved: 0,
          blocked: 0,
          review: 0,
          riskScoreSum: 0,
          riskScoreCount: 0,
          totalAmount: 0,
        };
      }

      groups[dateLabel].total += 1;
      groups[dateLabel].totalAmount += tx.checkoutData.amount;

      if (tx.finalDecision === "APPROVED") {
        groups[dateLabel].approved += 1;
      } else if (tx.finalDecision === "DECLINED") {
        groups[dateLabel].blocked += 1;
      } else if (tx.finalDecision === "REVIEW_QUEUE") {
        groups[dateLabel].review += 1;
      }

      // Collect risk score
      const risk =
        tx.tiers.tier3?.output?.riskScore ??
        tx.tiers.tier5?.output?.auditScore ??
        15;
      groups[dateLabel].riskScoreSum += risk;
      groups[dateLabel].riskScoreCount += 1;
    });

    // Sort the collapsed days
    return Object.values(groups).sort((a, b) => a.timestamp - b.timestamp);
  }, [transactions]);

  // ─── 2. ADVERSARIAL ATTACK SEGMENTATION ─────────────────────────
  const { vectorStats, vectorToTxIds } = useMemo(() => {
    const counts: { [key: string]: number } = {
      "Tor Anonymizer Exit Node": 0,
      "Robotic Keystroke Durations": 0,
      "Uniform Mouse Coordinates": 0,
      "Clipboard Paste Attacks": 0,
      "Blacklisted VPN Subnet": 0,
      "Superhuman WPM Velocity": 0,
    };
    // Map each vector label → set of transaction IDs that triggered it
    const txMap: { [key: string]: Set<string> } = {};
    Object.keys(counts).forEach((k) => { txMap[k] = new Set(); });

    transactions.forEach((tx) => {
      const t3Analysis = tx.tiers.tier3?.output?.telemetryAnalysis;
      if (t3Analysis?.keystrokeAnomaly) {
        counts["Robotic Keystroke Durations"] += 1;
        txMap["Robotic Keystroke Durations"].add(tx.id);
      }
      if (t3Analysis?.mousePatternAnomaly) {
        counts["Uniform Mouse Coordinates"] += 1;
        txMap["Uniform Mouse Coordinates"].add(tx.id);
      }
      if (t3Analysis?.speedAnomaly) {
        counts["Superhuman WPM Velocity"] += 1;
        txMap["Superhuman WPM Velocity"].add(tx.id);
      }

      const t5Vectors = tx.tiers.tier5?.output?.fraudVectorsFound || [];
      t5Vectors.forEach((v: string) => {
        if (v === "TOR_EXIT_NODE") {
          counts["Tor Anonymizer Exit Node"] += 1;
          txMap["Tor Anonymizer Exit Node"].add(tx.id);
        }
        if (v === "ROBOTIC_BIOMETRICS") {
          counts["Robotic Keystroke Durations"] += 1;
          counts["Uniform Mouse Coordinates"] += 1;
          txMap["Robotic Keystroke Durations"].add(tx.id);
          txMap["Uniform Mouse Coordinates"].add(tx.id);
        }
        if (v === "CLIPBOARD_PASTE_ATTACK") {
          counts["Clipboard Paste Attacks"] += 1;
          txMap["Clipboard Paste Attacks"].add(tx.id);
        }
        if (v === "BLACKLISTED_SUBNET") {
          counts["Blacklisted VPN Subnet"] += 1;
          txMap["Blacklisted VPN Subnet"].add(tx.id);
        }
      });
    });

    const vectorToTxIds: { [key: string]: string[] } = {};
    Object.entries(txMap).forEach(([k, s]) => { vectorToTxIds[k] = Array.from(s); });

    return {
      vectorStats: Object.entries(counts)
        .map(([name, count]) => ({ name, count }))
        .filter((item) => item.count > 0),
      vectorToTxIds,
    };
  }, [transactions]);

  // Transactions that contributed to the currently selected drill-down vector
  const drillDownTxs = useMemo(() => {
    if (!drillDown) return [];
    const ids = new Set(vectorToTxIds[drillDown] || []);
    return transactions.filter((tx) => ids.has(tx.id));
  }, [drillDown, transactions, vectorToTxIds]);

  // ─── 3. METRIC CALCULATIONS ─────────────────────────────────────
  const stats = useMemo(() => {
    const totalCount = transactions.length;
    if (totalCount === 0) {
      return {
        financialVolume: 0,
        mitigationRate: 0,
        flagRate: 0,
        avgRiskScore: 0,
        approvedAmount: 0,
        declinedAmount: 0,
      };
    }

    const approvedCount = transactions.filter((t) => t.finalDecision === "APPROVED").length;
    const declinedCount = transactions.filter((t) => t.finalDecision === "DECLINED").length;
    const reviewCount = transactions.filter((t) => t.finalDecision === "REVIEW_QUEUE").length;

    let totalRisk = 0;
    let approvedVal = 0;
    let declinedVal = 0;
    let totalVal = 0;

    transactions.forEach((t) => {
      totalVal += t.checkoutData.amount;
      if (t.finalDecision === "APPROVED") {
        approvedVal += t.checkoutData.amount;
      } else if (t.finalDecision === "DECLINED") {
        declinedVal += t.checkoutData.amount;
      }

      const risk =
        t.tiers.tier3?.output?.riskScore ??
        t.tiers.tier5?.output?.auditScore ??
        10;
      totalRisk += risk;
    });

    return {
      financialVolume: totalVal,
      mitigationRate: totalCount > 0 ? (declinedCount / totalCount) * 100 : 0,
      flagRate: totalCount > 0 ? (reviewCount / totalCount) * 100 : 0,
      avgRiskScore: totalCount > 0 ? Math.round(totalRisk / totalCount) : 0,
      approvedAmount: approvedVal,
      declinedAmount: declinedVal,
    };
  }, [transactions]);

  return (
    <div className="col-span-12 flex flex-col gap-6 font-sans">
      
      {/* ─── COHESIVE SUB-HEADER & QUICK METRICS GRID ─── */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        
        {/* KPI: Financial Volume Secured */}
        <div className="bg-slate-900 border border-slate-800 rounded p-4 relative overflow-hidden flex flex-col justify-between">
          <div className="absolute right-0 bottom-0 text-slate-800 translate-y-3 translate-x-3 pointer-events-none opacity-20">
            <DollarSign className="w-24 h-24" />
          </div>
          <div>
            <div className="flex justify-between items-start">
              <span className="text-[10px] text-slate-400 font-mono tracking-wider uppercase">
                Secured Asset Volume
              </span>
              <span className="text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 text-[9px] px-1.5 py-0.5 rounded font-mono">
                COMPLIANT
              </span>
            </div>
            <p className="text-2xl font-semibold font-mono text-white mt-2">
              {stats.financialVolume.toLocaleString("en-US", {
                style: "currency",
                currency: "USD",
                maximumFractionDigits: 2,
              })}
            </p>
          </div>
          <p className="text-[10px] text-slate-500 font-mono mt-3">
            Approved:{" "}
            <span className="text-emerald-400">
              {stats.approvedAmount.toLocaleString("en-US", {
                style: "currency",
                currency: "USD",
                maximumFractionDigits: 0,
              })}
            </span>{" "}
            | Blocked:{" "}
            <span className="text-red-400">
              {stats.declinedAmount.toLocaleString("en-US", {
                style: "currency",
                currency: "USD",
                maximumFractionDigits: 0,
              })}
            </span>
          </p>
        </div>

        {/* KPI: Interception Rate */}
        <div className="bg-slate-900 border border-slate-800 rounded p-4 relative overflow-hidden flex flex-col justify-between">
          <div className="absolute right-0 bottom-0 text-slate-800 translate-y-3 translate-x-3 pointer-events-none opacity-20">
            <ShieldAlert className="w-24 h-24" />
          </div>
          <div>
            <div className="flex justify-between items-start">
              <span className="text-[10px] text-slate-400 font-mono tracking-wider uppercase">
                Fraud Block Rate (Mitigation)
              </span>
              <span className="text-cyan-400 bg-cyan-500/15 border border-cyan-500/20 text-[9px] px-1.5 py-0.5 rounded font-mono">
                AUTOMATED
              </span>
            </div>
            <p className="text-2xl font-semibold font-mono text-white mt-2">
              {stats.mitigationRate.toFixed(1)}%
            </p>
          </div>
          <p className="text-[10px] text-slate-500 font-mono mt-3 flex items-center gap-1">
            <Activity className="w-3.5 h-3.5 text-red-500 animate-pulse" />
            <span>Autonomous blocks with biometric signatures</span>
          </p>
        </div>

        {/* KPI: Flag / Verification Rate */}
        <div className="bg-slate-900 border border-slate-800 rounded p-4 relative overflow-hidden flex flex-col justify-between">
          <div className="absolute right-0 bottom-0 text-slate-800 translate-y-3 translate-x-3 pointer-events-none opacity-20">
            <Layers className="w-24 h-24" />
          </div>
          <div>
            <div className="flex justify-between items-start">
              <span className="text-[10px] text-slate-400 font-mono tracking-wider uppercase">
                Manual Audit Queue Flag %
              </span>
              <span className="text-amber-400 bg-amber-500/10 border border-amber-500/20 text-[9px] px-1.5 py-0.5 rounded font-mono">
                SUSPICIOUS
              </span>
            </div>
            <p className="text-2xl font-semibold font-mono text-white mt-2">
              {stats.flagRate.toFixed(1)}%
            </p>
          </div>
          <p className="text-[10px] text-slate-500 font-mono mt-3">
            Redirecting suspicious paste behaviors to manual ledger.
          </p>
        </div>

        {/* KPI: Mean Risk Index */}
        <div className="bg-slate-900 border border-slate-800 rounded p-4 relative overflow-hidden flex flex-col justify-between">
          <div className="absolute right-0 bottom-0 text-slate-800 translate-y-3 translate-x-3 pointer-events-none opacity-20">
            <Cpu className="w-24 h-24" />
          </div>
          <div>
            <div className="flex justify-between items-start">
              <span className="text-[10px] text-slate-400 font-mono tracking-wider uppercase">
                Overall Mean Risk Index
              </span>
              <span className="text-purple-400 bg-purple-500/10 border border-purple-500/20 text-[9px] px-1.5 py-0.5 rounded font-mono">
                HEURISTICS
              </span>
            </div>
            <p className="text-2xl font-semibold font-mono text-white mt-2">
              {stats.avgRiskScore} / 100
            </p>
          </div>
          <div className="mt-3 w-full bg-slate-950 h-1.5 rounded-full border border-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                stats.avgRiskScore > 40
                  ? "bg-amber-500"
                  : stats.avgRiskScore > 70
                  ? "bg-red-500"
                  : "bg-blue-500"
              }`}
              style={{ width: `${stats.avgRiskScore}%` }}
            ></div>
          </div>
        </div>

      </div>

      {/* ─── GRAPH CORE SECTION ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* RECHARTS COMPONENT: FRAUD TRENDS OVER TIME */}
        <section className="bg-slate-900 border border-slate-800 rounded p-5 lg:col-span-2 flex flex-col gap-4 relative overflow-hidden">
          <div className="absolute top-4 right-4 flex items-center gap-1.5 text-xs text-slate-400 font-mono">
            <span className="w-2 h-2 rounded-full bg-blue-500"></span>
            <span>Total Submissions</span>
            <span className="w-2 h-2 rounded-full bg-red-500 ml-2"></span>
            <span>Automated Blocks</span>
            <span className="w-2 h-2 rounded-full bg-purple-400 ml-2"></span>
            <span>Risk Score</span>
          </div>

          <div>
            <h3 className="text-sm font-semibold tracking-wide text-white uppercase font-mono flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-sky-400" />
              Secured Checkout Operations Timeline
            </h3>
            <p className="text-[11px] text-slate-400 font-mono mt-1">
              Active tracking of daily transaction volume versus robotic script intervention activities.
            </p>
          </div>

          <div className="h-80 w-full bg-slate-950/60 p-4 rounded border border-slate-850 relative">
            {chartData.length < 2 && (
              <div className="absolute inset-0 flex items-center justify-center font-mono text-xs text-slate-500 bg-slate-950/90 z-10 p-6 text-center">
                Submit more transactions in the Checkout tab to see live-rendered coordinate variations!
              </div>
            )}
            
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={chartData}
                margin={{ top: 10, right: 10, left: -20, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  dataKey="dateLabel"
                  stroke="#64748b"
                  fontSize={10}
                  fontFamily="monospace"
                  tickLine={false}
                />
                <YAxis
                  yAxisId="left"
                  stroke="#3b82f6"
                  fontSize={10}
                  fontFamily="monospace"
                  tickLine={false}
                  allowDecimals={false}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  stroke="#a855f7"
                  fontSize={10}
                  fontFamily="monospace"
                  tickLine={false}
                  domain={[0, 100]}
                />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (active && payload && payload.length) {
                      const data = payload[0].payload;
                      return (
                        <div className="bg-slate-900/95 border border-slate-800 p-3 rounded shadow-xl font-mono text-[11px] text-slate-300">
                          <p className="text-white font-bold border-b border-slate-800 pb-1 mb-1.5 uppercase">
                            Date: {label}
                          </p>
                          <div className="space-y-1">
                            <p className="flex justify-between gap-6">
                              <span className="text-slate-400">Total Requests:</span>
                              <span className="text-blue-400 font-semibold">{data.total}</span>
                            </p>
                            <p className="flex justify-between gap-6">
                              <span className="text-slate-400">Approved Volume:</span>
                              <span className="text-emerald-400 font-semibold">{data.approved}</span>
                            </p>
                            <p className="flex justify-between gap-6">
                              <span className="text-slate-400">Blocked Fraud:</span>
                              <span className="text-red-500 font-semibold">{data.blocked}</span>
                            </p>
                            <p className="flex justify-between gap-6">
                              <span className="text-slate-400">Mean Risk Score:</span>
                              <span className="text-purple-400 font-semibold">{data.avgRiskScore}%</span>
                            </p>
                            <p className="flex justify-between gap-6 border-t border-slate-800 pt-1 mt-1">
                              <span className="text-slate-500">Day Financials:</span>
                              <span className="text-white">
                                {data.totalAmount.toLocaleString("en-US", {
                                  style: "currency",
                                  currency: "USD",
                                  maximumFractionDigits: 0,
                                })}
                              </span>
                            </p>
                          </div>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="total"
                  stroke="#3b82f6"
                  strokeWidth={2.5}
                  dot={{ r: 4, stroke: "#3b82f6", strokeWidth: 1, fill: "#0f172a" }}
                  activeDot={{ r: 6 }}
                  name="Total Transactions"
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="blocked"
                  stroke="#ef4444"
                  strokeWidth={2.5}
                  dot={{ r: 4, stroke: "#ef4444", strokeWidth: 1, fill: "#0f172a" }}
                  activeDot={{ r: 6 }}
                  name="Blocked Bots"
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="avgRisk"
                  stroke="#a855f7"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  dot={{ r: 3, stroke: "#a855f7", strokeWidth: 1, fill: "#0f172a" }}
                  name="Mean Risk Score"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="flex items-center gap-1.5 p-2 bg-slate-950/40 rounded border border-slate-850 font-mono text-[10px] text-slate-500">
            <Info className="w-3.5 h-3.5 text-blue-400" />
            <span>Dual-Axial Mode Enabled: Metric counts map on primary left axis; overall risk percent maps on right side.</span>
          </div>
        </section>

        {/* STACK FAILURE EVENTS AND FRAUD VECTOR WEIGHTS */}
        <section className="bg-slate-900 border border-slate-800 rounded p-5 flex flex-col gap-4">
          <div>
            <h3 className="text-sm font-semibold tracking-wide text-white uppercase font-mono flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-red-400 animate-pulse" />
              Precompiled Threat Vectors
            </h3>
            <p className="text-[11px] text-slate-400 font-mono mt-1">
              Active telemetry components flagged across checkout request payloads.
            </p>
          </div>

          <div className="h-80 w-full bg-slate-950/60 p-4 rounded border border-slate-850 flex items-center justify-center relative">
            {vectorStats.length === 0 ? (
              <div className="absolute inset-0 flex items-center justify-center font-mono text-xs text-slate-500 p-6 text-center">
                Baseline security checks active. No threat anomalies registered in system buffer yet. Try injecting "Robotic Bot Script" in telemetry simulator!
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={vectorStats}
                  layout="vertical"
                  margin={{ top: 5, right: 10, left: 10, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
                  <XAxis
                    type="number"
                    stroke="#64748b"
                    fontSize={10}
                    fontFamily="monospace"
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <YAxis
                    dataKey="name"
                    type="category"
                    stroke="#64748b"
                    fontSize={9}
                    fontFamily="monospace"
                    tickLine={false}
                    width={100}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        return (
                          <div className="bg-slate-900 border border-slate-800 p-2.5 rounded shadow-xl font-mono text-[10px] text-slate-300">
                            <span className="text-red-400 font-bold block mb-1">Threat Signal Failures</span>
                            <span className="text-slate-400">Occurrences: </span>
                            <span className="text-white font-bold">{payload[0].value}</span>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Bar
                    dataKey="count"
                    radius={[0, 4, 4, 0]}
                    barSize={15}
                    cursor="pointer"
                    onClick={(data) => setDrillDown(data.name === drillDown ? null : data.name)}
                  >
                    {vectorStats.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={entry.name === drillDown ? "#f97316" : "#ef4444"}
                        opacity={drillDown && entry.name !== drillDown ? 0.4 : 1}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="p-2.5 bg-red-950/20 border border-red-900/40 rounded flex items-center gap-2 font-mono text-[9px] text-red-300">
            <AlertTriangle className="w-4 h-4 text-red-400" />
            <span>Click any bar to drill into the transactions that triggered that threat vector.</span>
          </div>
        </section>

      </div>

      {/* ─── DRILL-DOWN PANEL ─── */}
      {drillDown && (
        <section className="bg-slate-900 border border-orange-500/40 rounded p-5 relative">
          {/* Header */}
          <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4 mb-4">
            <div className="flex items-center gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white font-mono uppercase tracking-wide">
                  Drill-Down: {drillDown}
                </h3>
                <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                  {drillDownTxs.length} transaction{drillDownTxs.length !== 1 ? "s" : ""} triggered this vector
                </p>
              </div>
            </div>
            <button
              onClick={() => setDrillDown(null)}
              className="text-slate-500 hover:text-white transition-colors p-1 rounded hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {drillDownTxs.length === 0 ? (
            <p className="text-slate-500 font-mono text-xs">No transactions found for this vector.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-500 text-[10px] uppercase tracking-wider">
                    <th className="py-2 px-3">TX ID</th>
                    <th className="py-2 px-3">Timestamp</th>
                    <th className="py-2 px-3">Cardholder</th>
                    <th className="py-2 px-3 text-right">Amount</th>
                    <th className="py-2 px-3 text-center">Risk Score</th>
                    <th className="py-2 px-3 text-center">Decision</th>
                    <th className="py-2 px-3">Vectors Detected</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-850">
                  {drillDownTxs.map((tx) => {
                    const riskScore = tx.tiers.tier3?.output?.riskScore ?? tx.tiers.tier5?.output?.auditScore ?? 10;
                    const riskLevel = tx.tiers.tier3?.output?.riskLevel ?? "LOW";
                    const t5Vectors: string[] = tx.tiers.tier5?.output?.fraudVectorsFound ?? [];
                    const t3Analysis = tx.tiers.tier3?.output?.telemetryAnalysis;
                    const localVectors: string[] = [];
                    if (t3Analysis?.keystrokeAnomaly) localVectors.push("Robotic Keystrokes");
                    if (t3Analysis?.mousePatternAnomaly) localVectors.push("Bot Mouse");
                    if (t3Analysis?.speedAnomaly) localVectors.push("Superhuman WPM");
                    const allVectors = [...localVectors, ...t5Vectors];

                    const decisionStyle =
                      tx.finalDecision === "DECLINED"
                        ? "text-red-400 border-red-500/30 bg-red-500/10"
                        : tx.finalDecision === "REVIEW_QUEUE"
                        ? "text-amber-400 border-amber-500/30 bg-amber-500/10"
                        : "text-emerald-400 border-emerald-500/30 bg-emerald-500/10";

                    const scoreColor =
                      riskScore >= 75 ? "text-red-400" : riskScore >= 45 ? "text-amber-400" : "text-emerald-400";

                    return (
                      <tr key={tx.id} className="hover:bg-slate-950/30 transition-colors">
                        <td className="py-2.5 px-3">
                          <button
                            onClick={() => setModalTx(tx)}
                            className="font-semibold text-orange-300 uppercase hover:text-orange-100 hover:underline underline-offset-2 cursor-pointer transition-colors font-mono text-xs"
                          >
                            {tx.id}
                          </button>
                        </td>
                        <td className="py-2.5 px-3 text-slate-400 text-[10px]">
                          {new Date(tx.timestamp).toLocaleString("en-US", {
                            month: "short", day: "2-digit",
                            hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC",
                          })} UTC
                        </td>
                        <td className="py-2.5 px-3 text-slate-200">{tx.checkoutData.name}</td>
                        <td className="py-2.5 px-3 text-right text-white font-semibold">
                          {tx.checkoutData.amount.toLocaleString("en-US", { style: "currency", currency: "USD" })}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className={`font-bold ${scoreColor}`}>{riskScore}</span>
                          <span className="text-slate-600"> / 100</span>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className={`py-0.5 px-2 rounded text-[10px] font-semibold uppercase border ${decisionStyle}`}>
                            {tx.finalDecision}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap gap-1">
                            {allVectors.length === 0 ? (
                              <span className="text-slate-600 text-[10px]">—</span>
                            ) : allVectors.map((v, i) => (
                              <span
                                key={i}
                                className={`text-[9px] px-1.5 py-0.5 rounded font-mono border ${
                                  v === drillDown || v.toLowerCase().includes(drillDown?.toLowerCase().split(" ")[0] ?? "")
                                    ? "bg-orange-500/20 border-orange-500/40 text-orange-300"
                                    : "bg-slate-800 border-slate-700 text-slate-400"
                                }`}
                              >
                                {v}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* ─── LIVE CASE CHRONICLE GRID ─── */}
      <section className="bg-slate-900 border border-slate-800 rounded p-5">
        <div className="flex flex-col md:flex-row justify-between md:items-center gap-3 border-b border-slate-800 pb-4 mb-4">
          <div>
            <h3 className="text-sm font-semibold tracking-wide text-white uppercase font-mono flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-400" />
              Live Security Audited Chronic Ledger
            </h3>
            <p className="text-[11px] text-slate-400 font-mono mt-0.5">
              Audited transaction records indexed with biometric anomalies and AI verification statuses.
            </p>
          </div>
          <p className="text-[10px] font-mono text-slate-500 bg-slate-950 border border-slate-850 py-1.5 px-3 rounded">
            Security Buffer Pool: <span className="text-cyan-400">{transactions.length} Transactions</span>
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-850 text-slate-500 text-[10px] uppercase tracking-wider">
                <th className="py-2.5 px-3">Transaction ID</th>
                <th className="py-2.5 px-3">Date / Timestamp</th>
                <th className="py-2.5 px-3">Cardholder Name</th>
                <th className="py-2.5 px-3">Billing City</th>
                <th className="py-2.5 px-3 text-right">Amount</th>
                <th className="py-2.5 px-3 text-center">Threat Index</th>
                <th className="py-2.5 px-3 text-center">Gateway Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-850 text-slate-350">
              {transactions.map((tx) => {
                const threatIndex =
                  tx.tiers.tier3?.output?.riskScore ??
                  tx.tiers.tier5?.output?.auditScore ??
                  10;
                
                let chipStyle = "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20";
                if (tx.finalDecision === "DECLINED") {
                  chipStyle = "bg-red-500/15 text-red-500 border border-red-500/20 font-bold";
                } else if (tx.finalDecision === "REVIEW_QUEUE") {
                  chipStyle = "bg-amber-500/10 text-amber-400 border border-amber-500/20";
                }

                return (
                  <tr key={tx.id} className="hover:bg-slate-950/20 transition-colors">
                    <td className="py-3 px-3 font-semibold text-white uppercase">{tx.id}</td>
                    <td className="py-3 px-3 text-[11px] text-slate-400">
                      {new Date(tx.timestamp).toLocaleString("en-US", {
                        month: "short",
                        day: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                        hour12: false,
                        timeZone: "UTC"
                      })} (UTC)
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5 text-slate-200">
                        <User className="w-3.5 h-3.5 text-slate-500" />
                        <span>{tx.checkoutData.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-400">{tx.checkoutData.city}</td>
                    <td className="py-3 px-3 text-right font-semibold text-white">
                      {tx.checkoutData.amount.toLocaleString("en-US", {
                        style: "currency",
                        currency: tx.checkoutData.currency || "USD"
                      })}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center justify-center gap-2">
                        <div className="w-16 bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                          <div
                            className={`h-full rounded-full ${
                              threatIndex > 70
                                ? "bg-red-500"
                                : threatIndex > 30
                                ? "bg-amber-500"
                                : "bg-emerald-500"
                            }`}
                            style={{ width: `${threatIndex}%` }}
                          ></div>
                        </div>
                        <span className={`text-[10px] font-bold ${
                          threatIndex > 70 ? "text-red-450 text-red-400" : (threatIndex > 30 ? "text-amber-400" : "text-emerald-400")
                        }`}>
                          {threatIndex}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className={`py-1 px-2.5 rounded text-[10px] uppercase font-semibold ${chipStyle}`}>
                        {tx.finalDecision}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* ─── TRANSACTION INSPECTOR MODAL ─── */}
      {modalTx && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={() => setModalTx(null)}
        >
          <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" />
          <div
            className="relative bg-slate-900 border border-slate-700 rounded-lg w-full max-w-2xl max-h-[85vh] overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal header */}
            <div className="flex items-start justify-between p-4 border-b border-slate-800 sticky top-0 bg-slate-900 z-10">
              <div>
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="text-sm font-mono font-bold text-white uppercase tracking-wider">
                    {modalTx.id.toUpperCase()}
                  </span>
                  <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border uppercase ${
                    modalTx.finalDecision === "DECLINED"
                      ? "text-red-400 border-red-500/30 bg-red-500/10"
                      : modalTx.finalDecision === "REVIEW_QUEUE"
                      ? "text-amber-400 border-amber-500/30 bg-amber-500/10"
                      : "text-emerald-400 border-emerald-500/30 bg-emerald-500/10"
                  }`}>
                    {modalTx.finalDecision}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 font-mono">
                  {modalTx.checkoutData.name} · {modalTx.checkoutData.amount.toLocaleString("en-US", { style: "currency", currency: "USD" })} · {new Date(modalTx.timestamp).toLocaleString("en-US", { month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" })} UTC
                </p>
              </div>
              <button
                onClick={() => setModalTx(null)}
                className="text-slate-500 hover:text-white transition-colors p-1 rounded hover:bg-slate-800 flex-shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 font-mono text-xs">

              {/* Tier 3 — Risk Analysis */}
              <div className="bg-slate-950 border border-amber-900/30 rounded p-3.5">
                <div className="text-[9px] uppercase tracking-widest text-amber-400 font-bold mb-2.5 border-b border-slate-800 pb-1.5">
                  Tier 3 — Biometric Risk Analysis
                </div>
                <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Risk Score</span>
                    <span className={`font-bold ${
                      (modalTx.tiers.tier3?.output?.riskScore ?? 0) >= 75 ? "text-red-400"
                      : (modalTx.tiers.tier3?.output?.riskScore ?? 0) >= 45 ? "text-amber-400"
                      : "text-emerald-400"
                    }`}>
                      {modalTx.tiers.tier3?.output?.riskScore ?? "—"} / 100
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Risk Level</span>
                    <span className="text-white">{modalTx.tiers.tier3?.output?.riskLevel ?? "—"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Decision</span>
                    <span className="text-white">{modalTx.tiers.tier3?.output?.decision ?? "—"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">AI Model</span>
                    <span className="text-slate-300 text-[10px]">{modalTx.tiers.tier3?.output?.aiModelUsed ?? "—"}</span>
                  </div>
                </div>
                {modalTx.tiers.tier3?.output?.telemetryAnalysis && (
                  <div className="mt-3 pt-2.5 border-t border-slate-800">
                    <div className="text-[9px] uppercase tracking-wider text-slate-500 mb-2">Telemetry Flags</div>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { key: "keystrokeAnomaly",   label: "Keystroke Anomaly" },
                        { key: "mousePatternAnomaly", label: "Mouse Pattern Anomaly" },
                        { key: "speedAnomaly",        label: "Speed Anomaly" },
                      ].map(({ key, label }) => {
                        const flagged = (modalTx.tiers.tier3?.output?.telemetryAnalysis as any)?.[key];
                        return (
                          <span key={key} className={`text-[10px] px-2 py-0.5 rounded border ${
                            flagged
                              ? "bg-red-500/15 border-red-500/30 text-red-400"
                              : "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
                          }`}>
                            {label}: {flagged ? "TRUE" : "false"}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}
                {modalTx.tiers.tier3?.details && (
                  <p className="mt-2.5 text-[10px] text-slate-400 leading-relaxed border-t border-slate-800 pt-2">
                    {modalTx.tiers.tier3.details}
                  </p>
                )}
              </div>

              {/* Tier 4 — Compliance */}
              <div className="bg-slate-950 border border-blue-900/30 rounded p-3.5">
                <div className="text-[9px] uppercase tracking-widest text-blue-400 font-bold mb-2.5 border-b border-slate-800 pb-1.5">
                  Tier 4 — Compliance Isolation Gate
                </div>
                <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Masked Card</span>
                    <span className="text-amber-300">{modalTx.maskedCard}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Encryption</span>
                    <span className="text-emerald-400">{modalTx.tiers.tier4?.output?.encryptionAlgorithm ?? "HMAC-SHA256"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">PCI Compliant</span>
                    <span className="text-emerald-400">{modalTx.tiers.tier4?.output?.isPciCompliant ? "Yes" : "—"}</span>
                  </div>
                </div>
              </div>

              {/* Tier 5 — Forensic Audit */}
              {modalTx.tiers.tier5 ? (
                <div className="bg-slate-950 border border-violet-900/30 rounded p-3.5">
                  <div className="text-[9px] uppercase tracking-widest text-violet-400 font-bold mb-2.5 border-b border-slate-800 pb-1.5">
                    Tier 5 — Forensic Audit
                  </div>
                  <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[11px] mb-3">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Audit Score</span>
                      <span className="text-white font-bold">{modalTx.tiers.tier5.output?.auditScore ?? "—"}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Audit Decision</span>
                      <span className={`font-semibold ${
                        modalTx.tiers.tier5.output?.auditDecision === "CONFIRMED_FRAUD" ? "text-red-400"
                        : modalTx.tiers.tier5.output?.auditDecision === "CONFIRM_SAFE" ? "text-emerald-400"
                        : "text-amber-400"
                      }`}>{modalTx.tiers.tier5.output?.auditDecision ?? "—"}</span>
                    </div>
                  </div>
                  {(modalTx.tiers.tier5.output?.fraudVectorsFound ?? []).length > 0 && (
                    <div className="mb-2.5">
                      <div className="text-[9px] uppercase tracking-wider text-slate-500 mb-1.5">Fraud Vectors</div>
                      <div className="flex flex-wrap gap-1.5">
                        {(modalTx.tiers.tier5.output?.fraudVectorsFound as string[]).map((v: string) => (
                          <span key={v} className="text-[10px] px-1.5 py-0.5 rounded bg-red-500/15 border border-red-500/30 text-red-400">
                            {v}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {modalTx.tiers.tier5.output?.geminiInsight && (
                    <p className="text-[10px] text-slate-400 leading-relaxed border-t border-slate-800 pt-2 italic">
                      "{modalTx.tiers.tier5.output.geminiInsight}"
                    </p>
                  )}
                </div>
              ) : (
                <div className="bg-slate-950 border border-slate-800 rounded p-3.5 text-slate-500 text-[11px]">
                  Tier 5 audit pending…
                </div>
              )}

            </div>
          </div>
        </div>
      )}

    </div>
  );
};

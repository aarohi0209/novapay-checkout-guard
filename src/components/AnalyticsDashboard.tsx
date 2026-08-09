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
  Area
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
  Info
} from "lucide-react";
import { TransactionRecord } from "../types";

interface AnalyticsDashboardProps {
  transactions: TransactionRecord[];
}

export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({ transactions }) => {
  const [hoveredDataPoint, setHoveredDataPoint] = useState<any | null>(null);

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
  const vectorStats = useMemo(() => {
    const counts: { [key: string]: number } = {
      "Tor Anonymizer Exit Node": 0,
      "Robotic Keystroke Durations": 0,
      "Uniform Mouse Coordinates": 0,
      "Clipboard Paste Attacks": 0,
      "Blacklisted VPN Subnet": 0,
      "Superhuman WPM Velocity": 0,
    };

    transactions.forEach((tx) => {
      // Direct telemetry warnings and flags
      const t3Analysis = tx.tiers.tier3?.output?.telemetryAnalysis;
      if (t3Analysis?.keystrokeAnomaly) {
        counts["Robotic Keystroke Durations"] += 1;
      }
      if (t3Analysis?.mousePatternAnomaly) {
        counts["Uniform Mouse Coordinates"] += 1;
      }
      if (t3Analysis?.speedAnomaly) {
        counts["Superhuman WPM Velocity"] += 1;
      }

      // Tier 5 advanced audit vectors
      const t5Vectors = tx.tiers.tier5?.output?.fraudVectorsFound || [];
      t5Vectors.forEach((v) => {
        if (v === "TOR_EXIT_NODE") counts["Tor Anonymizer Exit Node"] += 1;
        if (v === "ROBOTIC_BIOMETRICS") {
          counts["Robotic Keystroke Durations"] += 1;
          counts["Uniform Mouse Coordinates"] += 1;
        }
        if (v === "CLIPBOARD_PASTE_ATTACK") counts["Clipboard Paste Attacks"] += 1;
        if (v === "BLACKLISTED_SUBNET") counts["Blacklisted VPN Subnet"] += 1;
      });
    });

    return Object.entries(counts)
      .map(([name, count]) => ({ name, count }))
      .filter((item) => item.count > 0);
  }, [transactions]);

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
                  <Bar dataKey="count" fill="#ef4444" radius={[0, 4, 4, 0]} barSize={15} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="p-2.5 bg-red-950/20 border border-red-900/40 rounded flex items-center gap-2 font-mono text-[9px] text-red-300">
            <AlertTriangle className="w-4 h-4 text-red-400" />
            <span>Biometric sensors isolate keyboard/mouse rhythms below human thresholds.</span>
          </div>
        </section>

      </div>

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

    </div>
  );
};

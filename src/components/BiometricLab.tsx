import React, { useState, useMemo } from "react";
import { 
  Fingerprint, 
  Activity, 
  ShieldAlert, 
  ShieldCheck, 
  RefreshCw, 
  Info, 
  Zap, 
  TrendingUp, 
  MousePointer, 
  Sliders, 
  Layers 
} from "lucide-react";

export const BiometricLab: React.FC = () => {
  const [keystrokePreset, setKeystrokePreset] = useState<"natural" | "fatigued" | "bot" | "rapid">("natural");
  const [noiseLevel, setNoiseLevel] = useState<number>(15); // Percentage of noise for simulator

  // Calculates the typing timing series sequence dynamically
  const telemetryCurves = useMemo(() => {
    // We simulate 12 keystrokes
    const labels = ["K1", "K2", "K3", "K4", "K5", "K6", "K7", "K8", "K9", "K10", "K11", "K12"];
    
    // Human flight times are inherently high variance
    let humanBase: number[] = [];
    if (keystrokePreset === "natural") {
      humanBase = [98, 142, 85, 168, 110, 155, 92, 131, 102, 122, 89, 145];
    } else if (keystrokePreset === "fatigued") {
      humanBase = [160, 210, 155, 290, 180, 240, 165, 230, 175, 215, 150, 260];
    } else if (keystrokePreset === "rapid") {
      humanBase = [55, 78, 48, 92, 58, 85, 52, 70, 60, 66, 45, 82];
    } else {
      // Fallback
      humanBase = [100, 140, 90, 160, 110, 150, 90, 130, 100, 120, 80, 140];
    }

    // Apply manual sliders multiplier constraint
    const multiplier = 1 + (noiseLevel - 15) / 50; 
    const humanPoints = humanBase.map(v => Math.round(v * multiplier));

    // Robotic delays have EXACTLY 1ms intervals, or minor synthetic delays depending on sophistication
    // "A perfectly flat, zero-variance line showing robotic 1ms intervals."
    const botPoints = Array(12).fill(1); 

    // Stats calculations
    const calcMean = (arr: number[]) => arr.reduce((sum, v) => sum + v, 0) / arr.length;
    const calcStdDev = (arr: number[], mean: number) => {
      const sqDiff = arr.map(v => Math.pow(v - mean, 2));
      const avgSqDiff = sqDiff.reduce((sum, v) => sum + v, 0) / sqDiff.length;
      return Math.sqrt(avgSqDiff);
    };

    const hMean = calcMean(humanPoints);
    const hStdDev = calcStdDev(humanPoints, hMean);

    const bMean = calcMean(botPoints);
    const bStdDev = calcStdDev(botPoints, bMean);

    return {
      labels,
      human: humanPoints,
      bot: botPoints,
      humanStats: { mean: hMean, stdDev: hStdDev },
      botStats: { mean: bMean, stdDev: bStdDev }
    };
  }, [keystrokePreset, noiseLevel]);

  // Transform raw numerical values into SVG coordinate strings [400x120]
  const renderSVGPath = (points: number[], maxVal: number) => {
    if (points.length === 0) return "";
    const widthStep = 380 / (points.length - 1);
    
    // We map 0 -> 110 (SVG Y max) and maxVal -> 10 (SVG Y min)
    return points.map((p, index) => {
      const x = 10 + index * widthStep;
      // Normalizing with baseline offset
      let y = 110 - (p / maxVal) * 90;
      if (y < 10) y = 10;
      if (y > 110) y = 110;
      return `${index === 0 ? "M" : "L"} ${x},${y}`;
    }).join(" ");
  };

  const humanPath = renderSVGPath(telemetryCurves.human, 300);
  const botPath = "M 10,105 L 390,105"; // Perfectly flat at exactly 1ms (very low in comparison to max 300ms)

  return (
    <div className="col-span-12 flex flex-col gap-6 font-sans">
      
      {/* ─── LAB HEADER ─── */}
      <div className="bg-slate-900 border border-slate-800 rounded p-5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Fingerprint className="w-5 h-5 text-emerald-400" />
            <h2 className="text-sm font-semibold tracking-wide text-white uppercase font-mono">
              Biometric Signature & Diagnostics Lab
            </h2>
          </div>
          <p className="text-[11px] text-slate-400 font-mono mt-1 leading-relaxed">
            Forensic analysis workbench studying keystroke flight dynamics, mouse jitter, and automated replay patterns.
          </p>
        </div>

        {/* Quick Diagnostics Prescription */}
        <div className="flex items-center gap-3 bg-slate-950 px-4 py-2 rounded-lg border border-slate-850 font-mono text-[10px] w-full md:w-auto">
          <Layers className="w-4 h-4 text-cyan-400" />
          <div className="text-left">
            <div className="text-slate-500 uppercase tracking-tighter text-[9px]">Classification Metric</div>
            <div className="text-emerald-400 font-bold">Standard Deviation Threshold (σ &gt; 8ms)</div>
          </div>
        </div>
      </div>

      {/* ─── EXPERIMENT CONTROLS ─── */}
      <div className="bg-slate-900 border border-slate-800 rounded p-4 grid grid-cols-1 md:grid-cols-3 gap-5">
        <div>
          <label className="text-[10px] font-mono tracking-wider uppercase text-slate-500 block mb-1.5 flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-blue-400" />
            Select Human Behavior Profile
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(["natural", "fatigued", "rapid"] as const).map((preset) => (
              <button
                key={preset}
                onClick={() => setKeystrokePreset(preset)}
                className={`py-1 px-2.5 rounded text-[10px] font-mono uppercase cursor-pointer border text-center transition-all ${
                  keystrokePreset === preset
                    ? "bg-blue-600/15 border-blue-500 text-white font-bold"
                    : "bg-slate-950/40 border-slate-850 hover:bg-slate-900 text-slate-400"
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="text-[10px] font-mono tracking-wider uppercase text-slate-500 block mb-1.5">
            Biological Velocity Jitter: <span className="text-white font-semibold font-mono">{noiseLevel}%</span>
          </label>
          <input
            type="range"
            min="5"
            max="60"
            step="5"
            value={noiseLevel}
            onChange={(e) => setNoiseLevel(Number(e.target.value))}
            className="w-full accent-blue-500 bg-slate-950 rounded-lg cursor-pointer h-1 border border-slate-805"
          />
          <div className="flex justify-between text-[8px] text-slate-650 font-mono mt-1 text-slate-550">
            <span>LESS FLUCTUATION</span>
            <span>HIGH SCATTER</span>
          </div>
        </div>

        <div className="flex items-center gap-2 bg-slate-950 p-2.5 rounded border border-slate-850 font-mono text-[10px] text-slate-400">
          <Info className="w-4 h-4 text-amber-500 flex-shrink-0" />
          <span>
            <strong>Interactive Sandbox:</strong> Shift keyboard templates to watch how simulated flight time peaks automatically recalculate biological variance values.
          </span>
        </div>
      </div>

      {/* ─── SIDE-BY-SIDE SVG LINE CHARTS ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* HUMAN PLOT */}
        <div className="bg-slate-900 border border-slate-800 p-5 rounded relative overflow-hidden flex flex-col gap-3">
          <div className="absolute right-4 top-4 bg-emerald-500/5 py-1 px-2.5 rounded border border-emerald-500/20 text-emerald-400 uppercase text-[9px] font-mono font-semibold flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            ORGANIC HUMANOID
          </div>

          <div>
            <h3 className="text-xs font-semibold tracking-wide text-white uppercase font-mono flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-emerald-400" />
              Dynamic Keyboard Flight Curve (Human)
            </h3>
            <p className="text-[11px] text-slate-400 font-mono mt-1">
              High variance, biological delay distribution reflecting variable motor neuron intervals.
            </p>
          </div>

          {/* SVG GRID CANVAS */}
          <div className="h-44 w-full bg-slate-950 rounded border border-slate-850 p-3 pt-6 relative">
            <svg className="w-full h-full" viewBox="0 0 400 120" preserveAspectRatio="none">
              {/* Guides */}
              <line x1="5" y1="10" x2="395" y2="10" stroke="#1e293b" strokeDasharray="3 3"/>
              <line x1="5" y1="55" x2="395" y2="55" stroke="#1e293b" strokeDasharray="2 2"/>
              <line x1="5" y1="100" x2="395" y2="100" stroke="#1e293b" strokeDasharray="3 3"/>

              {/* Dynamic humans path */}
              <path
                d={humanPath}
                fill="none"
                stroke="#10b981"
                strokeWidth="2.5"
                className="transition-all duration-350"
              />

              {/* Scatter Points overlay */}
              {telemetryCurves.human.map((p, i) => {
                const x = 10 + i * (380 / (telemetryCurves.human.length - 1));
                const y = 110 - (p / 300) * 90;
                return (
                  <g key={i} className="group">
                    <circle
                      cx={x}
                      cy={y}
                      r="4"
                      fill="#047857"
                      stroke="#34d399"
                      strokeWidth="1.5"
                    />
                    <text
                      x={x}
                      y={y - 8}
                      fill="#94a3b8"
                      fontSize="7"
                      fontFamily="monospace"
                      textAnchor="middle"
                      className="opacity-80 font-semibold"
                    >
                      {p}ms
                    </text>
                  </g>
                );
              })}
            </svg>
            <div className="absolute left-3 bottom-1.5 text-[8px] text-slate-500 font-mono select-none">
              12 CONTINUOUS STROKE INTERVALS
            </div>
            <div className="absolute right-3 bottom-1.5 text-[8px] text-slate-450 font-mono select-none text-right">
              RANGE (0ms - 300ms)
            </div>
          </div>

          {/* Heuristics metrics card */}
          <div className="bg-slate-950 border border-slate-850 p-3 rounded grid grid-cols-2 gap-3 font-mono text-[11px]">
            <div>
              <span className="text-slate-500 text-[10px] block uppercase">Mathematical Mean (μ)</span>
              <span className="text-white font-semibold">{telemetryCurves.humanStats.mean.toFixed(1)} ms</span>
            </div>
            <div>
              <span className="text-slate-500 text-[10px] block uppercase">Standard Deviation (σ)</span>
              <span className="text-emerald-400 font-bold flex items-center gap-1">
                ± {telemetryCurves.humanStats.stdDev.toFixed(1)} ms 
                <span className="text-[9px] text-slate-500 font-normal">(SAFE)</span>
              </span>
            </div>
          </div>

          <div className="text-[10px] font-mono text-slate-500 leading-relaxed bg-emerald-950/10 border border-emerald-950/20 p-2.5 rounded">
            The biological profile displays strong velocity variability due to cognitive processing, phrase transitions, and muscle fatigue. Low risk.
          </div>
        </div>

        {/* ROBOT PLOT */}
        <div className="bg-slate-900 border border-slate-800 p-5 rounded relative overflow-hidden flex flex-col gap-3">
          <div className="absolute right-4 top-4 bg-red-500/10 py-1 px-2.5 rounded border border-red-500/20 text-red-500 uppercase text-[9px] font-mono font-semibold flex items-center gap-1 animate-pulse">
            <ShieldAlert className="w-3.5 h-3.5 text-red-500" />
            AUTOMATION EXPLOIT
          </div>

          <div>
            <h3 className="text-xs font-semibold tracking-wide text-white uppercase font-mono flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-red-400" />
              Dynamic Keyboard Flight Curve (Robotic Bot)
            </h3>
            <p className="text-[11px] text-slate-400 font-mono mt-1">
              Zero-variance flight times representing scripted database payload inputs.
            </p>
          </div>

          {/* SVG GRID CANVAS */}
          <div className="h-44 w-full bg-slate-1000 bg-slate-950 rounded border border-slate-850 p-3 pt-6 relative">
            <svg className="w-full h-full" viewBox="0 0 400 120" preserveAspectRatio="none">
              {/* Guides */}
              <line x1="5" y1="10" x2="395" y2="10" stroke="#1e293b" strokeDasharray="3 3"/>
              <line x1="5" y1="55" x2="395" y2="55" stroke="#1e293b" strokeDasharray="2 2"/>
              <line x1="5" y1="100" x2="395" y2="100" stroke="#1e293b" strokeDasharray="3 3"/>

              {/* Bot Flat Line path - set at exactly 1ms */}
              <path
                d={botPath}
                fill="none"
                stroke="#ef4444"
                strokeWidth="2.5"
              />

              {/* Scatter Points overlay */}
              {telemetryCurves.bot.map((p, i) => {
                const x = 10 + i * (380 / (telemetryCurves.bot.length - 1));
                const y = 105; // 1ms is very low, perfectly flat on canvas
                return (
                  <circle
                    key={i}
                    cx={x}
                    cy={y}
                    r="4"
                    fill="#991b1b"
                    stroke="#f87171"
                    strokeWidth="1.5"
                  />
                );
              })}
            </svg>
            {/* Absolute positioning tags inside chart */}
            <div className="absolute left-[38%] top-1/2 -translate-y-1 bg-red-950 border border-red-500/30 text-red-400 font-mono text-[9px] px-2 py-0.5 rounded shadow-lg select-none">
              CRITICAL: CHRONO REPLAY PATTERN (Interval = 1.00ms)
            </div>

            <div className="absolute left-3 bottom-1.5 text-[8px] text-slate-500 font-mono select-none">
              12 SYNTEX MACRO SUBMISSIONS
            </div>
            <div className="absolute right-3 bottom-1.5 text-[8px] text-slate-450 font-mono select-none text-right">
              RANGE (0ms - 1ms)
            </div>
          </div>

          {/* Heuristics metrics card */}
          <div className="bg-slate-950 border border-slate-850 p-3 rounded grid grid-cols-2 gap-3 font-mono text-[11px]">
            <div>
              <span className="text-slate-500 text-[10px] block uppercase">Mathematical Mean (μ)</span>
              <span className="text-white font-semibold">{telemetryCurves.botStats.mean.toFixed(1)} ms</span>
            </div>
            <div>
              <span className="text-slate-500 text-[10px] block uppercase">Standard Deviation (σ)</span>
              <span className="text-red-500 font-bold flex items-center gap-1 select-none">
                ± {telemetryCurves.botStats.stdDev.toFixed(2)} ms 
                <span className="text-[8px] bg-red-950 border border-red-900 border-opacity-40 text-red-400 px-1 rounded">BOT EXPLOIT</span>
              </span>
            </div>
          </div>

          <div className="text-[10px] font-mono text-slate-550 leading-relaxed bg-red-950/15 border border-red-950/25 p-2.5 rounded text-red-350">
            Absolute static latency patterns with mathematical zero-variance are physically impossible for human hands. Triggers instant firewall blocking action.
          </div>
        </div>

      </div>

    </div>
  );
};

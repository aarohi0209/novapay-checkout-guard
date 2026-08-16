import React from "react";
import { Shield, Sparkles, Activity, Cpu, Lock, Sun, Moon } from "lucide-react";
import { SystemStatus } from "../types";

interface HeaderProps {
  status: SystemStatus;
  isProcessing: boolean;
  lightMode?: boolean;
  onToggleLight?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ status, isProcessing, lightMode = false, onToggleLight }) => {
  return (
    <header className="bg-slate-900 border-b border-slate-800 text-white py-4 px-6 md:px-8 shadow-md sticky top-0 z-50">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
        {/* Company Identity */}
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="bg-blue-600 text-white p-2.5 rounded-lg shadow-inner flex items-center justify-center">
              <Shield className="w-6 h-6 animate-pulse text-blue-100" />
            </div>
            {isProcessing && (
              <span className="absolute -top-1 -right-1 flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
              </span>
            )}
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="font-sans font-bold text-xl tracking-tight text-white leading-none">
                NOVAPAY
              </h1>
              <span className="text-xs bg-blue-500/25 text-blue-400 border border-blue-500/30 px-1.5 py-0.5 rounded font-mono font-medium">
                Shield v2.5
              </span>
            </div>
            <p className="text-[11px] text-slate-400 font-mono tracking-wider mt-1">
              MULTI-AGENT CHECKOUT & REAL-TIME BIOMETRIC AUDIT
            </p>
          </div>
        </div>

        {/* Live System Status Pillars */}
        <div className="flex flex-wrap items-center justify-center md:justify-end gap-3 text-xs">
          {/* Tier 3 Sprint Status */}
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-2 flex items-center gap-2.5 min-w-[130px]">
            <Cpu className="w-4 h-4 text-cyan-400" />
            <div>
              <div className="text-[10px] text-slate-500 leading-none">T3 Risk Sprinter</div>
              <div className="font-medium font-mono text-slate-300 mt-0.5 mt-0.5 text-[11px]">
                {status.tier3Model === "Groq Llama-3-8B" ? "Llama-3-8B (Groq)" : "Local Heuristic"}
              </div>
            </div>
          </div>

          {/* Tier 4 PCI Compliant Status */}
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-2 flex items-center gap-2.5 min-w-[130px]">
            <Lock className="w-4 h-4 text-emerald-400" />
            <div>
              <div className="text-[10px] text-slate-500 leading-none">T4 Crypt Context</div>
              <div className="font-medium font-mono text-emerald-400 mt-0.5 text-[11px]">
                PCI Sealed (AES)
              </div>
            </div>
          </div>

          {/* Tier 5 Detective Status */}
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-2 flex items-center gap-2.5 min-w-[150px]">
            {status.geminiConnected ? (
              <Sparkles className="w-4 h-4 text-violet-400 animate-bounce" />
            ) : (
              <Activity className="w-4 h-4 text-amber-500" />
            )}
            <div>
              <div className="text-[10px] text-slate-500 leading-none">T5 Audit Agent</div>
              <div className="font-medium font-mono text-slate-300 mt-0.5 text-[11px] flex items-center gap-1">
                {status.geminiConnected ? (
                  <>
                    <span className="text-violet-400 font-semibold">Gemini 3.5</span>
                    <span className="text-[8px] bg-violet-500/20 text-violet-300 px-1 rounded border border-violet-500/30">Live</span>
                  </>
                ) : (
                  <>
                    <span>Sandbox Fallback</span>
                    <span className="text-[8px] bg-slate-800 text-slate-400 px-1 rounded">Local</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Core Service Connection State */}
          <div className="flex items-center gap-2 px-1 text-[11px] text-slate-400 font-mono">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span>SYSTEM LIVE (Port 3000)</span>
          </div>

          {/* Light / dark mode toggle */}
          {onToggleLight && (
            <button
              onClick={onToggleLight}
              title={lightMode ? "Switch to dark mode" : "Switch to light mode"}
              className="flex items-center justify-center w-8 h-8 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 transition-colors text-slate-400 hover:text-white"
            >
              {lightMode ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

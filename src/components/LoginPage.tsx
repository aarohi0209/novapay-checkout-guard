import React, { useState } from "react";
import { Shield, Mail, Lock, AlertCircle, User } from "lucide-react";

interface LoginPageProps {
  onLogin: (token: string, user: { id: string; name: string; email: string; role: string }) => void;
}

type Tab = "login" | "signup";

export const LoginPage: React.FC<LoginPageProps> = ({ onLogin }) => {
  const [tab, setTab]             = useState<Tab>("login");

  // Login fields
  const [email, setEmail]         = useState("");
  const [password, setPassword]   = useState("");

  // Sign up fields
  const [suName, setSuName]       = useState("");
  const [suEmail, setSuEmail]     = useState("");
  const [suPassword, setSuPassword] = useState("");
  const [suConfirm, setSuConfirm] = useState("");

  const [error, setError]         = useState<string | null>(null);
  const [loading, setLoading]     = useState(false);

  const resetErrors = () => setError(null);

  // ── Login ──────────────────────────────────────────────────────────
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    resetErrors();
    setLoading(true);
    try {
      const res  = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || "Login failed.");
      else onLogin(data.token, data.user);
    } catch {
      setError("Cannot reach server. Make sure the backend is running.");
    } finally {
      setLoading(false);
    }
  };

  // ── Sign Up ────────────────────────────────────────────────────────
  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    resetErrors();
    if (suPassword !== suConfirm) {
      setError("Passwords do not match.");
      return;
    }
    if (suPassword.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    setLoading(true);
    try {
      const res  = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: suName, email: suEmail, password: suPassword, role: "customer" }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || "Registration failed.");
      else onLogin(data.token, data.user);
    } catch {
      setError("Cannot reach server. Make sure the backend is running.");
    } finally {
      setLoading(false);
    }
  };

  // ── Demo quick-fill (login tab only) ──────────────────────────────
  const fillDemo = (role: "customer" | "admin" | "engineer" | "fraud_analyst" | "auditor") => {
    const creds = {
      customer:      { email: "customer@novapay.com",  password: "customer123" },
      admin:         { email: "admin@novapay.com",     password: "admin123" },
      engineer:      { email: "engineer@novapay.com",  password: "engineer123" },
      fraud_analyst: { email: "analyst@novapay.com",   password: "analyst123" },
      auditor:       { email: "auditor@novapay.com",   password: "auditor123" },
    };
    setEmail(creds[role].email);
    setPassword(creds[role].password);
    resetErrors();
  };

  const inputCls = "w-full bg-slate-800 border border-slate-600 rounded px-10 py-3 text-sm font-mono text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-colors";
  const labelCls = "block text-xs font-mono text-slate-400 uppercase tracking-wider mb-1";

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md">

        {/* Logo */}
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-3 mb-3">
            <Shield className="w-8 h-8 text-blue-500" />
            <span className="text-2xl font-mono font-bold text-white tracking-widest">NOVAPAY</span>
          </div>
          <p className="text-xs font-mono text-slate-400 uppercase tracking-wider">
            Multi-Agent Fraud Detection Platform
          </p>
        </div>

        {/* Card */}
        <div className="bg-slate-900 border border-slate-700 rounded-lg shadow-xl overflow-hidden">

          {/* Tab bar */}
          <div className="flex border-b border-slate-700">
            {(["login", "signup"] as Tab[]).map(t => (
              <button
                key={t}
                onClick={() => { setTab(t); resetErrors(); }}
                className={`flex-1 py-3 text-xs font-mono uppercase tracking-widest transition-colors ${
                  tab === t
                    ? "bg-slate-800 text-blue-400 border-b-2 border-blue-500"
                    : "text-slate-500 hover:text-slate-300"
                }`}
              >
                {t === "login" ? "Sign In" : "Create Account"}
              </button>
            ))}
          </div>

          <div className="p-8">

            {/* ── LOGIN FORM ── */}
            {tab === "login" && (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className={labelCls}>Email Address</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                      required className={inputCls} placeholder="you@novapay.com" />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input type="password" value={password} onChange={e => setPassword(e.target.value)}
                      required className={inputCls} placeholder="••••••••" />
                  </div>
                </div>

                {error && (
                  <div className="flex items-center gap-2 bg-red-950 border border-red-800 rounded px-3 py-2">
                    <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
                    <span className="text-xs font-mono text-red-400">{error}</span>
                  </div>
                )}

                <button type="submit" disabled={loading}
                  className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-500 text-white font-mono text-sm py-3 rounded transition-colors uppercase tracking-widest">
                  {loading ? "Authenticating..." : "Access System"}
                </button>

                <p className="text-xs font-mono text-slate-500 text-center">
                  New customer?{" "}
                  <button type="button" onClick={() => { setTab("signup"); resetErrors(); }}
                    className="text-blue-400 hover:text-blue-300 underline">
                    Create an account
                  </button>
                </p>
              </form>
            )}

            {/* ── SIGN UP FORM ── */}
            {tab === "signup" && (
              <form onSubmit={handleSignUp} className="space-y-4">
                <div className="bg-slate-800 border border-slate-700 rounded px-4 py-3 mb-2">
                  <p className="text-xs font-mono text-slate-300 uppercase tracking-wider mb-1">Customer Account</p>
                  <p className="text-xs font-mono text-slate-500 leading-relaxed">
                    Create a free account to make secure payments, track your transaction history, and receive payment confirmations.
                    Internal platform roles (Admin, Engineer, Analyst) are provisioned separately.
                  </p>
                </div>
                <div>
                  <label className={labelCls}>Full Name</label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input type="text" value={suName} onChange={e => setSuName(e.target.value)}
                      required className={inputCls} placeholder="Jane Smith" />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Email Address</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input type="email" value={suEmail} onChange={e => setSuEmail(e.target.value)}
                      required className={inputCls} placeholder="you@email.com" />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input type="password" value={suPassword} onChange={e => setSuPassword(e.target.value)}
                      required className={inputCls} placeholder="Min. 6 characters" />
                  </div>
                  <p className="text-xs font-mono text-slate-600 mt-1 ml-1">Minimum 6 characters required</p>
                </div>
                <div>
                  <label className={labelCls}>Confirm Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input type="password" value={suConfirm} onChange={e => setSuConfirm(e.target.value)}
                      required className={inputCls} placeholder="••••••••" />
                  </div>
                </div>

                {error && (
                  <div className="flex items-center gap-2 bg-red-950 border border-red-800 rounded px-3 py-2">
                    <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
                    <span className="text-xs font-mono text-red-400">{error}</span>
                  </div>
                )}

                <button type="submit" disabled={loading}
                  className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-500 text-white font-mono text-sm py-3 rounded transition-colors uppercase tracking-widest">
                  {loading ? "Creating Account..." : "Create Account"}
                </button>

                <p className="text-xs font-mono text-slate-600 text-center leading-relaxed">
                  By creating an account you agree that your session data is processed through NovaPay's fraud detection pipeline for security purposes.
                </p>

                <p className="text-xs font-mono text-slate-500 text-center">
                  Already have an account?{" "}
                  <button type="button" onClick={() => { setTab("login"); resetErrors(); }}
                    className="text-blue-400 hover:text-blue-300 underline">
                    Sign in
                  </button>
                </p>
              </form>
            )}

          </div>

          {/* Demo credentials — login tab only */}
          {tab === "login" && (
            <div className="px-8 pb-8 border-t border-slate-700 pt-6">
              <p className="text-xs font-mono text-slate-500 text-center uppercase tracking-wider mb-3">
                Demo Credentials
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {(["customer", "admin", "engineer", "fraud_analyst", "auditor"] as const).map(role => (
                  <button key={role} onClick={() => fillDemo(role)}
                    className="bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded px-4 py-2 text-xs font-mono text-slate-300 uppercase tracking-wider transition-colors">
                    {role}
                  </button>
                ))}
              </div>
              <p className="text-xs font-mono text-slate-600 text-center mt-2">
                Click a role to auto-fill credentials
              </p>
            </div>
          )}

        </div>
      </div>
    </div>
  );
};

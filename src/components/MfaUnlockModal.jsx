import React, { useEffect, useState } from "react";
import { KeyRound, Loader2, LogOut, ShieldCheck, Timer } from "lucide-react";
import { employeeMfaUnlock } from "../services/api";

export default function MfaUnlockModal({ token, profile, onUnlocked, onLogout }) {
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(30);

  useEffect(() => {
    const tick = () => {
      const rem = 30 - (Math.floor(Date.now() / 1000) % 30);
      setSecondsLeft(rem || 30);
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const code = otp.replace(/\D/g, "").slice(0, 6);
    if (code.length < 6) {
      setError("Enter the 6-digit code from Google Authenticator.");
      return;
    }
    setLoading(true);
    try {
      await employeeMfaUnlock(token, code);
      onUnlocked?.();
    } catch (err) {
      setError(err?.message || "Invalid 6-digit authenticator code.");
    } finally {
      setLoading(false);
    }
  };

  const initials = (profile?.full_name || profile?.employee_code || "GB")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900">
      <div className="w-full max-w-md rounded-3xl bg-white/95 dark:bg-slate-900/95 border border-indigo-200/60 dark:border-indigo-500/30 shadow-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col items-center text-center gap-3">
          <div className="relative">
            {profile?.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={profile.full_name}
                className="w-16 h-16 rounded-2xl object-cover border-2 border-indigo-500/40 shadow-md"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-brand-600 to-indigo-600 text-white font-extrabold text-xl flex items-center justify-center shadow-md">
                {initials}
              </div>
            )}
            <span className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center border-2 border-white dark:border-slate-900">
              <ShieldCheck className="w-4 h-4" />
            </span>
          </div>
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold uppercase tracking-wider">
              Session Inactive &gt; 1 Hour
            </span>
            <h1 className="mt-2 text-lg font-extrabold text-slate-900 dark:text-white">
              Welcome back, {profile?.full_name || "Employee"}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {profile?.employee_code} {profile?.position_label ? `• ${profile.position_label}` : ""}
            </p>
          </div>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 text-center leading-relaxed bg-slate-50 dark:bg-slate-800/70 rounded-2xl p-3 border border-slate-200 dark:border-slate-700/70">
          Your login stays saved on this device. Because this session was inactive for over 1 hour, verify your 6-digit{" "}
          <strong>Google Authenticator</strong> code to continue.
        </p>

        {error && (
          <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-brand-600" /> 6-Digit MFA Code
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500">
                <Timer className="w-3 h-3" /> {secondsLeft}s
              </span>
            </div>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="000000"
              className="w-full px-4 py-3.5 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-center text-2xl font-mono font-extrabold tracking-[0.45em] text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <button
            type="submit"
            disabled={loading || otp.length < 6}
            className="w-full py-3 rounded-2xl bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            Unlock Workspace
          </button>
        </form>

        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-center">
          <button
            type="button"
            onClick={onLogout}
            className="text-xs font-bold text-slate-500 hover:text-rose-600 inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out &amp; Switch Account
          </button>
        </div>
      </div>
    </div>
  );
}

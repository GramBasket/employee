import React, { useEffect, useState } from "react";
import { ArrowRight, Check, Coffee, Cookie, LogIn, LogOut, RotateCcw, Sparkles, UtensilsCrossed, X } from "lucide-react";

const BREAK_OPTIONS = [
  {
    id: "lunch",
    label: "Lunch Break",
    subtitle: "Refuel with a proper meal",
    icon: UtensilsCrossed,
    accent: "from-amber-500/20 to-orange-500/20 border-amber-400/40 text-amber-700 dark:text-amber-300",
  },
  {
    id: "tea",
    label: "Tea / Coffee",
    subtitle: "Quick warm beverage recharge",
    icon: Coffee,
    accent: "from-emerald-500/20 to-teal-500/20 border-emerald-400/40 text-emerald-700 dark:text-emerald-300",
  },
  {
    id: "snack",
    label: "Snack Break",
    subtitle: "Short energy boost bite",
    icon: Cookie,
    accent: "from-pink-500/20 to-rose-500/20 border-pink-400/40 text-pink-700 dark:text-pink-300",
  },
  {
    id: "custom",
    label: "Custom Break",
    subtitle: "Specify your own short break",
    icon: Sparkles,
    accent: "from-indigo-500/20 to-violet-500/20 border-indigo-400/40 text-indigo-700 dark:text-indigo-300",
  },
];

function CheckInVectorIllustration() {
  return (
    <svg viewBox="0 0 180 130" className="w-40 h-28 mx-auto drop-shadow-md" fill="none">
      <defs>
        <linearGradient id="ciSun" x1="20" y1="15" x2="160" y2="115" gradientUnits="userSpaceOnUse">
          <stop stopColor="#34D399" />
          <stop offset="1" stopColor="#0EA5E9" />
        </linearGradient>
        <linearGradient id="ciBadge" x1="55" y1="30" x2="125" y2="100" gradientUnits="userSpaceOnUse">
          <stop stopColor="#10B981" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
      <circle cx="90" cy="65" r="54" fill="url(#ciSun)" fillOpacity="0.14" className="animate-pulse" />
      <circle cx="90" cy="65" r="42" stroke="url(#ciSun)" strokeWidth="2.5" strokeDasharray="6 6" />
      <circle cx="90" cy="65" r="32" fill="url(#ciBadge)" />
      {/* Sunrise horizon + rays */}
      <path d="M36 96H144" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" strokeOpacity="0.55" />
      <path d="M90 12V20M52 26L58 32M128 26L122 32" stroke="#10B981" strokeWidth="3" strokeLinecap="round" />
      {/* Clock / Check-in checkmark */}
      <path
        d="M76 66L86 76L106 54"
        stroke="#FFFFFF"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="136" cy="40" r="7" fill="#FBBF24" />
      <circle cx="44" cy="46" r="4.5" fill="#38BDF8" />
    </svg>
  );
}

function CheckOutVectorIllustration() {
  return (
    <svg viewBox="0 0 180 130" className="w-40 h-28 mx-auto drop-shadow-md" fill="none">
      <defs>
        <linearGradient id="coMoon" x1="30" y1="20" x2="150" y2="110" gradientUnits="userSpaceOnUse">
          <stop stopColor="#818CF8" />
          <stop offset="1" stopColor="#F43F5E" />
        </linearGradient>
        <linearGradient id="coCard" x1="55" y1="30" x2="125" y2="100" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6366F1" />
          <stop offset="1" stopColor="#EC4899" />
        </linearGradient>
      </defs>
      <circle cx="90" cy="65" r="54" fill="url(#coMoon)" fillOpacity="0.14" className="animate-pulse" />
      <circle cx="90" cy="65" r="42" stroke="url(#coMoon)" strokeWidth="2.5" strokeDasharray="6 6" />
      <circle cx="90" cy="65" r="32" fill="url(#coCard)" />
      {/* Doorway + exit arrow */}
      <path
        d="M78 52H72C69.8 52 68 53.8 68 56V74C68 76.2 69.8 78 72 78H78"
        stroke="#FFFFFF"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path d="M84 65H110M102 57L110 65L102 73" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M36 96H144" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" strokeOpacity="0.55" />
      <circle cx="44" cy="40" r="6" fill="#A78BFA" />
      <circle cx="137" cy="48" r="4.5" fill="#FB7185" />
    </svg>
  );
}

export function AttendanceConfirmModal({
  open,
  mode, // "check_in" | "re_check_in" | "check_out"
  fullName,
  shiftLabel,
  checkInTime,
  breakUsedMinutes = 0,
  busy = false,
  onCancel,
  onConfirm,
}) {
  const [liveTime, setLiveTime] = useState(() => new Date());

  useEffect(() => {
    if (!open) return undefined;
    setLiveTime(new Date());
    const id = setInterval(() => setLiveTime(new Date()), 1000);
    return () => clearInterval(id);
  }, [open]);

  if (!open) return null;

  const isOut = mode === "check_out";
  const isReCheckIn = mode === "re_check_in";
  const clockStr = liveTime.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-md animate-fadeIn"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative w-full max-w-md rounded-3xl border border-white/40 dark:border-white/15 bg-white/90 dark:bg-slate-900/90 backdrop-blur-2xl shadow-2xl p-6 text-slate-900 dark:text-slate-100 animate-scaleIn">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="absolute right-4 top-4 w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition"
          aria-label="Close confirmation"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="pt-1 pb-2">
          {isOut ? <CheckOutVectorIllustration /> : <CheckInVectorIllustration />}
        </div>

        <div className="text-center space-y-2 mt-1">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider ${
              isOut
                ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-400/30"
                : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-400/30"
            }`}
          >
            {isOut ? (
              <><LogOut className="w-3.5 h-3.5" /> Ready to Wrap Up?</>
            ) : isReCheckIn ? (
              <><RotateCcw className="w-3.5 h-3.5" /> Resume Your Shift</>
            ) : (
              <><LogIn className="w-3.5 h-3.5" /> Start Your Shift</>
            )}
          </span>

          <h3 className="text-xl font-extrabold tracking-tight">
            {isOut
              ? "Confirm Check-Out"
              : isReCheckIn
              ? "Confirm Re-Check-In"
              : "Confirm Check-In"}
          </h3>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {isOut
              ? `Signing off for now, ${fullName}? Your worked hours will be saved safely — and if your shift is still active, you can check back in later if needed.`
              : isReCheckIn
              ? `Welcome back, ${fullName}! Checking back into your active shift will seamlessly continue today's attendance hours.`
              : `Great to see you, ${fullName}! Ready to clock in and make today productive?`}
          </p>
        </div>

        <div className="mt-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/70 bg-slate-50/80 dark:bg-slate-800/60 p-3.5 text-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400">Current Time</span>
            <span className="font-bold tabular-nums text-slate-900 dark:text-white">{clockStr}</span>
          </div>
          {shiftLabel && (
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">Shift</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">{shiftLabel}</span>
            </div>
          )}
          {checkInTime && (
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">Check-In Time</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">{checkInTime}</span>
            </div>
          )}
          {isOut && breakUsedMinutes > 0 && (
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">Break Used</span>
              <span className="font-semibold text-amber-600 dark:text-amber-300">{breakUsedMinutes}m</span>
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300/80 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`flex-1 px-4 py-2.5 rounded-xl text-sm font-bold text-white shadow-lg transition transform active:scale-[0.98] disabled:opacity-60 ${
              isOut
                ? "bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-600 hover:to-pink-700"
                : "bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700"
            }`}
          >
            {busy ? "Processing..." : isOut ? "Yes, Check Out" : isReCheckIn ? "Yes, Check Back In" : "Yes, Check In"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function BreakPickerModal({
  open,
  breakUsedMinutes = 0,
  busy = false,
  onCancel,
  onConfirm,
}) {
  const [selectedType, setSelectedType] = useState("tea");
  const [customReason, setCustomReason] = useState("");

  useEffect(() => {
    if (open) {
      setSelectedType("tea");
      setCustomReason("");
    }
  }, [open]);

  if (!open) return null;

  const canSubmit = selectedType !== "custom" || customReason.trim().length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-md animate-fadeIn"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative w-full max-w-md rounded-3xl border border-white/40 dark:border-white/15 bg-white/90 dark:bg-slate-900/90 backdrop-blur-2xl shadow-2xl p-6 text-slate-900 dark:text-slate-100 animate-scaleIn">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="absolute right-4 top-4 w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition"
          aria-label="Close break selector"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-400/30">
            <Coffee className="w-3.5 h-3.5" /> Take a Breather
          </div>
          <h3 className="text-xl font-extrabold tracking-tight pt-1">Choose Break Type</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Minimum 30 mins and maximum 60 mins break allowed per shift (under 30m or over 60m marks Half Day).
            {breakUsedMinutes > 0 ? ` • Used so far: ${breakUsedMinutes}m` : ""}
          </p>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          {BREAK_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = selectedType === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedType(opt.id)}
                className={`relative text-left p-3.5 rounded-2xl border transition-all duration-200 ${
                  active
                    ? `bg-gradient-to-br ${opt.accent} ring-2 ring-brand-500/60 scale-[1.01]`
                    : "border-slate-200/80 dark:border-slate-700/70 bg-slate-50/70 dark:bg-slate-800/50 hover:border-slate-300 dark:hover:border-slate-600"
                }`}
              >
                {active && (
                  <span className="absolute right-2.5 top-2.5 w-5 h-5 rounded-full bg-brand-600 text-white flex items-center justify-center">
                    <Check className="w-3 h-3" />
                  </span>
                )}
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-white/70 dark:bg-slate-900/60 flex items-center justify-center">
                    <Icon className="w-4 h-4 opacity-90" />
                  </div>
                </div>
                <p className="mt-2 font-bold text-sm">{opt.label}</p>
                <p className="text-[11px] opacity-75 leading-snug mt-0.5">{opt.subtitle}</p>
              </button>
            );
          })}
        </div>

        {selectedType === "custom" && (
          <div className="mt-3">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Custom Break Reason
            </label>
            <input
              type="text"
              maxLength={60}
              value={customReason}
              onChange={(e) => setCustomReason(e.target.value)}
              placeholder="e.g., Personal call, Eye rest, Quick errand..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              autoFocus
            />
          </div>
        )}

        <div className="mt-5 flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300/80 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || !canSubmit}
            onClick={() =>
              onConfirm({
                break_type: selectedType,
                break_label:
                  selectedType === "custom"
                    ? customReason.trim()
                    : BREAK_OPTIONS.find((o) => o.id === selectedType)?.label || "Break",
              })
            }
            className="flex-1 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white text-sm font-bold shadow-lg transition transform active:scale-[0.98] disabled:opacity-50"
          >
            {busy ? "Starting..." : "Start Break"}
          </button>
        </div>
      </div>
    </div>
  );
}

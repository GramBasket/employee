import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, HelpCircle, MessageSquareText, X } from "lucide-react";

/**
 * Global in-platform dialog bridge (replaces browser alert/confirm/prompt across the app).
 * Works cleanly both inside React handlers and async utility callbacks without ever invoking Chrome native popups.
 */
let _openDialogImpl = null;
let _pushToastImpl = null;

export function showPlatformAlert(message, { title = "Notice", tone = "info" } = {}) {
  const text = String(message || "");
  if (!_openDialogImpl) {
    return Promise.resolve();
  }
  return _openDialogImpl({
    mode: "alert",
    title,
    message: text,
    tone,
  });
}

export function showPlatformToast(message, tone = "info") {
  const text = String(message || "");
  if (_pushToastImpl) {
    _pushToastImpl({ message: text, tone });
    return;
  }
  showPlatformAlert(text, { tone });
}

export function showPlatformConfirm(
  message,
  { title = "Confirm Action", confirmLabel = "Confirm", cancelLabel = "Cancel", tone = "warning" } = {}
) {
  if (!_openDialogImpl) return Promise.resolve(false);
  return _openDialogImpl({
    mode: "confirm",
    title,
    message: String(message || ""),
    confirmLabel,
    cancelLabel,
    tone,
  });
}

export function showPlatformPrompt(
  message,
  defaultValue = "",
  {
    title = "Input Required",
    placeholder = "Enter details...",
    confirmLabel = "Submit",
    cancelLabel = "Cancel",
    multiline = false,
    required = false,
  } = {}
) {
  if (!_openDialogImpl) return Promise.resolve(null);
  return _openDialogImpl({
    mode: "prompt",
    title,
    message: String(message || ""),
    defaultValue: String(defaultValue ?? ""),
    placeholder,
    confirmLabel,
    cancelLabel,
    multiline,
    required,
  });
}

export function PlatformDialogHost({ children }) {
  const [queue, setQueue] = useState([]);
  const [toasts, setToasts] = useState([]);
  const [inputVal, setInputVal] = useState("");
  const [validationErr, setValidationErr] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    _openDialogImpl = (spec) =>
      new Promise((resolve) => {
        setQueue((prev) => [...prev, { ...spec, resolve, id: Date.now() + Math.random() }]);
      });
    _pushToastImpl = ({ message, tone = "info" }) => {
      const id = Date.now() + Math.random();
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    };
    return () => {
      _openDialogImpl = null;
      _pushToastImpl = null;
    };
  }, []);

  const current = queue[0] || null;

  useEffect(() => {
    if (current?.mode === "prompt") {
      setInputVal(current.defaultValue ?? "");
      setValidationErr("");
      setTimeout(() => {
        inputRef.current?.focus();
      }, 40);
    } else {
      setValidationErr("");
    }
  }, [current?.id]);

  const closeCurrent = (result) => {
    if (!current) return;
    current.resolve(result);
    setQueue((prev) => prev.slice(1));
  };

  const handleConfirmOrSubmit = (e) => {
    if (e) e.preventDefault();
    if (!current) return;
    if (current.mode === "prompt") {
      const trimmed = inputVal;
      if (current.required && !trimmed.trim()) {
        setValidationErr("Please enter a value before submitting.");
        return;
      }
      closeCurrent(trimmed);
      return;
    }
    if (current.mode === "confirm") {
      closeCurrent(true);
      return;
    }
    closeCurrent(undefined);
  };

  return (
    <>
      {children}

      {/* Floating Platform Toasts */}
      {toasts.length > 0 && (
        <div className="fixed top-4 right-4 z-[120] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-3 sm:px-0">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto rounded-2xl border px-4 py-3 shadow-xl backdrop-blur-md text-xs font-bold flex items-start gap-2.5 ${
                t.tone === "error"
                  ? "bg-rose-50/95 border-rose-200 text-rose-800 dark:bg-rose-950/95 dark:border-rose-800 dark:text-rose-200"
                  : t.tone === "success"
                  ? "bg-emerald-50/95 border-emerald-200 text-emerald-800 dark:bg-emerald-950/95 dark:border-emerald-800 dark:text-emerald-200"
                  : "bg-white/95 border-slate-200 text-slate-800 dark:bg-slate-900/95 dark:border-slate-700 dark:text-slate-100"
              }`}
            >
              {t.tone === "error" ? (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              )}
              <span className="flex-1 whitespace-pre-wrap">{t.message}</span>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                className="opacity-60 hover:opacity-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* In-Platform Modal Dialog (Replaces alert / confirm / prompt) */}
      {current && (
        <div
          className="fixed inset-0 z-[130] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => closeCurrent(current.mode === "prompt" ? null : current.mode === "confirm" ? false : undefined)}
        >
          <form
            onSubmit={handleConfirmOrSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-5 sm:p-6 space-y-4 text-xs animate-scaleIn"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    current.tone === "error"
                      ? "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300"
                      : current.mode === "confirm"
                      ? "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300"
                      : current.mode === "prompt"
                      ? "bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-indigo-300"
                      : "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300"
                  }`}
                >
                  {current.mode === "prompt" ? (
                    <MessageSquareText className="w-4 h-4" />
                  ) : current.mode === "confirm" ? (
                    <HelpCircle className="w-4 h-4" />
                  ) : (
                    <AlertCircle className="w-4 h-4" />
                  )}
                </div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {current.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() =>
                  closeCurrent(current.mode === "prompt" ? null : current.mode === "confirm" ? false : undefined)
                }
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
              {current.message}
            </p>

            {current.mode === "prompt" && (
              <div className="space-y-1.5">
                {current.multiline ? (
                  <textarea
                    ref={inputRef}
                    rows={3}
                    value={inputVal}
                    onChange={(e) => {
                      setInputVal(e.target.value);
                      setValidationErr("");
                    }}
                    placeholder={current.placeholder}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-brand-500"
                  />
                ) : (
                  <input
                    ref={inputRef}
                    type="text"
                    value={inputVal}
                    onChange={(e) => {
                      setInputVal(e.target.value);
                      setValidationErr("");
                    }}
                    placeholder={current.placeholder}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-brand-500"
                  />
                )}
                {validationErr && (
                  <div className="text-[11px] font-bold text-rose-600">{validationErr}</div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              {current.mode !== "alert" && (
                <button
                  type="button"
                  onClick={() =>
                    closeCurrent(current.mode === "prompt" ? null : false)
                  }
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {current.cancelLabel || "Cancel"}
                </button>
              )}
              <button
                type="submit"
                className={`px-4 py-2 rounded-xl text-white font-bold shadow-sm ${
                  current.tone === "error"
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-brand-600 hover:bg-brand-700"
                }`}
              >
                {current.mode === "alert" ? "OK" : current.confirmLabel || "Submit"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}

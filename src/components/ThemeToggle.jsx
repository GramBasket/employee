import React from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "../utils/theme";

const MODES = [
  { id: "light", label: "Light", Icon: Sun },
  { id: "dark", label: "Dark", Icon: Moon },
  { id: "system", label: "System", Icon: Monitor },
];

export default function ThemeToggle({ compact = false }) {
  const { theme, resolvedTheme, setTheme } = useTheme();

  return (
    <div
      role="group"
      aria-label="Color theme"
      title={`Theme: ${theme}${theme === "system" ? ` (${resolvedTheme})` : ""}`}
      className="no-print inline-flex items-center gap-0.5 p-1 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white/95 dark:bg-slate-900/95 shadow-sm backdrop-blur-md shrink-0"
    >
      {MODES.map(({ id, label, Icon }) => {
        const active = theme === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => setTheme(id)}
            aria-pressed={active}
            title={`Switch to ${label} theme`}
            className={`inline-flex items-center justify-center gap-1 rounded-lg font-bold transition-all ${
              compact ? "px-2 py-1 text-[10px]" : "px-2.5 py-1.5 text-xs"
            } ${
              active
                ? "bg-brand-600 text-white shadow-sm"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <Icon className={compact ? "w-3 h-3 shrink-0" : "w-3.5 h-3.5 shrink-0"} />
            <span className={compact ? "hidden sm:inline" : ""}>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

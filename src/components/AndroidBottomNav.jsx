import React from "react";
import { ClipboardList, Home, Menu, MessageSquare, Video } from "lucide-react";

export default function AndroidBottomNav({
  activeTab,
  onNavigate,
  onOpenMenu,
  unreadBadge = 0,
  pendingWorkCount = 0,
}) {
  const items = [
    { id: "dashboard", label: "Home", icon: Home },
    { id: "chat", label: "Chat", icon: MessageSquare, badge: unreadBadge },
    { id: "meet", label: "Meet", icon: Video },
    { id: "work_logs", label: "Tasks", icon: ClipboardList, badge: pendingWorkCount },
  ];

  return (
    <nav
      className="fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl border-t border-slate-200 dark:border-slate-800 px-2 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] flex items-center justify-around shadow-lg"
      aria-label="Android app navigation"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            className={`relative flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-2xl transition active:scale-95 ${
              active
                ? "text-brand-600 dark:text-indigo-400"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            <div
              className={`px-3.5 py-1 rounded-full transition ${
                active ? "bg-brand-50 dark:bg-indigo-950/70" : ""
              }`}
            >
              <Icon className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-bold">{item.label}</span>
            {item.badge > 0 && (
              <span className="absolute top-0.5 right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-extrabold flex items-center justify-center">
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
      <button
        type="button"
        onClick={onOpenMenu}
        className="flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-2xl text-slate-500 dark:text-slate-400 active:scale-95"
      >
        <div className="px-3.5 py-1 rounded-full">
          <Menu className="w-5 h-5" />
        </div>
        <span className="text-[10px] font-bold">More</span>
      </button>
    </nav>
  );
}

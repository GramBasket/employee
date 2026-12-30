import React from "react";
import { AlertTriangle, Download, Sparkles, X } from "lucide-react";

export default function AppUpdateBanner({ updateInfo, onDismiss }) {
  if (!updateInfo || (!updateInfo.force_update && !updateInfo.optional_update)) {
    return null;
  }

  const openDownload = () => {
    const url = updateInfo.download_url;
    if (url) {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  if (updateInfo.force_update) {
    return (
      <div className="fixed inset-0 z-[100] bg-slate-950/90 backdrop-blur-md p-4 flex items-center justify-center text-xs">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl border border-rose-300 dark:border-rose-800 shadow-2xl p-6 space-y-4 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-100 dark:bg-rose-950/70 text-rose-600 flex items-center justify-center">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <div className="inline-block px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 font-extrabold uppercase text-[10px]">
            Mandatory Major Update Required
          </div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            Update GramBasket Employee to v{updateInfo.latest_version}
          </h2>
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
            Your installed version (v{updateInfo.current_version}) is below the minimum required version
            (v{updateInfo.min_required_version}). Please download and install the latest update to continue.
          </p>
          {updateInfo.release_notes && (
            <div className="text-left p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
              <div className="font-bold text-[10px] uppercase text-slate-400 mb-1">What&apos;s New</div>
              {updateInfo.release_notes}
            </div>
          )}
          <button
            type="button"
            onClick={openDownload}
            className="w-full py-3 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg"
          >
            <Download className="w-4 h-4" /> Download Mandatory Update (v{updateInfo.latest_version})
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-indigo-600 text-white px-4 py-2.5 shadow-md flex flex-wrap items-center justify-between gap-2 text-xs">
      <div className="flex items-center gap-2 min-w-0">
        <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
        <span className="font-bold truncate">
          Minor Update v{updateInfo.latest_version} Available
        </span>
        {updateInfo.release_notes && (
          <span className="hidden sm:inline text-indigo-100 truncate">
            — {updateInfo.release_notes}
          </span>
        )}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={openDownload}
          className="px-3 py-1.5 rounded-xl bg-white text-indigo-700 font-extrabold inline-flex items-center gap-1"
        >
          <Download className="w-3.5 h-3.5" /> Update Now
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="p-1 rounded-lg hover:bg-white/15"
          title="Remind me later"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

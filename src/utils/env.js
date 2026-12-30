const rawBase = (import.meta.env.VITE_API_BASE || "/api/v1").trim();
const desktopFallback = (
  import.meta.env.VITE_DESKTOP_API_BASE || "http://127.0.0.1:8001/api/v1"
).trim();

function resolveApiBase() {
  if (typeof window !== "undefined") {
    const isDesktopHost =
      Boolean(window.gbtDesktop?.isElectron) || window.location?.protocol === "file:";
    if (isDesktopHost && rawBase.startsWith("/")) {
      return desktopFallback;
    }
    const isCapacitorNative =
      window.location?.hostname === "localhost" &&
      (window.location?.protocol === "capacitor:" ||
        (window.location?.protocol === "https:" && window.location?.port === ""));
    if (isCapacitorNative && rawBase.startsWith("/")) {
      return desktopFallback;
    }
  }
  return rawBase;
}

export const API_BASE = resolveApiBase();

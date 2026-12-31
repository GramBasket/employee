const rawBase = (import.meta.env.VITE_API_BASE || "/api/v1").trim();
const desktopFallback = (
  import.meta.env.VITE_DESKTOP_API_BASE || "https://employee-api.grambasket.in/api/v1"
).trim();
const envPublicUrl = (import.meta.env.VITE_PUBLIC_APP_URL || "").trim().replace(/\/+$/, "");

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

export function resolvePublicAppUrl() {
  if (envPublicUrl) {
    return envPublicUrl;
  }
  if (typeof window !== "undefined") {
    const proto = window.location?.protocol || "";
    const host = window.location?.hostname || "";
    if (
      Boolean(window.gbtDesktop?.isElectron) ||
      proto === "file:" ||
      proto === "capacitor:" ||
      host === "127.0.0.1"
    ) {
      return "https://employee.grambasket.in";
    }
    if (host === "localhost" && proto === "https:" && !window.location?.port) {
      return "https://employee.grambasket.in";
    }
    if (window.location?.origin) {
      return window.location.origin.replace(/\/+$/, "");
    }
  }
  return "https://employee.grambasket.in";
}

export function buildMeetShareUrl(callId) {
  if (!callId) return resolvePublicAppUrl();
  return `${resolvePublicAppUrl()}/meet/${encodeURIComponent(callId)}`;
}

export const API_BASE = resolveApiBase();
export const PUBLIC_APP_URL = resolvePublicAppUrl();

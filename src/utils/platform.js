export function isElectronApp() {
  if (typeof window === "undefined") return false;
  if (window.gbtDesktop?.isElectron) return true;
  const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
  return /electron/i.test(ua);
}

export function isNativeAndroidApp() {
  if (typeof window === "undefined") return false;
  try {
    if (window.Capacitor?.isNativePlatform?.()) {
      return window.Capacitor.getPlatform?.() === "android";
    }
  } catch {
    // ignore
  }
  const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
  return /android/i.test(ua) && Boolean(window.Capacitor);
}

export function getClientPlatform() {
  if (isNativeAndroidApp()) return "android";
  if (isElectronApp()) return "desktop";
  return "web";
}

import { API_BASE } from "./env";
import { isElectronApp, isNativeAndroidApp } from "./platform";

export const APP_VERSION = "1.0.5";

export function getAppDownloadUrl(platform) {
  return `${API_BASE}/employees/app/download/${platform}/`;
}

export async function checkAppUpdate() {
  let platform = "";
  if (isNativeAndroidApp()) platform = "android";
  else if (isElectronApp()) platform = "windows";
  if (!platform) return null;

  try {
    const res = await fetch(
      `${API_BASE}/employees/app/version/?platform=${platform}&current_version=${encodeURIComponent(APP_VERSION)}`
    );
    if (!res.ok) return null;
    const data = await res.json();
    return data;
  } catch {
    return null;
  }
}

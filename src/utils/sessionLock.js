export const TOKEN_KEY = "gbt_employee_token";
export const PROFILE_HINT_KEY = "gbt_employee_profile_hint";
export const LAST_ACTIVE_KEY = "gbt_emp_last_active_at_v1";
export const INACTIVITY_MFA_TIMEOUT_MS = 60 * 60 * 1000; // 1 hour

let lastActivityWriteMs = 0;

function readNativeBridgeAuth() {
  try {
    if (typeof window !== "undefined" && window.gbtDesktop?.getAuthStateSync) {
      const data = window.gbtDesktop.getAuthStateSync();
      if (data && typeof data === "object") return data;
    }
    if (typeof window !== "undefined" && window.AndroidAuthBridge?.loadAuth) {
      const raw = window.AndroidAuthBridge.loadAuth();
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    }
  } catch {
    // ignore native bridge error
  }
  return null;
}

function writeNativeBridgeAuth(state) {
  try {
    if (typeof window !== "undefined" && window.gbtDesktop?.setAuthState) {
      window.gbtDesktop.setAuthState(state);
    }
    if (typeof window !== "undefined" && window.AndroidAuthBridge?.saveAuth) {
      window.AndroidAuthBridge.saveAuth(JSON.stringify(state));
    }
  } catch {
    // ignore native bridge error
  }
}

export function hydratePersistentAuth() {
  let token = "";
  let profileHint = null;
  let lastActiveAt = 0;
  try {
    token = localStorage.getItem(TOKEN_KEY) || "";
    const rawHint = localStorage.getItem(PROFILE_HINT_KEY);
    if (rawHint) profileHint = JSON.parse(rawHint);
    const rawLast = Number(localStorage.getItem(LAST_ACTIVE_KEY) || "0");
    if (Number.isFinite(rawLast) && rawLast > 0) lastActiveAt = rawLast;
  } catch {
    // ignore storage read error
  }

  const nativeState = readNativeBridgeAuth();
  if (nativeState) {
    if (!token && nativeState.token) {
      token = nativeState.token;
      try {
        localStorage.setItem(TOKEN_KEY, token);
      } catch {}
    }
    if (!profileHint && nativeState.profileHint) {
      profileHint = nativeState.profileHint;
      try {
        localStorage.setItem(PROFILE_HINT_KEY, JSON.stringify(profileHint));
      } catch {}
    }
    const nativeLast = Number(nativeState.lastActiveAt || 0);
    if (nativeLast > lastActiveAt) {
      lastActiveAt = nativeLast;
      try {
        localStorage.setItem(LAST_ACTIVE_KEY, String(lastActiveAt));
      } catch {}
    }
  }

  return { token, profileHint, lastActiveAt };
}

export function persistAuthSession(token, profileHint = null) {
  const now = Date.now();
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    if (profileHint) localStorage.setItem(PROFILE_HINT_KEY, JSON.stringify(profileHint));
    localStorage.setItem(LAST_ACTIVE_KEY, String(now));
  } catch {
    // ignore
  }
  const existing = readNativeBridgeAuth() || {};
  writeNativeBridgeAuth({
    token: token || existing.token || "",
    profileHint: profileHint || existing.profileHint || null,
    lastActiveAt: now,
  });
  lastActivityWriteMs = now;
}

export function clearPersistentAuth() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(PROFILE_HINT_KEY);
    localStorage.removeItem(LAST_ACTIVE_KEY);
  } catch {
    // ignore
  }
  try {
    window.gbtDesktop?.clearAuthState?.();
    window.AndroidAuthBridge?.clearAuth?.();
  } catch {
    // ignore
  }
}

export function getLastActiveAt() {
  let val = 0;
  try {
    val = Number(localStorage.getItem(LAST_ACTIVE_KEY) || "0") || 0;
  } catch {
    val = 0;
  }
  const nativeState = readNativeBridgeAuth();
  const nativeLast = Number(nativeState?.lastActiveAt || 0) || 0;
  return Math.max(val, nativeLast);
}

export function recordSessionActivity(force = false) {
  const now = Date.now();
  if (!force && now - lastActivityWriteMs < 15000) return now;
  lastActivityWriteMs = now;
  let token = "";
  let profileHint = null;
  try {
    token = localStorage.getItem(TOKEN_KEY) || "";
    if (!token) return now;
    localStorage.setItem(LAST_ACTIVE_KEY, String(now));
    const rawHint = localStorage.getItem(PROFILE_HINT_KEY);
    if (rawHint) profileHint = JSON.parse(rawHint);
  } catch {
    // ignore
  }
  if (token) {
    writeNativeBridgeAuth({ token, profileHint, lastActiveAt: now });
  }
  return now;
}

export function isSessionMfaLockExpired() {
  const token = hydratePersistentAuth().token;
  if (!token) return false;
  const last = getLastActiveAt();
  if (!last) return false;
  return Date.now() - last > INACTIVITY_MFA_TIMEOUT_MS;
}

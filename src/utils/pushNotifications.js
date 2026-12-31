import { API_BASE } from "./env";
import { secureRequest } from "./networkCrypto";
import { getClientPlatform, isNativeAndroidApp } from "./platform";
import { playEmployeeNotificationChime } from "./sound";

const FCM_TOKEN_KEY = "gbt_emp_fcm_token_v1";

export function shouldEmitAlert(dedupeKey = "", title = "", body = "") {
  try {
    if (typeof window === "undefined") return true;
    const map = (window.__gbtAlertSeenMap = window.__gbtAlertSeenMap || new Map());
    const now = Date.now();
    for (const [k, ts] of map.entries()) {
      if (now - ts > 12000) map.delete(k);
    }
    const contentSig = `${String(title || "").trim()}|${String(body || "").trim().slice(0, 120)}`;
    if (dedupeKey && map.has(dedupeKey)) return false;
    if (contentSig !== "|" && map.has(contentSig)) return false;
    if (dedupeKey) map.set(dedupeKey, now);
    if (contentSig !== "|") map.set(contentSig, now);
    return true;
  } catch {
    return true;
  }
}

export async function registerEmployeePushToken(authToken, fcmToken, platform = getClientPlatform()) {
  if (!authToken || !fcmToken) return false;
  try {
    localStorage.setItem(FCM_TOKEN_KEY, fcmToken);
    const { ok } = await secureRequest(`${API_BASE}/employees/notifications/register-token/`, {
      method: "POST",
      token: authToken,
      bodyObj: {
        token: fcmToken,
        platform,
        device_label: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 140) : "",
      },
      encryptRequest: true,
      encryptResponse: true,
      apiBase: API_BASE,
    });
    return ok;
  } catch {
    return false;
  }
}

export async function unregisterEmployeePushToken(authToken) {
  if (!authToken) return;
  try {
    const token = localStorage.getItem(FCM_TOKEN_KEY) || "";
    await secureRequest(`${API_BASE}/employees/notifications/unregister-token/`, {
      method: "POST",
      token: authToken,
      bodyObj: token ? { token } : {},
      encryptRequest: true,
      encryptResponse: false,
      apiBase: API_BASE,
    });
  } catch {
    // ignore
  }
}

function renderBadgeOverlayDataUrl(count) {
  try {
    if (typeof document === "undefined" || count <= 0) return "";
    const label = count > 99 ? "99+" : String(count);
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    ctx.clearRect(0, 0, 64, 64);
    ctx.fillStyle = "#e11d48";
    ctx.beginPath();
    ctx.arc(32, 32, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font =
      label.length >= 3
        ? "800 24px system-ui, -apple-system, Segoe UI, sans-serif"
        : label.length === 2
        ? "800 30px system-ui, -apple-system, Segoe UI, sans-serif"
        : "800 36px system-ui, -apple-system, Segoe UI, sans-serif";
    ctx.fillText(label, 32, 34);
    return canvas.toDataURL("image/png");
  } catch {
    return "";
  }
}

export function setAppIconBadge(count) {
  const safeCount = Math.max(0, Number(count || 0) || 0);
  try {
    if (typeof document !== "undefined") {
      document.title =
        safeCount > 0 ? `(${safeCount}) GramBasket Employee` : "GramBasket Employee";
    }
    if (typeof navigator !== "undefined") {
      if (safeCount > 0 && typeof navigator.setAppBadge === "function") {
        navigator.setAppBadge(safeCount).catch(() => {});
      } else if (safeCount === 0 && typeof navigator.clearAppBadge === "function") {
        navigator.clearAppBadge().catch(() => {});
      }
    }
    if (typeof window !== "undefined") {
      if (window.gbtDesktop?.setBadgeCount) {
        const dataUrl = safeCount > 0 ? renderBadgeOverlayDataUrl(safeCount) : "";
        window.gbtDesktop.setBadgeCount(safeCount, dataUrl);
      }
      if (window.AndroidAuthBridge?.setBadgeCount) {
        window.AndroidAuthBridge.setBadgeCount(safeCount);
      }
    }
  } catch {
    // ignore badge update errors
  }
}

export function showBrowserOrDesktopNotification(
  title,
  body,
  linkPath = "/dashboard",
  category = "GramBasket Employee"
) {
  try {
    if (typeof window === "undefined") return;
    if (window.gbtDesktop?.notify) {
      window.gbtDesktop.notify({ title, body, linkPath, category });
      return;
    }
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      const n = new Notification(title, {
        body,
        icon: "/logononame.png",
        badge: "/logononame.png",
        tag: linkPath,
      });
      n.onclick = () => {
        window.focus?.();
        n.close?.();
      };
    }
  } catch {
    // ignore
  }
}

export async function initEmployeePushNotifications(authToken, onAlert) {
  if (!authToken) return () => {};

  if (isNativeAndroidApp()) {
    try {
      const { PushNotifications } = await import("@capacitor/push-notifications");
      try {
        await PushNotifications.createChannel({
          id: "gbt_employee_alerts",
          name: "Employee Hub Alerts",
          description: "Task assignments, leaves, warnings, chat messages, and calls",
          importance: 5,
          sound: "gbt_employee_chime",
          vibration: true,
        });
      } catch {
        // Android < 8 ignores channels
      }

      let perm = await PushNotifications.checkPermissions();
      if (perm.receive === "prompt") {
        perm = await PushNotifications.requestPermissions();
      }
      if (perm.receive !== "granted") {
        return () => {};
      }

      const regListener = await PushNotifications.addListener("registration", (tokenObj) => {
        if (tokenObj?.value) {
          registerEmployeePushToken(authToken, tokenObj.value, "android");
        }
      });

      const fgListener = await PushNotifications.addListener("pushNotificationReceived", (notif) => {
        playEmployeeNotificationChime();
        onAlert?.({
          title: notif?.title || "Employee Hub Alert",
          body: notif?.body || "",
          link: notif?.data?.link_url || "/dashboard",
          notif_type: notif?.data?.notif_type || "system",
        });
      });

      await PushNotifications.register();
      return () => {
        regListener?.remove?.();
        fgListener?.remove?.();
      };
    } catch {
      return () => {};
    }
  }

  // Web / Desktop Electron Firebase Messaging
  try {
    if (typeof window === "undefined" || typeof Notification === "undefined") {
      return () => {};
    }
    if (Notification.permission === "default") {
      await Notification.requestPermission().catch(() => {});
    }

    let cfg = {
      enabled: Boolean(
        import.meta.env.VITE_FIREBASE_API_KEY &&
          import.meta.env.VITE_FIREBASE_PROJECT_ID &&
          import.meta.env.VITE_FIREBASE_APP_ID
      ),
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "",
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "",
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "",
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "",
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "",
      appId: import.meta.env.VITE_FIREBASE_APP_ID || "",
      vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY || "",
    };

    if (!cfg.enabled) {
      const res = await fetch(`${API_BASE}/employees/notifications/config/`).catch(() => null);
      if (res && res.ok) {
        cfg = await res.json();
      }
    }

    if (!cfg?.enabled || !("serviceWorker" in navigator) || Notification.permission !== "granted") {
      return () => {};
    }

    const [{ initializeApp, getApps }, { getMessaging, getToken, onMessage }] = await Promise.all([
      import("firebase/app"),
      import("firebase/messaging"),
    ]);

    const app =
      getApps().length > 0
        ? getApps()[0]
        : initializeApp({
            apiKey: cfg.apiKey,
            authDomain: cfg.authDomain,
            projectId: cfg.projectId,
            storageBucket: cfg.storageBucket,
            messagingSenderId: cfg.messagingSenderId,
            appId: cfg.appId,
          });

    const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js", {
      scope: "/firebase-cloud-messaging-push-scope",
    });
    const messaging = getMessaging(app);
    const webToken = await getToken(messaging, {
      vapidKey: cfg.vapidKey || undefined,
      serviceWorkerRegistration: registration,
    }).catch(() => "");

    if (webToken) {
      await registerEmployeePushToken(authToken, webToken, getClientPlatform());
    }

    const unsub = onMessage(messaging, (payload) => {
      const title = payload?.notification?.title || "Employee Hub Alert";
      const body = payload?.notification?.body || "";
      const link = payload?.data?.link_url || "/dashboard";
      if (!shouldEmitAlert("", title, body)) return;
      playEmployeeNotificationChime();
      showBrowserOrDesktopNotification(title, body, link);
      onAlert?.({
        title,
        body,
        link,
        notif_type: payload?.data?.notif_type || "system",
      });
    });

    return () => unsub?.();
  } catch {
    return () => {};
  }
}

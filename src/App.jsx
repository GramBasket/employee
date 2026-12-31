import React, { useEffect, useRef, useState } from "react";
import {
  Link,
  matchPath,
  Navigate,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  AlertTriangle,
  Award,
  BadgeCheck,
  Bell,
  Building2,
  CalendarDays,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  Coffee,
  CreditCard,
  Crown,
  Download,
  ExternalLink,
  Eye,
  FileText,
  GraduationCap,
  Inbox,
  IndianRupee,
  LayoutDashboard,
  LifeBuoy,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Monitor,
  Newspaper,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  Play,
  Shield,
  Smartphone,
  Sparkles,
  User,
  UserCheck,
  UserPlus,
  Users,
  Video,
  X,
} from "lucide-react";
import {
  actOnCallSession,
  applyLeave,
  detectClientDeviceType,
  fetchAttendanceMonth,
  fetchEmployeeWorkspace,
  punchAttendance,
  startCallSession,
  submitAttendanceRequest,
  updateMyProfile,
  updatePresenceStatus,
} from "./services/api";
import { downloadOfficialPayslipPdf } from "./utils/pdfGenerators";
import { checkAppUpdate, getAppDownloadUrl } from "./utils/appVersion";
import { clearAllEmployeeCache, getCached, setCached } from "./utils/deviceCache";
import { isElectronApp, isNativeAndroidApp } from "./utils/platform";
import {
  initEmployeePushNotifications,
  setAppIconBadge,
  showBrowserOrDesktopNotification,
  unregisterEmployeePushToken,
} from "./utils/pushNotifications";
import {
  hydratePersistentAuth,
  persistAuthSession,
  clearPersistentAuth,
  recordSessionActivity,
  TOKEN_KEY,
  PROFILE_HINT_KEY,
} from "./utils/sessionLock";
import { playEmployeeNotificationChime, stopIncomingCallRingtone } from "./utils/sound";
import { createEmployeeSocket } from "./utils/wsClient";
import LoginPage from "./pages/LoginPage";
import ThemeToggle from "./components/ThemeToggle";
import AndroidBottomNav from "./components/AndroidBottomNav";
import AppUpdateBanner from "./components/AppUpdateBanner";
import MfaUnlockModal from "./components/MfaUnlockModal";
import { AttendanceConfirmModal, BreakPickerModal } from "./components/AttendanceModals";
import CallOverlay from "./components/CallOverlay";
import EmployeeDetailModal, {
  formatTimeShort,
  getLiveStatusBadgeStyle,
} from "./components/EmployeeDetailModal";
import FirstLoginPasswordPage from "./pages/FirstLoginPasswordPage";
import OnboardingProfilePage from "./pages/OnboardingProfilePage";
import VirtualIdCardPage from "./pages/VirtualIdCardPage";
import PublicVerifyIdPage from "./pages/PublicVerifyIdPage";
import HRPanelPage from "./pages/HRPanelPage";
import ManagerPanelPage from "./pages/ManagerPanelPage";
import TicketsPage from "./pages/TicketsPage";
import InboxPage from "./pages/InboxPage";
import WorkLogsPage from "./pages/WorkLogsPage";
import ChatPage, { PRESENCE_META, PresenceDot } from "./pages/ChatPage";
import MeetPage from "./pages/MeetPage";
import BlogsPage from "./pages/BlogsPage";
import ProfilePage from "./pages/ProfilePage";

const SIDEBAR_COLLAPSED_KEY = "gbt_employee_sidebar_collapsed";

function StandaloneCallRoute({
  callId,
  token,
  profile,
  wsClient,
  lastWsEvent,
  onDone,
}) {
  const [callObj, setCallObj] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!callId || !token) return;
    let savedOpts = {};
    try {
      const raw = localStorage.getItem(`gbt_call_opts_${callId}`);
      if (raw) {
        savedOpts = JSON.parse(raw) || {};
        localStorage.removeItem(`gbt_call_opts_${callId}`);
      }
    } catch {}
    actOnCallSession(token, callId, "join")
      .then((c) => {
        setCallObj({ ...c, ...savedOpts });
        try {
          const ch = new BroadcastChannel("gbt_call_sync");
          ch.postMessage({ type: "call_claimed", callId });
          ch.close();
        } catch {}
      })
      .catch((e) => setErr(e?.message || "Could not join call window."));
  }, [callId, token]);

  if (err) {
    return (
      <div className="h-screen w-full bg-[#1b1c20] text-white flex flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="text-lg font-extrabold">Call Unavailable</div>
        <p className="text-sm text-slate-300 max-w-md">{err}</p>
        <button
          type="button"
          onClick={() => onDone?.()}
          className="px-5 py-2.5 rounded-xl bg-brand-600 font-bold text-xs"
        >
          Close / Return to Workspace
        </button>
      </div>
    );
  }

  if (!callObj) {
    return (
      <div className="h-screen w-full bg-[#1b1c20] text-white flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
        <p className="text-xs font-semibold text-slate-300">Connecting GramBasket Call...</p>
      </div>
    );
  }

  return (
    <CallOverlay
      standalone
      token={token}
      profile={profile}
      activeCall={callObj}
      incomingCall={null}
      wsClient={wsClient}
      lastWsEvent={lastWsEvent}
      onCallEnded={() => onDone?.()}
    />
  );
}

const TAB_TO_PATH = {
  dashboard: "/dashboard",
  id_card: "/id-card",
  attendance: "/attendance",
  tickets: "/tickets",
  inbox: "/inbox",
  chat: "/chat",
  meet: "/meet",
  blogs: "/blogs",
  work_logs: "/work-logs",
  leaves: "/leaves",
  payouts: "/payouts",
  officials: "/officials",
  profile: "/profile",
  manager_team: "/manager/team",
  hr_admin_accounts: "/hr/admin-accounts",
  hr_onboarding: "/hr/onboarding",
  hr_staff: "/hr/staff",
  hr_tickets: "/hr/tickets",
  hr_leaves: "/hr/leaves",
  hr_attendance: "/hr/attendance",
  hr_att_requests: "/hr/attendance-requests",
  hr_payouts: "/hr/payouts",
};

const PATH_TO_TAB = Object.fromEntries(
  Object.entries(TAB_TO_PATH).map(([tab, path]) => [path, tab])
);

const AUTH_GATE_PATHS = new Set([
  "/",
  "/login",
  "/first-login-password",
  "/onboarding",
]);

function getGreetingBannerText() {
  const hr = new Date().getHours();
  if (hr < 12) return "Good morning — wishing you a focused and productive day ahead.";
  if (hr < 17) return "Good afternoon — hope your day is going smoothly.";
  return "Good evening — hope you are wrapping up your day well.";
}

class CallErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { err: "" };
  }
  static getDerivedStateFromError(err) {
    return { err: err?.message || "Call UI encountered an error." };
  }
  render() {
    if (this.state.err) {
      return (
        <div className="fixed bottom-5 right-5 z-[70] max-w-sm rounded-2xl bg-rose-700 text-white p-4 shadow-2xl text-xs space-y-2">
          <div className="font-extrabold">Call Session Interrupted</div>
          <p className="text-rose-100">{this.state.err}</p>
          <button
            type="button"
            onClick={() => {
              this.setState({ err: "" });
              this.props.onReset?.();
            }}
            className="px-3 py-1.5 rounded-lg bg-white text-rose-700 font-bold"
          >
            Dismiss
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function formatClockTime(iso, fallback = "--:--") {
  if (!iso) return fallback;
  try {
    return new Date(iso).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return fallback;
  }
}

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const normalizedPath =
    location.pathname.length > 1
      ? location.pathname.replace(/\/+$/, "")
      : location.pathname;
  const verifyMatch = matchPath("/verify/:code", normalizedPath);
  const meetMatch = matchPath("/meet/:code", normalizedPath);
  const callMatch = matchPath("/call/:code", normalizedPath);

  const [initialAuth] = useState(() => hydratePersistentAuth());
  const [token, setToken] = useState(() => initialAuth.token || "");
  const [profileHint, setProfileHint] = useState(() => initialAuth.profileHint || null);
  const [mfaLocked, setMfaLocked] = useState(false);
  const [mustChangePassword, setMustChangePassword] = useState(() =>
    Boolean(profileHint?.must_change_password)
  );
  const [onboardingRequired, setOnboardingRequired] = useState(() =>
    Boolean(profileHint?.onboarding_required)
  );
  const [workspace, setWorkspace] = useState(() => getCached("workspace_snapshot", 5 * 60 * 1000));
  const [loading, setLoading] = useState(() => Boolean(token) && !getCached("workspace_snapshot", 5 * 60 * 1000));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
    } catch {
      return false;
    }
  });
  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Attendance controls & calendar (Desktop PC check-in/out enforcement)
  const [isMobileDevice, setIsMobileDevice] = useState(
    () => isNativeAndroidApp() || detectClientDeviceType().device_type === "mobile"
  );
  useEffect(() => {
    const onResize = () =>
      setIsMobileDevice(
        isNativeAndroidApp() || detectClientDeviceType().device_type === "mobile"
      );
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const [attSummary, setAttSummary] = useState("");
  const [punching, setPunching] = useState(false);
  const [attMonth, setAttMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [monthCal, setMonthCal] = useState(null);
  const [attReqForm, setAttReqForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    request_type: "regularization",
    requested_status: "present",
    requested_check_in: "09:00",
    requested_check_out: "18:00",
    reason: "",
  });
  const [savingAttReq, setSavingAttReq] = useState(false);

  // Leave form
  const [leaveForm, setLeaveForm] = useState({
    leave_type: "casual",
    start_date: new Date().toISOString().slice(0, 10),
    end_date: new Date().toISOString().slice(0, 10),
    reason: "",
  });
  const [savingLeave, setSavingLeave] = useState(false);

  // Profile edit form (requires HR Approval)
  const [profileForm, setProfileForm] = useState({
    phone: "",
    alternate_phone: "",
    personal_email: "",
    address: "",
    permanent_address: "",
    emergency_contact: "",
    blood_group: "",
    skills: "",
    reason: "",
  });
  const [avatarUpload, setAvatarUpload] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState("");
  const [profileError, setProfileError] = useState("");

  // Payslip Modal
  const [payslipModal, setPayslipModal] = useState(null);

  // Check-In / Check-Out SVG Confirmation Modal & Break Picker Modal
  const [confirmModal, setConfirmModal] = useState(null); // "check_in" | "re_check_in" | "check_out"
  const [breakModalOpen, setBreakModalOpen] = useState(false);
  const [liveBreakSecs, setLiveBreakSecs] = useState(0);
  const [execDetailEmpId, setExecDetailEmpId] = useState(null);
  const [execRosterFilter, setExecRosterFilter] = useState("all");

  // Teams-style Presence, Live WebSocket, Firebase Push & Calls
  const [presenceMenuOpen, setPresenceMenuOpen] = useState(false);
  const [presenceNoteInput, setPresenceNoteInput] = useState("");
  const [savingPresence, setSavingPresence] = useState(false);
  const [wsClient, setWsClient] = useState(null);
  const [lastWsEvent, setLastWsEvent] = useState(null);
  const [liveToast, setLiveToast] = useState(null);
  const [activeCall, setActiveCall] = useState(null);
  const [incomingCall, setIncomingCall] = useState(null);
  const [lateApprovalBusy, setLateApprovalBusy] = useState(false);
  const [appUpdateInfo, setAppUpdateInfo] = useState(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const isAndroidNative = isNativeAndroidApp();

  useEffect(() => {
    checkAppUpdate().then((info) => {
      if (info && (info.force_update || info.optional_update)) {
        setAppUpdateInfo(info);
      }
    });
  }, []);

  const loadWorkspace = async (tk = token) => {
    if (!tk) return;
    if (!workspace) setLoading(true);
    try {
      const data = await fetchEmployeeWorkspace(tk);
      const incomingNotifs = data.notifications || [];
      if (seenNotifIdsRef.current === null) {
        seenNotifIdsRef.current = new Set(incomingNotifs.map((n) => n.id));
      } else {
        for (const n of incomingNotifs) {
          if (!seenNotifIdsRef.current.has(n.id)) {
            seenNotifIdsRef.current.add(n.id);
            if (!n.is_read) {
              fireDesktopAlert(
                `notif-${n.id}`,
                n.title,
                n.message,
                n.link_path || "/inbox",
                n.notif_type === "chat"
                  ? "Team Chat"
                  : n.notif_type === "call"
                  ? "Incoming Call"
                  : "Workspace Notification"
              );
              setLiveToast({
                title: n.title,
                body: n.message,
                link: n.link_path || "/inbox",
              });
              setTimeout(() => setLiveToast(null), 6000);
            }
          }
        }
      }
      setWorkspace(data);
      setCached("workspace_snapshot", data);
      setMonthCal(data.attendance_calendar || null);
      const isHigh = Boolean(
        data.is_high_level ||
          data.profile?.is_high_level ||
          data.profile?.is_superuser ||
          data.effective_role === "admin" ||
          data.effective_role === "executive"
      );
      setMustChangePassword(!isHigh && Boolean(data.profile?.must_change_password));
      setOnboardingRequired(!isHigh && Boolean(data.profile?.onboarding_required));
      setProfileHint(data.profile || null);
      if (data.profile) {
        persistAuthSession(tk, data.profile);
      } else {
        recordSessionActivity(true);
      }
      setProfileForm({
        phone: data.profile?.phone || "",
        alternate_phone: data.profile?.alternate_phone || "",
        personal_email: data.profile?.personal_email || "",
        address: data.profile?.address || "",
        permanent_address: data.profile?.permanent_address || "",
        emergency_contact: data.profile?.emergency_contact || "",
        blood_group: data.profile?.blood_group || "",
        skills: data.profile?.skills || "",
        reason: "",
      });
    } catch (err) {
      if (err?.code === "must_change_password") {
        setMustChangePassword(true);
        setWorkspace(null);
        return;
      }
      if (err?.code === "onboarding_incomplete") {
        setMustChangePassword(false);
        setOnboardingRequired(true);
        setWorkspace(null);
        return;
      }
      if (err?.status === 401 || err?.status === 403) {
        setToken("");
        setWorkspace(null);
        setProfileHint(null);
        setMustChangePassword(false);
        setOnboardingRequired(false);
        setMfaLocked(false);
        clearPersistentAuth();
      }
    } finally {
      setLoading(false);
    }
  };

  // Lightweight session activity tracking (no 1-hour inactivity MFA lock)
  useEffect(() => {
    if (!token || verifyMatch) return undefined;
    recordSessionActivity(true);
    const onUserTouch = () => recordSessionActivity(false);
    const onHide = () => recordSessionActivity(true);
    window.addEventListener("pagehide", onHide);
    window.addEventListener("beforeunload", onHide);
    window.addEventListener("pointerdown", onUserTouch, { passive: true });
    window.addEventListener("keydown", onUserTouch, { passive: true });
    return () => {
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("beforeunload", onHide);
      window.removeEventListener("pointerdown", onUserTouch);
      window.removeEventListener("keydown", onUserTouch);
    };
  }, [token, Boolean(verifyMatch)]);

  useEffect(() => {
    if (!window.gbtDesktop?.onNavigate) return undefined;
    return window.gbtDesktop.onNavigate((linkPath) => {
      if (linkPath && typeof linkPath === "string" && linkPath.startsWith("/")) {
        navigate(linkPath);
      }
    });
  }, [navigate]);

  useEffect(() => {
    try {
      const ch = new BroadcastChannel("gbt_call_sync");
      ch.onmessage = (e) => {
        if (e.data?.type === "call_claimed" || e.data?.type === "ended") {
          stopIncomingCallRingtone();
          setIncomingCall((prev) =>
            prev?.call_id === e.data.callId ? null : prev
          );
        }
      };
      return () => ch.close();
    } catch {
      return undefined;
    }
  }, []);

  const openCallExperience = (callObj) => {
    if (!callObj?.call_id) return;
    try {
      const ch = new BroadcastChannel("gbt_call_sync");
      ch.postMessage({ type: "call_claimed", callId: callObj.call_id });
      ch.close();
    } catch {}

    // On Web & Windows PC Desktop (.exe), open calls in a dedicated separate tab/window (Point #3)
    if (!isAndroidNative && typeof window !== "undefined") {
      try {
        const { _prewarmedStream, ...serializableOpts } = callObj;
        localStorage.setItem(
          `gbt_call_opts_${callObj.call_id}`,
          JSON.stringify({
            _initialMicOn: serializableOpts._initialMicOn,
            _initialCamOn: serializableOpts._initialCamOn,
            _initialMicId: serializableOpts._initialMicId,
            _initialCamId: serializableOpts._initialCamId,
            _initialSpeakerId: serializableOpts._initialSpeakerId,
            _initialEffect: serializableOpts._initialEffect,
          })
        );
        const callUrl = `${window.location.origin}/call/${encodeURIComponent(callObj.call_id)}`;
        const win = window.open(callUrl, `gbt_call_${callObj.call_id}`, "width=1260,height=800");
        if (win) {
          _prewarmedStream?.getTracks?.().forEach((t) => t.stop());
          return;
        }
      } catch {
        // Fallback smoothly to in-app overlay
      }
    }
    setActiveCall(callObj);
  };

  const presenceStatusRef = useRef("available");
  presenceStatusRef.current = workspace?.profile?.presence_status || "available";
  const myProfileIdRef = useRef(null);
  myProfileIdRef.current = workspace?.profile?.id || profileHint?.id || null;
  const recentNotifKeysRef = useRef(new Set());
  const seenNotifIdsRef = useRef(null);

  const fireDesktopAlert = (dedupeKey, title, body, linkPath, category = "GramBasket Alert") => {
    if (dedupeKey) {
      if (recentNotifKeysRef.current.has(dedupeKey)) return;
      recentNotifKeysRef.current.add(dedupeKey);
      if (recentNotifKeysRef.current.size > 150) {
        const first = recentNotifKeysRef.current.values().next().value;
        recentNotifKeysRef.current.delete(first);
      }
    }
    if (presenceStatusRef.current !== "dnd") {
      playEmployeeNotificationChime();
      showBrowserOrDesktopNotification(title, body, linkPath, category);
    }
  };

  useEffect(() => {
    if (token && !verifyMatch && !mfaLocked) loadWorkspace(token);
  }, [token, Boolean(verifyMatch), mfaLocked]);

  useEffect(() => {
    if (!token || verifyMatch || mfaLocked) return undefined;
    let cleanupPush = () => {};
    initEmployeePushNotifications(token, (alertItem) => {
      setLiveToast(alertItem);
      setTimeout(() => setLiveToast(null), 5500);
      loadWorkspace(token);
    }).then((fn) => {
      if (typeof fn === "function") cleanupPush = fn;
    });

    const sock = createEmployeeSocket(
      token,
      (evt) => {
        setLastWsEvent(evt);
        if (evt.event === "notification.created" && evt.notification) {
          const n = evt.notification;
          if (seenNotifIdsRef.current) {
            seenNotifIdsRef.current.add(n.id);
          }
          fireDesktopAlert(
            `notif-${n.id}`,
            n.title,
            n.message,
            n.link_path || "/inbox",
            n.notif_type === "chat"
              ? "Team Chat"
              : n.notif_type === "call"
              ? "Incoming Call"
              : "Workspace Notification"
          );
          setLiveToast({
            title: n.title,
            body: n.message,
            link: n.link_path || "/inbox",
          });
          setTimeout(() => setLiveToast(null), 6000);
          setWorkspace((prev) =>
            prev
              ? {
                  ...prev,
                  unread_notifications_count:
                    typeof evt.unread_count === "number"
                      ? evt.unread_count
                      : (prev.unread_notifications_count || 0) + 1,
                  notifications: [n, ...(prev.notifications || [])],
                }
              : prev
          );
        } else if (evt.event === "notification.read") {
          const rid = evt.room_id;
          setWorkspace((prev) => {
            if (!prev) return prev;
            const nextNotifs = (prev.notifications || []).map((n) =>
              n.notif_type === "chat" && (!rid || n.link_path === `/chat?room=${rid}` || n.link_path === "/chat")
                ? { ...n, is_read: true }
                : n
            );
            return {
              ...prev,
              unread_notifications_count:
                typeof evt.unread_count === "number"
                  ? evt.unread_count
                  : nextNotifs.filter((x) => !x.is_read).length,
              notifications: nextNotifs,
            };
          });
        } else if (evt.event === "workspace.sync") {
          loadWorkspace(token);
        } else if (evt.event === "chat.message" && evt.message) {
          const msg = evt.message;
          if (msg.sender && msg.sender !== myProfileIdRef.current) {
            fireDesktopAlert(
              `chat-${msg.id}`,
              msg.sender_name || "New Team Message",
              msg.body || (msg.attachment_name ? `Shared ${msg.attachment_name}` : "New message"),
              `/chat?room=${evt.room_id}`,
              "Team Chat"
            );
          }
        } else if (evt.event === "call.incoming" && evt.call) {
          // Do not ring on this window if already inside a dedicated standalone call route for this call
          if (window.location.pathname === `/call/${evt.call.call_id}`) return;
          setIncomingCall(evt.call);
          fireDesktopAlert(
            `call-${evt.call.call_id}`,
            evt.call.call_type === "video" ? "Incoming Video Call" : "Incoming Voice Call",
            `${evt.call.initiator_name || "Teammate"} • ${evt.call.title || "Call"}`,
            `/meet/${evt.call.call_id}`,
            "Incoming Call"
          );
        } else if (
          evt.event === "call.handled_on_other_device" ||
          ((evt.event === "call.accept" || evt.event === "call.join") &&
            evt.actor_employee_id === myProfileIdRef.current) ||
          evt.event === "call.end" ||
          evt.event === "call.decline"
        ) {
          const cid = evt.call_id || evt.call?.call_id;
          stopIncomingCallRingtone();
          setIncomingCall((prev) => (!cid || prev?.call_id === cid ? null : prev));
        }
      },
      () => {
        loadWorkspace(token);
      }
    );
    setWsClient(sock);

    const onOnline = () => loadWorkspace(token);
    window.addEventListener("online", onOnline);

    return () => {
      window.removeEventListener("online", onOnline);
      cleanupPush?.();
      sock.close();
      setWsClient(null);
    };
  }, [token, Boolean(verifyMatch), mfaLocked]);

  useEffect(() => {
    const onUnauth = () => {
      setToken("");
      setWorkspace(null);
      setProfileHint(null);
      setMustChangePassword(false);
      setOnboardingRequired(false);
      setMfaLocked(false);
      clearPersistentAuth();
      navigate("/login", { replace: true });
    };
    window.addEventListener("gbt:employee-unauthorized", onUnauth);
    return () => window.removeEventListener("gbt:employee-unauthorized", onUnauth);
  }, [navigate]);

  useEffect(() => {
    const todayAttRec = workspace?.today_attendance;
    if (!todayAttRec?.is_on_break || !todayAttRec?.break_started_at) {
      setLiveBreakSecs(0);
      return undefined;
    }
    const updateElapsed = () => {
      const startedMs = new Date(todayAttRec.break_started_at).getTime();
      if (!Number.isNaN(startedMs)) {
        setLiveBreakSecs(Math.max(0, Math.floor((Date.now() - startedMs) / 1000)));
      }
    };
    updateElapsed();
    const timer = setInterval(updateElapsed, 1000);
    return () => clearInterval(timer);
  }, [workspace?.today_attendance?.is_on_break, workspace?.today_attendance?.break_started_at]);

  const unreadBadge = workspace?.unread_notifications_count || 0;
  useEffect(() => {
    setAppIconBadge(token ? unreadBadge : 0);
  }, [token, unreadBadge]);

  const navigateToTab = (tabId) => {
    navigate(TAB_TO_PATH[tabId] || "/dashboard");
  };

  const handleLogout = () => {
    unregisterEmployeePushToken(token);
    clearAllEmployeeCache();
    clearPersistentAuth();
    setToken("");
    setWorkspace(null);
    setProfileHint(null);
    setMustChangePassword(false);
    setOnboardingRequired(false);
    setMfaLocked(false);
    navigate("/login", { replace: true });
  };

  if (verifyMatch) {
    const code = decodeURIComponent(verifyMatch.params.code || "");
    return <PublicVerifyIdPage code={code} />;
  }

  if (!token) {
    if (normalizedPath !== "/login") {
      const fromPath =
        !AUTH_GATE_PATHS.has(normalizedPath) &&
        (Object.prototype.hasOwnProperty.call(PATH_TO_TAB, normalizedPath) ||
          Boolean(meetMatch) ||
          Boolean(callMatch))
          ? `${normalizedPath}${location.search}`
          : undefined;
      return (
        <Navigate
          to="/login"
          replace
          state={fromPath ? { from: fromPath } : undefined}
        />
      );
    }
    return (
      <>
        {appUpdateInfo && (!updateDismissed || appUpdateInfo.force_update) && (
          <AppUpdateBanner
            updateInfo={appUpdateInfo}
            onDismiss={() => setUpdateDismissed(true)}
          />
        )}
        <LoginPage
          onSuccess={(res) => {
          persistAuthSession(res.token, res.profile || null);
          if (res.profile) {
            setProfileHint(res.profile);
          }
          setMfaLocked(false);
          const isHigh = Boolean(
            res.is_high_level ||
              res.profile?.is_high_level ||
              res.profile?.is_superuser ||
              res.effective_role === "admin" ||
              res.effective_role === "executive"
          );
          const nextMustChange = isHigh
            ? false
            : Boolean(res.must_change_password ?? res.profile?.must_change_password);
          const nextOnboarding = isHigh
            ? false
            : Boolean(res.onboarding_required ?? res.profile?.onboarding_required);
          setMustChangePassword(nextMustChange);
          setOnboardingRequired(nextOnboarding);
          const rawFrom = location.state?.from;
          const baseFrom =
            typeof rawFrom === "string"
              ? rawFrom.split("?")[0].replace(/\/+$/, "") || "/"
              : "";
          const highLevelBlockedPaths = new Set(["/attendance", "/leaves", "/payouts"]);
          const isKnownTabPath =
            Object.prototype.hasOwnProperty.call(PATH_TO_TAB, baseFrom) ||
            Boolean(matchPath("/meet/:code", baseFrom)) ||
            Boolean(matchPath("/call/:code", baseFrom));
          const safeFrom =
            typeof rawFrom === "string" &&
            rawFrom.startsWith("/") &&
            !AUTH_GATE_PATHS.has(baseFrom) &&
            isKnownTabPath &&
            !(isHigh && highLevelBlockedPaths.has(baseFrom))
              ? rawFrom
              : "/dashboard";
          const target = nextMustChange
            ? "/first-login-password"
            : nextOnboarding
            ? "/onboarding"
            : safeFrom;
          setToken(res.token);
          navigate(target, { replace: true });
        }}
      />
      </>
    );
  }

  if (mfaLocked) {
    return (
      <MfaUnlockModal
        token={token}
        profile={workspace?.profile || profileHint}
        onUnlocked={() => {
          recordSessionActivity(true);
          setMfaLocked(false);
          loadWorkspace(token);
        }}
        onLogout={handleLogout}
      />
    );
  }

  if (callMatch && !mustChangePassword && !onboardingRequired) {
    const callCode = decodeURIComponent(callMatch.params.code || "");
    return (
      <CallErrorBoundary onReset={() => { window.close?.(); navigate("/meet", { replace: true }); }}>
        <StandaloneCallRoute
          callId={callCode}
          token={token}
          profile={workspace?.profile || profileHint}
          wsClient={wsClient}
          lastWsEvent={lastWsEvent}
          onDone={() => {
            window.close?.();
            navigate("/meet", { replace: true });
          }}
        />
      </CallErrorBoundary>
    );
  }

  if (mustChangePassword) {
    if (normalizedPath !== "/first-login-password") {
      return <Navigate to="/first-login-password" replace />;
    }
    return (
      <FirstLoginPasswordPage
        token={token}
        profile={workspace?.profile || profileHint}
        onLogout={handleLogout}
        onCompleted={(res) => {
          if (res.token) {
            localStorage.setItem(TOKEN_KEY, res.token);
            setToken(res.token);
          }
          if (res.profile) {
            localStorage.setItem(PROFILE_HINT_KEY, JSON.stringify(res.profile));
            setProfileHint(res.profile);
          }
          setMustChangePassword(false);
          const needsOnboarding = Boolean(
            res.onboarding_required || res.profile?.onboarding_required
          );
          setOnboardingRequired(needsOnboarding);
          if (!needsOnboarding) {
            loadWorkspace(res.token || token);
          }
          navigate(needsOnboarding ? "/onboarding" : "/dashboard", {
            replace: true,
          });
        }}
      />
    );
  }

  if (onboardingRequired) {
    if (normalizedPath !== "/onboarding") {
      return <Navigate to="/onboarding" replace />;
    }
    return (
      <OnboardingProfilePage
        token={token}
        profile={workspace?.profile || profileHint}
        onLogout={handleLogout}
        onCompleted={(res) => {
          if (res.profile) {
            localStorage.setItem(PROFILE_HINT_KEY, JSON.stringify(res.profile));
            setProfileHint(res.profile);
          }
          setOnboardingRequired(false);
          loadWorkspace(token);
          navigate("/dashboard", { replace: true });
        }}
      />
    );
  }

  if (loading && !workspace) {
    return (
      <div className="h-screen w-full flex flex-col items-center justify-center bg-slate-50 gap-3 text-slate-500">
        <Loader2 className="w-8 h-8 animate-spin text-brand-600" />
        <p className="text-sm font-semibold">Loading GramBasket Employee Workspace...</p>
      </div>
    );
  }

  const profile = workspace?.profile;
  const todayAtt = workspace?.today_attendance;
  const shiftWindow = workspace?.shift_window || null;
  const effectiveRole =
    workspace?.effective_role ||
    profile?.effective_role ||
    (profile?.is_superuser || profile?.role === "admin"
      ? "admin"
      : profile?.role === "executive"
      ? "executive"
      : profile?.role === "hr"
      ? "hr"
      : profile?.role === "manager"
      ? "manager"
      : "employee");
  const isHighLevel = Boolean(
    workspace?.is_high_level ||
      profile?.is_high_level ||
      profile?.is_superuser ||
      effectiveRole === "admin" ||
      effectiveRole === "executive"
  );
  const execSummary = workspace?.executive_summary || null;

  const motivationalQuote = [
    "Small daily wins build extraordinary results.",
    "Stay focused, take mindful breaks, and own your day.",
    "Progress beats perfection — keep moving forward.",
    "Great work begins with clarity and a calm mind.",
    "Your effort today shapes tomorrow's milestone.",
  ][new Date().getHours() % 5];

  const liveBreakTotalMins =
    (todayAtt?.total_break_minutes || 0) +
    (todayAtt?.is_on_break ? Math.floor(liveBreakSecs / 60) : 0);
  const liveBreakRemSecs = todayAtt?.is_on_break ? liveBreakSecs % 60 : 0;

  const handleAttendanceAction = async (action, extraPayload = {}) => {
    if (isMobileDevice) {
      alert(
        "Check-In and Check-Out are not allowed on mobile devices. Please log in from your office PC or laptop."
      );
      return;
    }
    setPunching(true);
    try {
      const res = await punchAttendance(token, {
        action,
        work_summary: attSummary,
        ...extraPayload,
      });
      const record = res.record || res;
      if (res.calendar) setMonthCal(res.calendar);
      setWorkspace((prev) => ({
        ...prev,
        today_attendance: record,
        shift_window: res.shift_window || prev.shift_window,
        attendance_records: [
          record,
          ...(prev.attendance_records || []).filter((r) => r.id !== record.id),
        ],
      }));
      setAttSummary("");
      setConfirmModal(null);
      setBreakModalOpen(false);
      if (res.detail && action === "check_in" && record?.is_late_checkin) {
        alert(res.detail);
      }
    } catch (err) {
      alert(err.message);
      loadWorkspace(token);
    } finally {
      setPunching(false);
    }
  };

  const handleMonthChange = async (newMonth) => {
    setAttMonth(newMonth);
    try {
      const res = await fetchAttendanceMonth(token, newMonth);
      if (res.calendar) setMonthCal(res.calendar);
    } catch (err) {
      alert(err.message);
    }
  };

  const handleSubmitAttReq = async (e) => {
    e.preventDefault();
    setSavingAttReq(true);
    try {
      const created = await submitAttendanceRequest(token, attReqForm);
      setWorkspace((prev) => ({
        ...prev,
        attendance_requests: [created, ...(prev.attendance_requests || [])],
      }));
      setAttReqForm((f) => ({ ...f, reason: "" }));
      alert("Attendance correction request sent to HR.");
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingAttReq(false);
    }
  };

  const handleApplyLeave = async (e) => {
    e.preventDefault();
    setSavingLeave(true);
    try {
      const res = await applyLeave(token, leaveForm);
      const leave = res.leave || res;
      setWorkspace((prev) => ({
        ...prev,
        leaves: [leave, ...(prev.leaves || [])],
        leave_balances: res.leave_balances || prev.leave_balances,
      }));
      setLeaveForm((f) => ({ ...f, reason: "" }));
      if (res.notice) alert(res.notice);
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingLeave(false);
    }
  };

  const handleSaveProfile = async (e, directAvatarFile = null) => {
    if (e?.preventDefault) e.preventDefault();
    setSavingProfile(true);
    setProfileNotice("");
    setProfileError("");
    const fileToSend = directAvatarFile || avatarUpload;
    try {
      let res;
      if (fileToSend) {
        if (fileToSend.size > 15 * 1024 * 1024) {
          throw new Error("Profile picture must be under 15 MB.");
        }
        const fd = new FormData();
        if (!directAvatarFile) {
          fd.append("phone", profileForm.phone || "");
          fd.append("alternate_phone", profileForm.alternate_phone || "");
          fd.append("personal_email", profileForm.personal_email || "");
          fd.append("address", profileForm.address || "");
          fd.append("permanent_address", profileForm.permanent_address || "");
          fd.append("emergency_contact", profileForm.emergency_contact || "");
          fd.append("blood_group", profileForm.blood_group || "");
          fd.append("skills", profileForm.skills || "");
        }
        fd.append("reason", profileForm.reason || "Updated profile portrait photo");
        fd.append("avatar", fileToSend);
        res = await updateMyProfile(token, fd);
        setAvatarUpload(null);
      } else {
        res = await updateMyProfile(token, profileForm);
      }
      const nextProfile = res.profile || profile;
      setWorkspace((prev) => ({
        ...prev,
        profile: nextProfile,
        pending_profile_requests: res.profile_request
          ? [
              res.profile_request,
              ...(prev.pending_profile_requests || []).filter(
                (r) => r.id !== res.profile_request.id
              ),
            ]
          : prev.pending_profile_requests,
      }));
      if (nextProfile) {
        localStorage.setItem(PROFILE_HINT_KEY, JSON.stringify(nextProfile));
      }
      const noticeMsg =
        res.detail ||
        (res.approval_required
          ? "Profile photo submitted to Assigned HR for approval."
          : "Profile picture updated.");
      setProfileNotice(noticeMsg);
      setProfileForm((prev) => ({ ...prev, reason: "" }));
    } catch (err) {
      const msg = err?.message || "Could not upload profile photo.";
      setProfileError(msg);
      alert(msg);
    } finally {
      setSavingProfile(false);
    }
  };

  // Category-Organized Role Navigation Menus
  const navGroups = isHighLevel
    ? [
        {
          heading: effectiveRole === "admin" ? "Command & People" : "Executive Overview",
          items: [
            { id: "dashboard", label: effectiveRole === "admin" ? "Admin Overview" : "Executive Overview", icon: LayoutDashboard },
            { id: "hr_onboarding", label: "Onboard Staff", icon: UserPlus },
            { id: "hr_staff", label: "Employees & Promotions", icon: Award },
            ...(profile?.is_superuser
              ? [{ id: "hr_admin_accounts", label: "C-Suite / HR / Admin", icon: Shield }]
              : []),
            { id: "manager_team", label: "Department & Teams", icon: Users },
          ],
        },
        {
          heading: "Attendance, Leave & Payroll",
          items: [
            { id: "hr_attendance", label: "Org Attendance & OT", icon: Clock },
            { id: "hr_att_requests", label: "Attendance Requests", icon: UserCheck },
            { id: "hr_leaves", label: "Leave Approvals", icon: CalendarDays },
            { id: "hr_tickets", label: "Ticket Queue", icon: LifeBuoy },
            { id: "hr_payouts", label: "Payroll & Payouts", icon: IndianRupee },
          ],
        },
        {
          heading: "Work & Communication",
          items: [
            { id: "work_logs", label: "Work Logs & Tasks", icon: ClipboardList },
            { id: "chat", label: "Teams Chat & Groups", icon: MessageSquare },
            { id: "meet", label: "Video Meet & Calls", icon: Video },
            { id: "blogs", label: "Blogs & Highlights", icon: Newspaper },
            { id: "inbox", label: unreadBadge ? `Notifications (${unreadBadge})` : "Notifications & Mails", icon: Bell },
          ],
        },
        {
          heading: "Identity & Profile",
          items: [
            { id: "id_card", label: "Virtual ID Card", icon: CreditCard },
            { id: "officials", label: "Assigned Officials", icon: Shield },
            { id: "profile", label: "My Profile", icon: User },
          ],
        },
      ]
    : effectiveRole === "hr"
    ? [
        {
          heading:
            profile?.hr_tier === "hr_supervisor"
              ? "HR Supervisor Desk"
              : profile?.hr_tier === "hr_manager"
              ? "HR Manager Desk"
              : "HR Executive Desk",
          items: [
            { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
            { id: "hr_onboarding", label: "Employee Onboarding", icon: UserPlus },
            { id: "hr_staff", label: "Assigned Staff", icon: Users },
            { id: "manager_team", label: "Lead Reviews", icon: Award },
            { id: "hr_tickets", label: "HR Ticket Desk", icon: LifeBuoy },
          ],
        },
        {
          heading: "HR Attendance & Payroll",
          items: [
            { id: "hr_attendance", label: "Org Attendance & OT", icon: Clock },
            { id: "hr_att_requests", label: "Att Requests", icon: UserCheck },
            { id: "hr_leaves", label: "Leave Approvals", icon: CalendarDays },
            { id: "hr_payouts", label: "Salary Payouts", icon: IndianRupee },
          ],
        },
        {
          heading: "My Time, Work & Comms",
          items: [
            { id: "attendance", label: "My Attendance & OT", icon: Clock },
            { id: "leaves", label: "My Leaves", icon: CalendarDays },
            {
              id: "work_logs",
              label: workspace?.stats?.assigned_works_pending
                ? `Work Logs (${workspace.stats.assigned_works_pending})`
                : "Work Logs & Tasks",
              icon: ClipboardList,
            },
            { id: "chat", label: "Teams Chat & Groups", icon: MessageSquare },
            { id: "meet", label: "Video Meet & Calls", icon: Video },
            { id: "blogs", label: "Blogs & Highlights", icon: Newspaper },
            { id: "inbox", label: unreadBadge ? `Notifications (${unreadBadge})` : "Notifications & Mails", icon: Bell },
          ],
        },
        {
          heading: "Support, Payroll & Identity",
          items: [
            { id: "tickets", label: "My Tickets", icon: LifeBuoy },
            { id: "payouts", label: "Payslips", icon: IndianRupee },
            { id: "id_card", label: "Virtual ID Card", icon: CreditCard },
            { id: "officials", label: "Assigned Officials", icon: Shield },
            { id: "profile", label: "My Profile", icon: User },
          ],
        },
      ]
    : effectiveRole === "manager"
    ? [
        {
          heading: "Overview & Team",
          items: [
            { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
            { id: "manager_team", label: "My Team & Tickets", icon: Users },
          ],
        },
        {
          heading: "Attendance & Leave",
          items: [
            { id: "attendance", label: "Attendance & OT", icon: Clock },
            { id: "leaves", label: "Leaves", icon: CalendarDays },
          ],
        },
        {
          heading: "Work & Communication",
          items: [
            {
              id: "work_logs",
              label: workspace?.stats?.assigned_works_pending
                ? `Work Logs (${workspace.stats.assigned_works_pending})`
                : "Work Logs & Tasks",
              icon: ClipboardList,
            },
            { id: "chat", label: "Teams Chat & Groups", icon: MessageSquare },
            { id: "meet", label: "Video Meet & Calls", icon: Video },
            { id: "blogs", label: "Blogs & Highlights", icon: Newspaper },
            { id: "inbox", label: unreadBadge ? `Notifications (${unreadBadge})` : "Notifications & Mails", icon: Bell },
          ],
        },
        {
          heading: "Support & Payroll",
          items: [
            { id: "tickets", label: "Ticket Request", icon: LifeBuoy },
            { id: "payouts", label: "Payouts & Payslips", icon: IndianRupee },
          ],
        },
        {
          heading: "Identity & Profile",
          items: [
            { id: "id_card", label: "Virtual ID Card", icon: CreditCard },
            { id: "officials", label: "Assigned Officials", icon: UserCheck },
            { id: "profile", label: "My Profile", icon: User },
          ],
        },
      ]
    : [
        {
          heading: "Overview",
          items: [
            { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
          ],
        },
        {
          heading: "Attendance & Leave",
          items: [
            { id: "attendance", label: "Attendance & OT", icon: Clock },
            { id: "leaves", label: "My Leaves", icon: CalendarDays },
          ],
        },
        {
          heading: "Work & Communication",
          items: [
            {
              id: "work_logs",
              label: workspace?.stats?.assigned_works_pending
                ? `Work Logs (${workspace.stats.assigned_works_pending})`
                : "Work Logs & Tasks",
              icon: ClipboardList,
            },
            { id: "chat", label: "Teams Chat & Groups", icon: MessageSquare },
            { id: "meet", label: "Video Meet & Calls", icon: Video },
            { id: "blogs", label: "Blogs & Highlights", icon: Newspaper },
            { id: "inbox", label: unreadBadge ? `Notifications (${unreadBadge})` : "Notifications & Mails", icon: Bell },
          ],
        },
        {
          heading: "Support & Payroll",
          items: [
            { id: "tickets", label: "Ticket Request", icon: LifeBuoy },
            { id: "payouts", label: "Payouts & Payslips", icon: IndianRupee },
          ],
        },
        {
          heading: "Identity & Profile",
          items: [
            { id: "id_card", label: "Virtual ID Card", icon: CreditCard },
            { id: "officials", label: "Assigned Officials", icon: UserCheck },
            { id: "profile", label: "My Profile", icon: User },
          ],
        },
      ];

  const allNavItems = navGroups.flatMap((g) => g.items);
  const requestedTab = meetMatch ? "meet" : PATH_TO_TAB[normalizedPath];
  const isAllowedTab = Boolean(
    requestedTab && allNavItems.some((item) => item.id === requestedTab)
  );
  if (!isAllowedTab) {
    return <Navigate to="/dashboard" replace />;
  }
  const resolvedTab = requestedTab;

  const hrSectionMap = {
    hr_admin_accounts: "admin_accounts",
    hr_onboarding: "onboarding",
    hr_staff: "staff",
    hr_tickets: "tickets",
    hr_leaves: "leaves",
    hr_attendance: "attendance",
    hr_att_requests: "att_requests",
    hr_payouts: "payouts",
  };

  return (
    <div className="h-[100dvh] w-full flex overflow-hidden bg-gradient-to-br from-indigo-100/70 via-slate-50/75 to-teal-100/70 dark:from-slate-950 dark:via-indigo-950/90 dark:to-slate-900 text-slate-900 dark:text-slate-100 transition-colors">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}
      {/* Pinned & Collapsible Left Sidebar (Glassy Finish + Glassy Options in Light & Dark) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 h-full bg-white/50 dark:bg-slate-950/55 backdrop-blur-2xl border-r border-white/75 dark:border-white/10 text-slate-800 dark:text-slate-100 shadow-[4px_0_28px_-10px_rgba(30,41,59,0.14)] flex flex-col justify-between transition-all duration-300 lg:static lg:translate-x-0 shrink-0 ${
          sidebarCollapsed ? "w-64 lg:w-20" : "w-64"
        } ${mobileMenuOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
          <div
            className={`h-16 border-b border-white/70 dark:border-white/10 flex items-center sticky top-0 bg-white/55 dark:bg-slate-950/60 backdrop-blur-2xl z-10 ${
              sidebarCollapsed ? "px-3 lg:justify-center justify-between" : "px-4 justify-between"
            }`}
          >
            <div className={`flex items-center gap-2.5 ${sidebarCollapsed ? "lg:hidden" : ""}`}>
              <img
                src="/logononame.png"
                alt="GramBasket"
                className="h-9 w-9 object-contain shrink-0"
              />
              <div className="min-w-0">
                <div className="text-sm font-extrabold leading-none truncate text-slate-900 dark:text-white">
                  GramBasket
                </div>
                <div className="text-[10px] text-brand-600 dark:text-indigo-300 font-semibold mt-0.5 uppercase truncate">
                  {profile?.position_label || effectiveRole}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={toggleSidebarCollapsed}
                title={sidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar to Half"}
                className="hidden lg:inline-flex p-1.5 rounded-lg glass-option text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition"
              >
                {sidebarCollapsed ? (
                  <PanelLeftOpen className="w-4 h-4" />
                ) : (
                  <PanelLeftClose className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="lg:hidden p-1.5 rounded-lg glass-option text-slate-600 dark:text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="p-2.5 space-y-4">
            {navGroups.map((group) => (
              <div key={group.heading} className="space-y-1.5">
                {!sidebarCollapsed ? (
                  <div className="px-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                    {group.heading}
                  </div>
                ) : (
                  <div className="hidden lg:block border-t border-white/60 dark:border-white/10 my-1.5" />
                )}
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = resolvedTab === item.id;
                  const targetPath = TAB_TO_PATH[item.id] || "/dashboard";
                  return (
                    <Link
                      key={item.id}
                      to={targetPath}
                      title={item.label}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`w-full py-2.5 rounded-xl text-xs font-bold flex items-center transition ${
                        sidebarCollapsed
                          ? "px-3.5 lg:px-0 lg:justify-center gap-2.5 lg:gap-0"
                          : "px-3.5 gap-2.5"
                      } ${
                        active
                          ? "bg-gradient-to-r from-brand-600/95 to-indigo-600/95 backdrop-blur-md border border-white/35 text-white shadow-md shadow-brand-600/25"
                          : "glass-option text-slate-700 dark:text-slate-200 hover:text-brand-700 dark:hover:text-white"
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className={sidebarCollapsed ? "lg:hidden truncate" : "truncate"}>
                        {item.label}
                      </span>
                    </Link>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <div className="p-3 border-t border-white/70 dark:border-white/10 space-y-2.5 shrink-0">
          <div
            className={`glass-option rounded-xl p-2.5 flex items-center gap-2.5 ${
              sidebarCollapsed ? "lg:justify-center" : ""
            }`}
          >
            {profile?.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={profile.full_name}
                className="w-9 h-9 rounded-lg avatar-hq border border-white/70 dark:border-slate-700 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-lg bg-brand-600 text-white font-extrabold text-xs flex items-center justify-center shrink-0">
                {(profile?.full_name || "GB").slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className={`min-w-0 ${sidebarCollapsed ? "lg:hidden" : ""}`}>
              <div className="text-xs font-bold truncate text-slate-900 dark:text-white">
                {profile?.full_name}
              </div>
              <div className="text-[11px] text-brand-700 dark:text-indigo-300 font-mono truncate">
                {profile?.employee_code}
              </div>
              <div className="text-[10px] uppercase text-slate-500 dark:text-slate-400 truncate">
                {profile?.position_label || effectiveRole}
              </div>
            </div>
          </div>
          <button
            type="button"
            title="Logout"
            onClick={handleLogout}
            className="w-full px-3 py-2 rounded-xl glass-option text-slate-700 dark:text-slate-200 hover:bg-rose-600 hover:text-white hover:border-rose-500 dark:hover:bg-rose-600 text-xs font-bold flex items-center justify-center gap-2 transition"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span className={sidebarCollapsed ? "lg:hidden" : ""}>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 h-full overflow-hidden">
        {/* Pinned Top Header */}
        <header className="h-14 sm:h-16 shrink-0 bg-white/55 dark:bg-slate-950/55 backdrop-blur-2xl border-b border-white/75 dark:border-white/10 px-3 sm:px-6 flex items-center justify-between gap-2 z-20 transition-colors">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2 truncate">
                {allNavItems.find((n) => n.id === resolvedTab)?.label || "Workspace"}
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:block truncate">
                {profile?.designation} • {profile?.department} • {profile?.work_mode_label || "On-Site"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 relative">
            {/* Teams-Style Presence Status Bar */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setPresenceNoteInput(profile?.presence_note || "");
                  setPresenceMenuOpen((v) => !v);
                }}
                className="px-2.5 py-1.5 rounded-xl glass-option border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800"
                title="Set Teams Presence Status"
              >
                <PresenceDot status={profile?.presence_status || "available"} />
                <span className="hidden md:inline">
                  {PRESENCE_META[profile?.presence_status || "available"]?.label || "Available"}
                </span>
              </button>

              {presenceMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-3 space-y-2 z-50 text-xs">
                  <div className="text-[10px] font-extrabold uppercase text-slate-400 px-1">
                    Set Status (Microsoft Teams Style)
                  </div>
                  <div className="space-y-1">
                    {Object.entries(PRESENCE_META).map(([key, meta]) => (
                      <button
                        key={key}
                        type="button"
                        disabled={savingPresence}
                        onClick={async () => {
                          setSavingPresence(true);
                          try {
                            const res = await updatePresenceStatus(token, key, presenceNoteInput);
                            setWorkspace((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    profile: {
                                      ...prev.profile,
                                      presence_status: res.presence_status,
                                      presence_note: res.presence_note,
                                    },
                                  }
                                : prev
                            );
                            setPresenceMenuOpen(false);
                          } finally {
                            setSavingPresence(false);
                          }
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-xl flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 ${
                          (profile?.presence_status || "available") === key
                            ? "bg-indigo-50 dark:bg-indigo-950/60 font-extrabold text-brand-700 dark:text-indigo-300"
                            : "font-semibold"
                        }`}
                      >
                        <PresenceDot status={key} />
                        <span>{meta.label}</span>
                      </button>
                    ))}
                  </div>
                  <input
                    value={presenceNoteInput}
                    onChange={(e) => setPresenceNoteInput(e.target.value)}
                    placeholder="Status note (e.g. In meeting)"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-[11px]"
                  />
                </div>
              )}
            </div>

            {/* Notification Bell Shortcut */}
            <button
              type="button"
              onClick={() => navigateToTab("inbox")}
              className="relative p-2 rounded-xl glass-option border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Notifications & Mails"
            >
              <Bell className="w-4 h-4 text-slate-700 dark:text-slate-200" />
              {unreadBadge > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-extrabold flex items-center justify-center">
                  {unreadBadge}
                </span>
              )}
            </button>

            <ThemeToggle compact />
            <span className="hidden md:inline-block px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-extrabold uppercase">
              {effectiveRole}
            </span>
            <span className="px-2 sm:px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] sm:text-[11px] font-mono font-bold inline-flex items-center gap-1 shrink-0">
              <BadgeCheck className="w-3 sm:w-3.5 h-3 sm:h-3.5" /> {profile?.employee_code}
            </span>
          </div>
        </header>

        {/* Scrollable Workspace Area */}
        <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden pb-20 lg:pb-0">
          <div className="min-h-full flex flex-col justify-between">
            <div
              className={
                resolvedTab === "chat"
                  ? "w-full h-full flex-1 p-0 sm:p-2 space-y-2"
                  : "w-full p-3 sm:p-5 space-y-5"
              }
            >
            {appUpdateInfo && (!updateDismissed || appUpdateInfo.force_update) && (
              <AppUpdateBanner
                updateInfo={appUpdateInfo}
                onDismiss={() => setUpdateDismissed(true)}
              />
            )}
            {profile?.is_suspended && (
              <div className="rounded-2xl bg-rose-600 text-white p-4 shadow-lg flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-6 h-6 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-extrabold text-sm">
                      Account Suspended — Only Your Manager Can Remove Suspension
                    </div>
                    <div className="text-xs text-rose-100 mt-0.5">
                      {profile?.suspension_reason ||
                        "Exceeded 2 late check-ins in this month. Contact your Reporting Manager to lift this suspension."}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigateToTab("chat")}
                  className="px-3.5 py-2 rounded-xl bg-white text-rose-700 font-extrabold text-xs shrink-0"
                >
                  Message Manager
                </button>
              </div>
            )}

            {liveToast && (
              <div
                onClick={() => {
                  if (liveToast.link) navigate(liveToast.link);
                  setLiveToast(null);
                }}
                className="cursor-pointer rounded-2xl bg-slate-900 text-white border border-indigo-400/50 px-4 py-3 shadow-xl flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Bell className="w-4 h-4 text-amber-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-extrabold text-xs truncate">{liveToast.title}</div>
                    <div className="text-[11px] text-slate-300 truncate">{liveToast.body}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLiveToast(null);
                  }}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {resolvedTab === "dashboard" && isHighLevel && (
              <div className="space-y-6 animate-slideUpFade">
                {/* Executive / Super Admin Welcome Banner */}
                <div className="relative overflow-hidden bg-gradient-to-br from-slate-900 via-brand-800 to-indigo-700 text-white rounded-3xl p-6 shadow-glass flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
                  <div className="relative">
                    <p className="text-xs font-semibold text-indigo-200 flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5 text-amber-300" />
                      {getGreetingBannerText()} • {motivationalQuote}
                    </p>
                    <h2 className="text-2xl font-extrabold mt-1">
                      Welcome, {profile?.full_name}
                    </h2>
                  </div>

                  <div className="relative flex flex-wrap items-center gap-2 shrink-0">
                    <span className="px-3.5 py-2 rounded-xl bg-white/15 backdrop-blur-md border border-white/25 text-xs font-extrabold inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                      Leadership Portal
                    </span>
                  </div>
                </div>

                {/* High-Level Command Shortcuts */}
                <div className="grid sm:grid-cols-3 gap-3.5">
                  <button
                    type="button"
                    onClick={() => navigateToTab("hr_staff")}
                    className="p-4 rounded-2xl bg-white border border-slate-200 hover:border-brand-400 shadow-card text-left transition"
                  >
                    <div className="text-xs font-extrabold text-indigo-700 flex items-center gap-1.5">
                      <Award className="w-4 h-4" /> All Employees &amp; Promotions
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      View complete staff details, salaries, MFA status &amp; promote employee ranks.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateToTab("hr_onboarding")}
                    className="p-4 rounded-2xl bg-white border border-slate-200 hover:border-brand-400 shadow-card text-left transition"
                  >
                    <div className="text-xs font-extrabold text-brand-700 flex items-center gap-1.5">
                      <UserPlus className="w-4 h-4" /> Onboard New Team Member
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Provision GBT IDs across TL, Deputy Manager, Manager &amp; Dept Head positions.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      navigateToTab(profile?.is_superuser ? "hr_admin_accounts" : "hr_payouts")
                    }
                    className="p-4 rounded-2xl bg-white border border-slate-200 hover:border-brand-400 shadow-card text-left transition"
                  >
                    <div className="text-xs font-extrabold text-emerald-700 flex items-center gap-1.5">
                      {profile?.is_superuser ? (
                        <Shield className="w-4 h-4" />
                      ) : (
                        <IndianRupee className="w-4 h-4" />
                      )}
                      {profile?.is_superuser
                        ? "Manage C-Suite / HR / Admin"
                        : "Payroll & Salary Payouts"}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {profile?.is_superuser
                        ? "Super Admin exclusive: add or update CEO, Founder, CFO, COO & HR accounts."
                        : "Inspect monthly payroll disbursements and organization salary totals."}
                    </p>
                  </button>
                </div>

                {/* Organization KPIs */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
                  {[
                    {
                      label: "Active Employees",
                      value: execSummary?.active_staff ?? 0,
                      color: "text-brand-700",
                    },
                    {
                      label: "Clocked In Today",
                      value: execSummary?.clocked_in_today ?? 0,
                      color: "text-emerald-600",
                    },
                    {
                      label: "On Break Now",
                      value: execSummary?.on_break_now ?? 0,
                      color: "text-amber-600",
                    },
                    {
                      label: "On Leave Today",
                      value: execSummary?.on_leave_today ?? 0,
                      color: "text-purple-600",
                    },
                    {
                      label: "Pending Leaves / Att",
                      value:
                        (execSummary?.pending_leaves ?? 0) +
                        (execSummary?.pending_attendance_requests ?? 0),
                      color: "text-rose-600",
                    },
                    {
                      label: "Monthly Payroll Pool",
                      value: `₹${Number(execSummary?.monthly_payroll_commitment || 0).toLocaleString("en-IN")}`,
                      color: "text-slate-900",
                    },
                  ].map((s) => (
                    <div
                      key={s.label}
                      className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card"
                    >
                      <div className="text-[11px] font-semibold text-slate-500">{s.label}</div>
                      <div className={`text-xl sm:text-2xl font-extrabold mt-1 ${s.color}`}>
                        {s.value}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Live Employee Status Monitor (All Employees: Photo, Phone, Mail, Check-In/Out, Break, Leaves) */}
                {(() => {
                  const roster = execSummary?.live_roster || [];
                  const filteredRoster = roster.filter((emp) => {
                    if (execRosterFilter === "all") return true;
                    return emp.live_status?.state === execRosterFilter;
                  });
                  return (
                    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                            <Users className="w-4 h-4 text-brand-600" />
                            Live Employee Status Monitor ({roster.length})
                          </h3>
                          <p className="text-[11px] text-slate-500">
                            Real-time Check-In, Check-Out, Breaks, Leaves &amp; Contact details across every employee. Click any person to inspect &amp; manage everything.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigateToTab("hr_staff")}
                          className="px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold"
                        >
                          Open Full Directory →
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        {[
                          { key: "all", label: `All (${roster.length})` },
                          { key: "checked_in", label: "Checked In" },
                          { key: "on_break", label: "On Break" },
                          { key: "checked_out", label: "Checked Out" },
                          { key: "on_leave", label: "On Leave" },
                          { key: "not_checked_in", label: "Not Checked In" },
                        ].map((f) => (
                          <button
                            key={f.key}
                            type="button"
                            onClick={() => setExecRosterFilter(f.key)}
                            className={`px-3 py-1 rounded-xl font-bold border transition ${
                              execRosterFilter === f.key
                                ? "bg-slate-900 dark:bg-brand-600 text-white border-slate-900"
                                : "bg-slate-50 text-slate-700 border-slate-200 hover:border-brand-300"
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                              <th className="py-2.5 px-3">Employee</th>
                              <th className="py-2.5 px-3">Phone &amp; Mail</th>
                              <th className="py-2.5 px-3">Status</th>
                              <th className="py-2.5 px-3">Check-In / Check-Out</th>
                              <th className="py-2.5 px-3">Breaks / Leaves</th>
                              <th className="py-2.5 px-3 text-right">Inspect</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredRoster.length === 0 ? (
                              <tr>
                                <td colSpan={6} className="py-8 text-center text-slate-400">
                                  No employees in this status filter.
                                </td>
                              </tr>
                            ) : (
                              filteredRoster.map((emp) => {
                                const ls = emp.live_status || {};
                                return (
                                  <tr key={emp.id} className="hover:bg-slate-50/70">
                                    <td className="py-2.5 px-3">
                                      <button
                                        type="button"
                                        onClick={() => setExecDetailEmpId(emp.id)}
                                        className="flex items-center gap-2.5 text-left group"
                                      >
                                        {emp.avatar_url ? (
                                          <img
                                            src={emp.avatar_url}
                                            alt={emp.full_name}
                                            className="w-9 h-9 rounded-xl avatar-hq border border-slate-200 shrink-0"
                                          />
                                        ) : (
                                          <div className="w-9 h-9 rounded-xl bg-brand-600 text-white font-extrabold text-[11px] flex items-center justify-center shrink-0">
                                            {(emp.full_name || "GB").slice(0, 2).toUpperCase()}
                                          </div>
                                        )}
                                        <div>
                                          <div className="font-bold text-slate-900 group-hover:text-brand-700 group-hover:underline">
                                            {emp.full_name}
                                          </div>
                                          <div className="text-[10px] text-slate-500">
                                            <span className="font-mono font-bold text-brand-700">
                                              {emp.employee_code}
                                            </span>{" "}
                                            • {emp.position_label} • {emp.department}
                                          </div>
                                        </div>
                                      </button>
                                    </td>
                                    <td className="py-2.5 px-3 space-y-0.5 text-[11px]">
                                      <div className="flex items-center gap-1 text-slate-700">
                                        <Mail className="w-3 h-3 text-brand-600 shrink-0" />
                                        <a href={`mailto:${emp.email}`} className="hover:underline truncate max-w-[170px]">
                                          {emp.email || "—"}
                                        </a>
                                      </div>
                                      <div className="flex items-center gap-1 text-slate-700">
                                        <Phone className="w-3 h-3 text-emerald-600 shrink-0" />
                                        <a href={`tel:${emp.phone}`} className="hover:underline font-semibold">
                                          {emp.phone || "—"}
                                        </a>
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3">
                                      <span
                                        className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold uppercase ${getLiveStatusBadgeStyle(
                                          ls.state
                                        )}`}
                                      >
                                        {ls.state_label || "—"}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-3 text-[11px]">
                                      <div>
                                        In: <strong>{formatTimeShort(ls.check_in_at)}</strong> → Out:{" "}
                                        <strong>
                                          {ls.check_out_at
                                            ? formatTimeShort(ls.check_out_at)
                                            : ls.check_in_at
                                            ? "Active"
                                            : "—"}
                                        </strong>
                                      </div>
                                      <div className="text-[10px] text-slate-400">
                                        Logged: {ls.hours_worked || "0.00"}h • {emp.work_mode_label}
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3 text-[11px]">
                                      <div className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                                        <Coffee className="w-3 h-3" /> {ls.total_break_minutes || 0}m
                                      </div>
                                      {ls.pending_leaves_count > 0 && (
                                        <div className="text-[10px] text-purple-700 font-bold">
                                          {ls.pending_leaves_count} pending leave(s)
                                        </div>
                                      )}
                                      {ls.today_leave && (
                                        <div className="text-[10px] text-purple-700 font-semibold">
                                          {ls.today_leave.leave_type} ({ls.today_leave.status})
                                        </div>
                                      )}
                                    </td>
                                    <td className="py-2.5 px-3 text-right">
                                      <button
                                        type="button"
                                        onClick={() => setExecDetailEmpId(emp.id)}
                                        className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-brand-600 text-white font-bold text-[11px] inline-flex items-center gap-1"
                                      >
                                        <Eye className="w-3 h-3" /> View Details
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })()}

                {/* Department Breakdown & Rank Distribution */}
                <div className="grid lg:grid-cols-2 gap-5">
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-brand-600" /> Department Headcount &amp; Payroll
                      </h3>
                      <button
                        type="button"
                        onClick={() => navigateToTab("hr_staff")}
                        className="text-xs font-bold text-brand-600"
                      >
                        Directory
                      </button>
                    </div>
                    {(execSummary?.departments || []).map((d) => (
                      <div
                        key={d.department}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                      >
                        <div>
                          <div className="font-bold text-slate-800">{d.department}</div>
                          <div className="text-[11px] text-slate-500">
                            {d.count} active member{d.count === 1 ? "" : "s"}
                          </div>
                        </div>
                        <div className="font-extrabold text-emerald-700">
                          ₹{Number(d.payroll || 0).toLocaleString("en-IN")} / mo
                        </div>
                      </div>
                    ))}
                    {(execSummary?.departments || []).length === 0 && (
                      <p className="text-xs text-slate-400">No departments found.</p>
                    )}
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                        <Award className="w-4 h-4 text-indigo-600" /> Workforce Position Breakdown
                      </h3>
                      <span className="text-[11px] font-bold text-slate-400">
                        MFA Enrolled: {execSummary?.mfa_enrolled_staff ?? 0}/{execSummary?.active_staff ?? 0}
                      </span>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-2.5">
                      {(execSummary?.ranks || []).map((r) => (
                        <div
                          key={r.position}
                          className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                        >
                          <span className="font-bold text-slate-800 truncate">{r.position_label}</span>
                          <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 font-extrabold text-brand-700">
                            {r.count}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {resolvedTab === "dashboard" && !isHighLevel && (
              <div className="space-y-5 animate-slideUpFade">
                {/* Clean Glassy Welcome Banner: Greeting + Motivation, Name, Check-In/Out, Break Used & Actions */}
                <div className="relative overflow-hidden bg-gradient-to-br from-brand-700 via-indigo-600 to-violet-700 dark:from-slate-900 dark:via-indigo-950 dark:to-brand-900 text-white rounded-3xl p-6 sm:p-7 shadow-glass border border-white/20 dark:border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                  <div className="pointer-events-none absolute -right-14 -top-14 h-52 w-52 rounded-full bg-white/10 blur-3xl animate-floatSlow" />
                  <div className="pointer-events-none absolute -left-12 -bottom-16 h-44 w-44 rounded-full bg-emerald-400/15 blur-3xl" />

                  <div className="relative space-y-2.5">
                    <p className="text-xs font-semibold text-indigo-100/95 flex flex-wrap items-center gap-2">
                      <span>{getGreetingBannerText()}</span>
                      <span className="opacity-60">•</span>
                      <span className="text-amber-200 font-bold">{motivationalQuote}</span>
                    </p>
                    <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                      Welcome, {profile?.full_name} 👋
                    </h2>
                    <div className="flex flex-wrap items-center gap-2.5 pt-0.5 text-xs">
                      {shiftWindow?.is_week_off && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-400/25 backdrop-blur-md border border-indigo-200/40 font-bold text-indigo-100">
                          <CalendarDays className="w-3.5 h-3.5 text-indigo-200" />
                          Week Off (Check-In / Check-Out Open)
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 backdrop-blur-md border border-white/20 font-semibold text-white">
                        <Clock className="w-3.5 h-3.5 text-emerald-300" />
                        <span>
                          Check-In:{" "}
                          <strong>
                            {todayAtt?.check_in_at
                              ? formatClockTime(todayAtt.check_in_at)
                              : formatClockTime(shiftWindow?.start_at, "09:00 AM")}
                          </strong>
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 backdrop-blur-md border border-white/20 font-semibold text-white">
                        <Clock className="w-3.5 h-3.5 text-indigo-200" />
                        <span>
                          Check-Out:{" "}
                          <strong>
                            {todayAtt?.check_out_at
                              ? formatClockTime(todayAtt.check_out_at)
                              : formatClockTime(
                                  shiftWindow?.required_checkout_at || shiftWindow?.end_at,
                                  "06:00 PM"
                                )}
                          </strong>
                          {!todayAtt?.check_out_at && shiftWindow?.late_checkin_minutes > 0 && (
                            <span className="ml-1.5 text-[10px] text-amber-200 font-bold">
                              (+{shiftWindow.late_checkin_minutes}m late offset)
                            </span>
                          )}
                        </span>
                      </span>
                      {todayAtt?.is_late_checkin && (
                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-500/30 border border-rose-300/60 font-extrabold text-rose-100">
                          <AlertTriangle className="w-3.5 h-3.5" /> Late Login
                        </span>
                      )}
                      {(todayAtt?.is_on_break || (todayAtt?.total_break_minutes || 0) > 0) && (
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl backdrop-blur-md border font-semibold ${
                            todayAtt?.is_on_break
                              ? "bg-amber-400/25 border-amber-300/50 text-amber-100 animate-pulse"
                              : "bg-white/15 border-white/20 text-white"
                          }`}
                        >
                          <Coffee className="w-3.5 h-3.5 text-amber-300" />
                          {todayAtt?.is_on_break ? (
                            <span>
                              On {todayAtt.active_break_label || "Break"}:{" "}
                              <strong className="tabular-nums">
                                {liveBreakTotalMins}m {String(liveBreakRemSecs).padStart(2, "0")}s
                              </strong>
                            </span>
                          ) : (
                            <span>
                              Break Used: <strong>{todayAtt.total_break_minutes}m</strong>
                            </span>
                          )}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="relative flex flex-wrap items-center gap-2.5 shrink-0">
                    {isMobileDevice ? (
                      <div className="px-3.5 py-2.5 rounded-xl bg-rose-950/50 border border-rose-300/40 text-rose-100 text-xs font-bold inline-flex items-center gap-2 max-w-xs">
                        <Monitor className="w-4 h-4 shrink-0 text-rose-300" />
                        <span>Check-In &amp; Check-Out require desktop login.</span>
                      </div>
                    ) : (
                      <>
                        {!todayAtt?.check_in_at && !shiftWindow?.shift_ended && shiftWindow?.requires_late_approval && (
                          <button
                            type="button"
                            disabled={lateApprovalBusy || profile?.is_suspended || shiftWindow?.late_request_pending}
                            onClick={async () => {
                              const isManagerTier = shiftWindow?.late_tier === "manager";
                              const promptText = isManagerTier
                                ? "Check-in after 9:30 AM requires your assigned Manager's approval. Enter reason:"
                                : "Late check-in (9:10 AM – 9:30 AM) requires your assigned HR's approval. Enter reason:";
                              const reason = window.prompt(promptText);
                              if (!reason || reason.trim().length < 3) return;
                              setLateApprovalBusy(true);
                              try {
                                const nowD = new Date();
                                const hhmm = `${String(nowD.getHours()).padStart(2, "0")}:${String(nowD.getMinutes()).padStart(2, "0")}`;
                                await submitAttendanceRequest(token, {
                                  date: shiftWindow.shift_date,
                                  request_type: "late_checkin",
                                  requested_status: "present",
                                  requested_check_in: hhmm,
                                  reason: reason.trim(),
                                });
                                alert(
                                  isManagerTier
                                    ? "Late check-in approval request sent to your assigned Manager."
                                    : "Late check-in approval request sent to your assigned HR."
                                );
                                loadWorkspace(token);
                              } catch (e) {
                                alert(e.message || "Could not submit late check-in request.");
                              } finally {
                                setLateApprovalBusy(false);
                              }
                            }}
                            className="px-4 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm shadow-lg transition disabled:opacity-60"
                          >
                            {lateApprovalBusy
                              ? "Requesting..."
                              : shiftWindow?.late_request_pending
                              ? shiftWindow?.late_tier === "manager"
                                ? "⏳ Manager Approval Pending"
                                : "⏳ HR Approval Pending"
                              : shiftWindow?.late_tier === "manager"
                              ? "⏳ Request Manager Late Check-In"
                              : "⏳ Request HR Late Check-In"}
                          </button>
                        )}
                        {!todayAtt?.check_in_at && !shiftWindow?.shift_ended && !shiftWindow?.requires_late_approval && (
                          <button
                            type="button"
                            disabled={punching || shiftWindow?.before_open || profile?.is_suspended}
                            onClick={() => setConfirmModal("check_in")}
                            title={
                              shiftWindow?.before_open && shiftWindow?.early_open_at
                                ? `Check-in not allowed before ${formatClockTime(shiftWindow.early_open_at)}`
                                : "Check in between 9:00 AM and 9:10 AM"
                            }
                            className="px-5 py-3 rounded-2xl bg-white text-brand-700 font-extrabold text-sm shadow-lg hover:bg-indigo-50 transition transform active:scale-95 disabled:opacity-50"
                          >
                            {punching
                              ? "Checking In..."
                              : profile?.is_suspended
                              ? "Account Suspended"
                              : shiftWindow?.before_open
                              ? `Opens ${formatClockTime(shiftWindow?.early_open_at)}`
                              : "Check In"}
                          </button>
                        )}
                        {!todayAtt?.check_in_at && shiftWindow?.shift_ended && (
                          <span className="px-4 py-2.5 rounded-xl bg-white/15 border border-white/25 text-rose-100 text-xs font-extrabold inline-flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5" /> Shift Window Ended
                          </span>
                        )}
                        {todayAtt?.check_in_at && !todayAtt?.check_out_at && (
                          <>
                            {todayAtt.is_on_break ? (
                              <button
                                type="button"
                                disabled={punching}
                                onClick={() => handleAttendanceAction("break_end")}
                                className="px-4 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm shadow-lg transition transform active:scale-95 inline-flex items-center gap-1.5 disabled:opacity-50"
                              >
                                <Play className="w-4 h-4" /> End Break
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={punching}
                                onClick={() => setBreakModalOpen(true)}
                                className="px-4 py-3 rounded-2xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/30 text-white font-extrabold text-sm shadow-md transition transform active:scale-95 inline-flex items-center gap-1.5 disabled:opacity-50"
                              >
                                <Coffee className="w-4 h-4 text-amber-300" /> Take Break
                              </button>
                            )}
                            {shiftWindow?.requires_early_checkout_approval ? (
                              <button
                                type="button"
                                disabled={lateApprovalBusy || shiftWindow?.early_checkout_pending}
                                onClick={async () => {
                                  const reqTimeStr = formatClockTime(
                                    shiftWindow?.required_checkout_at || shiftWindow?.end_at,
                                    "06:00 PM"
                                  );
                                  const reason = window.prompt(
                                    `Your required check-out is ${reqTimeStr}. Early check-out requires your assigned HR's approval. Enter reason:`
                                  );
                                  if (!reason || reason.trim().length < 3) return;
                                  setLateApprovalBusy(true);
                                  try {
                                    const nowD = new Date();
                                    const hhmm = `${String(nowD.getHours()).padStart(2, "0")}:${String(nowD.getMinutes()).padStart(2, "0")}`;
                                    await submitAttendanceRequest(token, {
                                      date: shiftWindow.shift_date,
                                      request_type: "early_checkout",
                                      requested_status: "half_day",
                                      requested_check_out: hhmm,
                                      reason: reason.trim(),
                                    });
                                    alert("Early check-out approval request sent to your assigned HR.");
                                    loadWorkspace(token);
                                  } catch (e) {
                                    alert(e.message || "Could not submit early check-out request.");
                                  } finally {
                                    setLateApprovalBusy(false);
                                  }
                                }}
                                className="px-4 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm shadow-lg transition disabled:opacity-60"
                              >
                                {shiftWindow?.early_checkout_pending
                                  ? "⏳ Early Check-Out Pending (HR)"
                                  : "⏳ Request Early Check-Out (HR)"}
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={punching}
                                onClick={() => setConfirmModal("check_out")}
                                className="px-5 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-white font-extrabold text-sm shadow-lg transition transform active:scale-95 disabled:opacity-50"
                              >
                                {punching ? "Checking Out..." : "👋 Check Out"}
                              </button>
                            )}
                          </>
                        )}
                        {todayAtt?.check_out_at && shiftWindow?.can_checkin_now && (
                          <button
                            type="button"
                            disabled={punching}
                            onClick={() => setConfirmModal("re_check_in")}
                            className="px-5 py-3 rounded-2xl bg-white text-brand-700 font-extrabold text-sm shadow-lg hover:bg-indigo-50 transition transform active:scale-95 inline-flex items-center gap-1.5 disabled:opacity-50"
                          >
                            🔄 Check In Again
                          </button>
                        )}
                        {todayAtt?.check_out_at && !shiftWindow?.can_checkin_now && (
                          <span className="px-4 py-2.5 rounded-2xl bg-emerald-500/25 border border-emerald-300/40 text-emerald-50 text-xs font-extrabold inline-flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                            Checked Out ✓
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Important Quick Links */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  {[
                    { tab: "attendance", label: "Attendance & Cal", emoji: "⏱️", icon: Clock, cls: "glass-surface glass-hover text-emerald-700 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-500/25" },
                    { tab: "tickets", label: "Raise Ticket", emoji: "🛟", icon: LifeBuoy, cls: "glass-surface glass-hover text-indigo-700 dark:text-indigo-300 border-indigo-200/70 dark:border-indigo-500/25" },
                    { tab: "inbox", label: `Mails & Alerts${unreadBadge ? ` (${unreadBadge})` : ""}`, emoji: "📬", icon: Bell, cls: "glass-surface glass-hover text-amber-700 dark:text-amber-300 border-amber-200/70 dark:border-amber-500/25" },
                    { tab: "leaves", label: "Apply Leave", emoji: "🗓️", icon: CalendarDays, cls: "glass-surface glass-hover text-purple-700 dark:text-purple-300 border-purple-200/70 dark:border-purple-500/25" },
                    { tab: "payouts", label: "Payslips", emoji: "💸", icon: IndianRupee, cls: "glass-surface glass-hover text-brand-700 dark:text-indigo-300 border-brand-200/70 dark:border-indigo-500/25" },
                    { tab: "id_card", label: "Virtual ID Card", emoji: "🪪", icon: CreditCard, cls: "glass-surface glass-hover text-slate-700 dark:text-slate-200 border-slate-200/70 dark:border-slate-700" },
                  ].map((ql) => {
                    const QIcon = ql.icon;
                    return (
                      <button
                        key={ql.tab}
                        type="button"
                        onClick={() => navigateToTab(ql.tab)}
                        className={`p-3.5 rounded-2xl border text-left ${ql.cls}`}
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <QIcon className="w-4 h-4" />
                          <span className="text-sm">{ql.emoji}</span>
                        </div>
                        <div className="text-xs font-extrabold leading-tight">{ql.label}</div>
                      </button>
                    );
                  })}
                </div>

                {/* KPIs */}
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
                  {[
                    { label: "Full Days (Month)", emoji: "✅", value: workspace?.stats?.present_days_30d ?? 0, color: "text-emerald-600 dark:text-emerald-400" },
                    { label: "Half Days", emoji: "🌤️", value: workspace?.stats?.half_days_month ?? 0, color: "text-amber-600 dark:text-amber-400" },
                    { label: "Approved OT Hours", emoji: "⚡", value: `${workspace?.stats?.overtime_approved_hours ?? 0}h`, color: "text-brand-700 dark:text-indigo-400" },
                    { label: "Open Tickets", emoji: "🎫", value: workspace?.stats?.open_tickets ?? 0, color: "text-indigo-600 dark:text-indigo-300" },
                    { label: "Unread Alerts", emoji: "🔔", value: unreadBadge, color: "text-rose-600 dark:text-rose-400" },
                  ].map((k) => (
                    <div key={k.label} className="glass-surface glass-hover rounded-2xl p-4">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <span>{k.label}</span>
                        <span>{k.emoji}</span>
                      </div>
                      <div className={`text-2xl font-extrabold mt-1 tabular-nums ${k.color}`}>{k.value}</div>
                    </div>
                  ))}
                </div>

                {/* Recent Tickets & Recent Notifications / Mails */}
                <div className="grid lg:grid-cols-2 gap-5">
                  <div className="glass-surface rounded-2xl p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                        <LifeBuoy className="w-4 h-4 text-brand-600 dark:text-indigo-400" /> Recent Tickets
                      </h3>
                      <button
                        type="button"
                        onClick={() => navigateToTab("tickets")}
                        className="text-xs font-bold text-brand-600 dark:text-indigo-400 hover:underline"
                      >
                        Manage Tickets →
                      </button>
                    </div>
                    {(workspace?.tickets || []).slice(0, 4).map((t) => (
                      <div
                        key={t.id}
                        className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 flex items-center justify-between gap-2 text-xs transition hover:border-brand-400"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-white truncate">
                            <span className="font-mono text-brand-700 dark:text-indigo-300">{t.ticket_number}</span> • {t.subject}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            With: {t.current_handler_name || t.assigned_hr_name || "HR Desk"}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold uppercase shrink-0">
                          {t.status}
                        </span>
                      </div>
                    ))}
                    {(workspace?.tickets || []).length === 0 && (
                      <p className="text-xs text-slate-400">All clear — no tickets submitted yet.</p>
                    )}
                  </div>

                  <div className="glass-surface rounded-2xl p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                        <Mail className="w-4 h-4 text-amber-600 dark:text-amber-400" /> Notifications &amp; Official Mails
                      </h3>
                      <button
                        type="button"
                        onClick={() => navigateToTab("inbox")}
                        className="text-xs font-bold text-brand-600 dark:text-indigo-400 hover:underline"
                      >
                        Open Inbox →
                      </button>
                    </div>
                    {(workspace?.notifications || []).slice(0, 3).map((n) => (
                      <div
                        key={`n-${n.id}`}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900 truncate">{n.title}</span>
                          {!n.is_read && (
                            <span className="px-1.5 py-0.5 rounded bg-brand-600 text-white text-[9px] font-extrabold uppercase">
                              New
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">{n.message}</div>
                      </div>
                    ))}
                    {(workspace?.mails || []).slice(0, 2).map((m) => (
                      <div
                        key={`m-${m.id}`}
                        className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200/70 text-xs"
                      >
                        <div className="font-bold text-emerald-950 truncate">Mail: {m.subject}</div>
                        <div className="text-[11px] text-emerald-800 truncate">{m.body_preview}</div>
                      </div>
                    ))}
                    {(workspace?.notifications || []).length === 0 &&
                      (workspace?.mails || []).length === 0 && (
                        <p className="text-xs text-slate-400">No notifications or emails yet.</p>
                      )}
                  </div>
                </div>
              </div>
            )}

            {resolvedTab === "id_card" && <VirtualIdCardPage profile={profile} token={token} />}

            {resolvedTab === "attendance" && (() => {
              const selectedDay =
                (monthCal?.days || []).find((d) => d.date === attReqForm.date) || null;
              return (
              <div className="space-y-6 text-xs">
                {/* Monthly Calendar (Left) + Summary Sidebar (Right) */}
                <div className="grid lg:grid-cols-12 gap-5 items-start">
                  <div className="lg:col-span-7 glass-surface rounded-2xl p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                          Monthly Attendance Calendar
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Click any day to inspect attendance &amp; hours. Sat &amp; Sun are Week Offs (check-in / check-out supported if working).
                        </p>
                      </div>
                      <input
                        type="month"
                        value={attMonth}
                        onChange={(e) => handleMonthChange(e.target.value)}
                        className="px-2.5 py-1.5 rounded-xl border border-slate-300 text-xs font-bold bg-white"
                      />
                    </div>

                    <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-extrabold text-slate-400 uppercase">
                      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                        <div key={d} className="py-1">
                          {d}
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-7 gap-1">
                      {Array.from({ length: monthCal?.first_weekday || 0 }).map((_, idx) => (
                        <div key={`pad-${idx}`} className="h-12 rounded-lg bg-slate-50/50" />
                      ))}
                      {(monthCal?.days || []).map((cell) => {
                        const badgeMap = {
                          present: "bg-emerald-50 border-emerald-200 text-emerald-800",
                          wfh: "bg-teal-50 border-teal-200 text-teal-800",
                          half_day: "bg-amber-50 border-amber-200 text-amber-800",
                          absent: "bg-rose-50 border-rose-200 text-rose-800",
                          week_off: "bg-slate-100 border-slate-200 text-slate-500",
                          holiday: "bg-indigo-50 border-indigo-200 text-indigo-800",
                          on_leave: "bg-purple-50 border-purple-200 text-purple-800",
                          upcoming: "bg-white border-slate-200 text-slate-400",
                        };
                        const shortLabel = {
                          present: "Full",
                          wfh: "WFH",
                          half_day: "Half",
                          absent: "Abs",
                          week_off: "Off",
                          holiday: "Hol",
                          on_leave: "Lve",
                          upcoming: "—",
                        }[cell.status] || "—";
                        const isSelected = attReqForm.date === cell.date;
                        return (
                          <button
                            key={cell.date}
                            type="button"
                            onClick={() => setAttReqForm((f) => ({ ...f, date: cell.date }))}
                            title={`${cell.date}: ${cell.label}`}
                            className={`h-12 px-1.5 py-1 rounded-lg border text-left flex flex-col justify-between transition hover:ring-2 hover:ring-brand-400 ${
                              badgeMap[cell.status] || badgeMap.upcoming
                            } ${isSelected ? "ring-2 ring-brand-600" : ""}`}
                          >
                            <div className="flex items-center justify-between w-full leading-none">
                              <span className="font-extrabold text-[11px]">{cell.day}</span>
                              {cell.hours_worked > 0 && (
                                <span className="text-[9px] font-mono">{cell.hours_worked}h</span>
                              )}
                            </div>
                            <div className="text-[9px] font-bold truncate w-full leading-none">
                              {shortLabel}
                              {cell.overtime_approved && cell.overtime_approved_hours > 0
                                ? ` +${cell.overtime_approved_hours}OT`
                                : ""}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 text-[10px] font-bold text-slate-600">
                      <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-emerald-400 inline-block" /> Full</span>
                      <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-amber-400 inline-block" /> Half Day</span>
                      <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-rose-400 inline-block" /> Absent</span>
                      <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-slate-300 inline-block" /> Week Off</span>
                      <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-indigo-400 inline-block" /> Holiday</span>
                      <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-purple-400 inline-block" /> Leave</span>
                    </div>
                  </div>

                  {/* Month Summary Sidebar */}
                  <div className="lg:col-span-5 space-y-4">
                    <div className="glass-surface rounded-2xl p-4 sm:p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                          Month Summary ({monthCal?.month || attMonth})
                        </h3>
                        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                          Total Logged: {monthCal?.summary?.total_hours ?? 0}h
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {[
                          {
                            label: "Full Days",
                            val: monthCal?.summary?.full_day_present ?? 0,
                            cls: "bg-emerald-50 border-emerald-200 text-emerald-800",
                          },
                          {
                            label: "Half Days",
                            val: monthCal?.summary?.half_day ?? 0,
                            cls: "bg-amber-50 border-amber-200 text-amber-800",
                          },
                          {
                            label: "Absent",
                            val: monthCal?.summary?.absent ?? 0,
                            cls: "bg-rose-50 border-rose-200 text-rose-800",
                          },
                          {
                            label: "Approved OT",
                            val: `${monthCal?.summary?.overtime_approved_hours ?? 0}h`,
                            cls: "bg-brand-50 border-brand-200 text-brand-800",
                          },
                          {
                            label: "Pending OT",
                            val: `${monthCal?.summary?.overtime_candidate_hours ?? 0}h`,
                            cls: "bg-sky-50 border-sky-200 text-sky-800",
                          },
                          {
                            label: "Week Off",
                            val: monthCal?.summary?.week_off ?? 0,
                            cls: "bg-slate-100 border-slate-200 text-slate-700",
                          },
                          {
                            label: "Holidays",
                            val: monthCal?.summary?.holidays ?? 0,
                            cls: "bg-indigo-50 border-indigo-200 text-indigo-800",
                          },
                          {
                            label: "On Leave",
                            val: monthCal?.summary?.on_leave ?? 0,
                            cls: "bg-purple-50 border-purple-200 text-purple-800",
                          },
                          {
                            label: "WFH Days",
                            val: monthCal?.summary?.wfh ?? 0,
                            cls: "bg-teal-50 border-teal-200 text-teal-800",
                          },
                        ].map((b) => (
                          <div key={b.label} className={`rounded-xl border p-2.5 ${b.cls}`}>
                            <div className="text-[10px] font-bold uppercase">{b.label}</div>
                            <div className="text-lg font-extrabold mt-0.5">{b.val}</div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {selectedDay && (
                      <div className="glass-surface rounded-2xl p-4 sm:p-5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                            Selected Day: {selectedDay.date}
                          </h4>
                          <span className="px-2.5 py-0.5 rounded-full bg-brand-50 border border-brand-200 text-brand-700 text-[10px] font-bold uppercase">
                            {selectedDay.label || selectedDay.status}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5 pt-1">
                          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                            <div className="text-[10px] font-bold uppercase text-slate-500">Logged Hours</div>
                            <div className="text-sm font-extrabold text-slate-900 mt-0.5">
                              {selectedDay.hours_worked || 0}h
                            </div>
                          </div>
                          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                            <div className="text-[10px] font-bold uppercase text-slate-500">Overtime</div>
                            <div className="text-sm font-extrabold text-slate-900 mt-0.5">
                              {selectedDay.overtime_approved && selectedDay.overtime_approved_hours > 0
                                ? `+${selectedDay.overtime_approved_hours}h`
                                : "0h"}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Discipline Policy, Weekly Warnings & Monthly Late Check-In Tracker */}
                    <div className="glass-surface rounded-2xl p-4 sm:p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                          Shift Rules &amp; Discipline Tracker
                        </h4>
                        <span className="text-[10px] font-bold text-slate-500">
                          9:00 AM – 6:00 PM • Break 30–60m
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-2.5">
                          <div className="text-[10px] font-bold uppercase text-amber-700">Weekly Warnings</div>
                          <div className="text-base font-extrabold text-amber-900 mt-0.5">
                            {workspace?.discipline_summary?.weekly_warning_count ?? 0} / 3
                          </div>
                          <div className="text-[9px] text-amber-700">3 = -1 Casual Leave</div>
                        </div>
                        <div className="rounded-xl border border-indigo-200 bg-indigo-50/80 p-2.5">
                          <div className="text-[10px] font-bold uppercase text-indigo-700">Week Half-Days</div>
                          <div className="text-base font-extrabold text-indigo-900 mt-0.5">
                            {workspace?.discipline_summary?.weekly_half_day_count ?? 0} / 2
                          </div>
                          <div className="text-[9px] text-indigo-700">&gt;2 = -1 Casual Leave</div>
                        </div>
                        <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-2.5">
                          <div className="text-[10px] font-bold uppercase text-rose-700">Month Late In</div>
                          <div className="text-base font-extrabold text-rose-900 mt-0.5">
                            {workspace?.discipline_summary?.monthly_late_checkin_count ?? 0} / 2
                          </div>
                          <div className="text-[9px] text-rose-700">&gt;2 = Account Suspend</div>
                        </div>
                      </div>
                      {(workspace?.warnings || []).length > 0 && (
                        <div className="space-y-1.5 pt-1 max-h-48 overflow-y-auto">
                          {(workspace.warnings || []).slice(0, 8).map((w) => (
                            <div
                              key={w.id}
                              className="px-3 py-2 rounded-xl bg-rose-50/80 border border-rose-200 text-rose-800 text-[11px] space-y-0.5"
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[9px] font-extrabold uppercase">
                                  {w.warning_type_label || w.warning_type}
                                </span>
                                <span className="font-mono font-bold">{w.date}</span>
                              </div>
                              <div>{w.message}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Unified Attendance & Overtime (OT) Section */}
                <div className="grid lg:grid-cols-12 gap-5 items-start">
                  <form
                    onSubmit={handleSubmitAttReq}
                    className="lg:col-span-5 glass-surface rounded-2xl p-4 sm:p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                          Attendance, OT &amp; Early Check-Out Request
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Submit regularizations, overtime claims, or early check-out approvals in one place.
                        </p>
                      </div>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Date
                        </label>
                        <input
                          type="date"
                          required
                          value={attReqForm.date}
                          onChange={(e) =>
                            setAttReqForm({ ...attReqForm, date: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Request Type
                        </label>
                        <select
                          value={attReqForm.request_type || "regularization"}
                          onChange={(e) => {
                            const reqType = e.target.value;
                            setAttReqForm((f) => ({
                              ...f,
                              request_type: reqType,
                              requested_status:
                                reqType === "overtime" || reqType === "early_checkout"
                                  ? "present"
                                  : f.requested_status,
                            }));
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        >
                          <option value="regularization">Attendance Regularization</option>
                          <option value="overtime">Overtime (OT) Claim</option>
                          <option value="early_checkout">Early Check-Out Approval</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Check-In (24h)
                        </label>
                        <input
                          type="time"
                          value={attReqForm.requested_check_in}
                          onChange={(e) =>
                            setAttReqForm({ ...attReqForm, requested_check_in: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Check-Out (24h)
                        </label>
                        <input
                          type="time"
                          value={attReqForm.requested_check_out}
                          onChange={(e) =>
                            setAttReqForm({ ...attReqForm, requested_check_out: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Reason / OT Summary
                      </label>
                      <textarea
                        rows={2}
                        required
                        value={attReqForm.reason}
                        onChange={(e) =>
                          setAttReqForm({ ...attReqForm, reason: e.target.value })
                        }
                        placeholder="Explain your regularization, extra OT work, or early check-out reason..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingAttReq}
                      className="w-full sm:w-auto px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold disabled:opacity-60"
                    >
                      {savingAttReq ? "Submitting..." : "Submit Attendance / OT Request"}
                    </button>

                    {(workspace?.attendance_requests || []).length > 0 && (
                      <div className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-2">
                        <div className="text-[11px] font-extrabold uppercase text-slate-500">
                          Recent Requests
                        </div>
                        <div className="space-y-1.5 max-h-48 overflow-y-auto">
                          {(workspace.attendance_requests || []).slice(0, 8).map((rq) => (
                            <div
                              key={rq.id}
                              className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900 dark:text-white truncate">
                                  {rq.date} • {rq.request_type_label || rq.request_type}
                                </div>
                                <div className="text-[11px] text-slate-500 truncate">
                                  {rq.reason || "—"}
                                </div>
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                                  rq.status === "approved"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : rq.status === "rejected"
                                    ? "bg-rose-100 text-rose-800"
                                    : "bg-amber-100 text-amber-800"
                                }`}
                              >
                                {rq.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </form>

                  <div className="lg:col-span-7 glass-surface rounded-2xl p-4 sm:p-5 space-y-3 overflow-x-auto">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                          Attendance &amp; Overtime (OT) Log
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Every shift record alongside candidate/approved OT hours and HR updates.
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-brand-50 border border-brand-200 text-brand-700 text-[10px] font-extrabold">
                        Approved OT: {monthCal?.summary?.overtime_approved_hours ?? 0}h
                      </span>
                    </div>
                    <table className="w-full text-left text-[11px]">
                      <thead className="border-b border-slate-200 dark:border-slate-700 text-[10px] uppercase text-slate-500">
                        <tr>
                          <th className="py-2 pr-2">Date</th>
                          <th className="py-2 px-2">Status</th>
                          <th className="py-2 px-2">In / Out</th>
                          <th className="py-2 px-2">Work</th>
                          <th className="py-2 px-2">Overtime (OT)</th>
                          <th className="py-2 pl-2">HR / Note</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {(workspace?.attendance_records || []).length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-6 text-center text-slate-400">
                              No attendance or OT records logged yet.
                            </td>
                          </tr>
                        ) : (
                          (workspace?.attendance_records || []).slice(0, 31).map((rec) => {
                            const fmtT = (iso) =>
                              iso
                                ? new Date(iso).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })
                                : "—";
                            return (
                              <tr key={rec.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                <td className="py-2 pr-2 font-mono font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                                  {rec.date}
                                </td>
                                <td className="py-2 px-2">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                      rec.status === "present" || rec.status === "wfh"
                                        ? "bg-emerald-50 text-emerald-700"
                                        : rec.status === "half_day"
                                        ? "bg-amber-50 text-amber-700"
                                        : rec.status === "on_leave"
                                        ? "bg-purple-50 text-purple-700"
                                        : "bg-rose-50 text-rose-700"
                                    }`}
                                  >
                                    {rec.status_label || rec.status}
                                  </span>
                                </td>
                                <td className="py-2 px-2 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                  {fmtT(rec.check_in_at)} – {fmtT(rec.check_out_at)}
                                </td>
                                <td className="py-2 px-2 font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                                  {Number(rec.hours_worked || 0).toFixed(2)}h
                                  {rec.total_break_minutes ? (
                                    <span className="text-[10px] text-slate-400 font-normal">
                                      {" "}({rec.total_break_minutes}m)
                                    </span>
                                  ) : null}
                                </td>
                                <td className="py-2 px-2 whitespace-nowrap">
                                  {rec.overtime_approved && Number(rec.overtime_approved_hours || 0) > 0 ? (
                                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold">
                                      +{Number(rec.overtime_approved_hours).toFixed(2)}h Approved
                                    </span>
                                  ) : Number(rec.overtime_candidate_hours || 0) > 0 ? (
                                    <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 font-bold">
                                      +{Number(rec.overtime_candidate_hours).toFixed(2)}h Pending
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </td>
                                <td className="py-2 pl-2 text-slate-500 dark:text-slate-400 max-w-[180px] truncate">
                                  {rec.hr_override_note || rec.overtime_note || "—"}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
              );
            })()}

            {resolvedTab === "work_logs" && (
              <WorkLogsPage
                token={token}
                profile={profile}
                lastWsEvent={lastWsEvent}
                onWorkspaceSync={() => loadWorkspace(token)}
              />
            )}

            {resolvedTab === "leaves" && (
              <div className="space-y-6 text-xs">
                {/* Annual Leave Quota Balances */}
                <div className="grid sm:grid-cols-3 gap-4">
                  {[
                    {
                      key: "casual",
                      title: "Casual Leave (12 / Year)",
                      note: "Max 3 consecutive days at once (>3 needs special HR approval)",
                      cls: "border-indigo-200 bg-indigo-50 text-indigo-900",
                    },
                    {
                      key: "sick",
                      title: "Sick Leave (12 / Year)",
                      note: "HR final approval required",
                      cls: "border-emerald-200 bg-emerald-50 text-emerald-900",
                    },
                    {
                      key: "emergency",
                      title: "Emergency Leave (10 / Year)",
                      note: "HR / Manager review required",
                      cls: "border-amber-200 bg-amber-50 text-amber-900",
                    },
                  ].map((q) => {
                    const bal = workspace?.leave_balances?.[q.key] || {
                      annual_limit: q.key === "emergency" ? 10 : 12,
                      used: 0,
                      pending: 0,
                      remaining: q.key === "emergency" ? 10 : 12,
                    };
                    return (
                      <div key={q.key} className={`rounded-2xl border p-4 space-y-1 ${q.cls}`}>
                        <div className="font-extrabold text-sm">{q.title}</div>
                        <div className="text-2xl font-extrabold">
                          {bal.remaining}{" "}
                          <span className="text-xs font-semibold opacity-75">
                            remaining / {bal.annual_limit}
                          </span>
                        </div>
                        <div className="text-[11px] opacity-80">
                          Used: {bal.used} • Pending: {bal.pending} • {q.note}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="grid lg:grid-cols-12 gap-6 items-start">
                  <form
                    onSubmit={handleApplyLeave}
                    className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-4"
                  >
                    <h2 className="text-base font-extrabold text-slate-900">Apply for Leave</h2>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Leave Type</label>
                      <select
                        value={leaveForm.leave_type}
                        onChange={(e) => setLeaveForm({ ...leaveForm, leave_type: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      >
                        <option value="casual">Casual Leave (12/yr • Max 3 at once)</option>
                        <option value="sick">Sick Leave (12/yr)</option>
                        <option value="emergency">Emergency Leave (10/yr)</option>
                        <option value="earned">Earned Leave</option>
                        <option value="unpaid">Loss of Pay (Unpaid)</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">From Date *</label>
                        <input
                          type="date"
                          required
                          value={leaveForm.start_date}
                          onChange={(e) =>
                            setLeaveForm({ ...leaveForm, start_date: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">To Date *</label>
                        <input
                          type="date"
                          required
                          value={leaveForm.end_date}
                          onChange={(e) => setLeaveForm({ ...leaveForm, end_date: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Reason *</label>
                      <textarea
                        rows={3}
                        required
                        value={leaveForm.reason}
                        onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                        placeholder="Brief reason for your leave request..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingLeave}
                      className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold"
                    >
                      {savingLeave ? "Submitting..." : "Submit Leave Request to HR"}
                    </button>
                  </form>

                  <div className="lg:col-span-7 space-y-3">
                    {(workspace?.leaves || []).map((l) => (
                      <div
                        key={l.id}
                        className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card flex items-start justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="font-extrabold text-slate-900 capitalize">
                            {l.leave_type} Leave • {l.days_count} day(s)
                            {l.needs_special_hr_approval && (
                              <span className="ml-2 px-2 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px]">
                                Special HR (&gt;3d Casual)
                              </span>
                            )}
                          </div>
                          <div className="text-slate-600">
                            {l.start_date} → {l.end_date} •{" "}
                            <span className="text-indigo-700 font-semibold">
                              {l.workflow_stage_label || "HR Review"}
                            </span>
                          </div>
                          <p className="text-slate-500">{l.reason}</p>
                          {l.manager_comment && (
                            <div className="text-[11px] bg-slate-50 border border-slate-200 px-2.5 py-1 rounded text-slate-700">
                              Manager ({l.manager_decision?.toUpperCase()}): {l.manager_comment}
                            </div>
                          )}
                          {l.review_note && (
                            <div className="text-[11px] text-indigo-700 font-semibold">
                              HR Final Note: {l.review_note}
                            </div>
                          )}
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase shrink-0 ${
                            l.status === "approved"
                              ? "bg-emerald-50 text-emerald-700"
                              : l.status === "rejected"
                              ? "bg-rose-50 text-rose-700"
                              : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {l.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {resolvedTab === "payouts" && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                      <th className="py-3 px-4">Month (1st Release)</th>
                      <th className="py-3 px-4">Attendance Days</th>
                      <th className="py-3 px-4">Gross Earnings</th>
                      <th className="py-3 px-4">PF / ESIC / Ded</th>
                      <th className="py-3 px-4">Net Payout &amp; UTR</th>
                      <th className="py-3 px-4 text-right">Payslip</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(workspace?.payouts || []).map((p) => (
                      <tr key={p.id}>
                        <td className="py-3.5 px-4">
                          <div className="font-mono font-bold">{p.month}</div>
                          <div className="text-[10px] text-slate-500">
                            Release: {p.release_date || "1st of Month"}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-[11px]">
                          Present {p.present_days}/{p.working_days} • Half {p.half_days}
                        </td>
                        <td className="py-3.5 px-4 font-semibold">
                          ₹{p.gross_earnings || p.basic_pay}
                        </td>
                        <td className="py-3.5 px-4 text-rose-600 text-[11px]">
                          -₹{p.total_deductions || p.deductions}
                          {(Number(p.pf_employee || 0) > 0 || Number(p.esic_employee || 0) > 0) && (
                            <div className="text-[10px] text-slate-500">
                              PF ₹{p.pf_employee} • ESIC ₹{p.esic_employee}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-extrabold text-emerald-700">₹{p.net_payout}</div>
                          <div className="font-mono text-[10px] text-slate-500">
                            {p.payment_reference}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setPayslipModal(p)}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 font-bold inline-flex items-center gap-1 hover:bg-slate-50"
                          >
                            <FileText className="w-3.5 h-3.5" /> View
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadOfficialPayslipPdf(profile, p)}
                            className="px-3 py-1.5 rounded-lg bg-brand-600 text-white font-bold inline-flex items-center gap-1 hover:bg-brand-700"
                          >
                            <Download className="w-3.5 h-3.5" /> PDF
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {resolvedTab === "profile" && (
              <ProfilePage
                profile={profile}
                workspace={workspace}
                profileForm={profileForm}
                setProfileForm={setProfileForm}
                avatarUpload={avatarUpload}
                setAvatarUpload={setAvatarUpload}
                savingProfile={savingProfile}
                profileNotice={profileNotice}
                profileError={profileError}
                onSaveProfile={handleSaveProfile}
                onUploadAvatar={(file) => handleSaveProfile(null, file)}
              />
            )}

            {resolvedTab === "tickets" && (
              <TicketsPage
                token={token}
                profile={profile}
                lastWsEvent={lastWsEvent}
                onTicketUpdated={() => loadWorkspace(token)}
              />
            )}

            {resolvedTab === "inbox" && (
              <InboxPage
                token={token}
                notifications={workspace?.notifications || []}
                mails={workspace?.mails || []}
                unreadCount={unreadBadge}
                onNotificationsChange={() => loadWorkspace(token)}
              />
            )}

            {resolvedTab === "chat" && (
              <ChatPage
                token={token}
                profile={profile}
                lastWsEvent={lastWsEvent}
                wsClient={wsClient}
                onStartCall={async (payload) => {
                  try {
                    const call = await startCallSession(token, payload);
                    openCallExperience(call);
                  } catch (e) {
                    alert(e.message || "Could not start call.");
                  }
                }}
              />
            )}

            {resolvedTab === "meet" && (
              <MeetPage
                token={token}
                profile={profile}
                lastWsEvent={lastWsEvent}
                initialJoinCode={meetMatch?.params?.code || ""}
                onStartCall={async (payload) => {
                  try {
                    const { _prewarmedStream, ...apiPayload } = payload;
                    const call = await startCallSession(token, apiPayload);
                    openCallExperience({ ...call, ...payload, _prewarmedStream });
                  } catch (e) {
                    alert(e.message || "Could not start meeting.");
                  }
                }}
                onJoinCall={(call) => openCallExperience(call)}
              />
            )}

            {resolvedTab === "blogs" && (
              <BlogsPage
                token={token}
                profile={profile}
                effectiveRole={effectiveRole}
              />
            )}

            {resolvedTab === "manager_team" && (
              <ManagerPanelPage
                token={token}
                lastWsEvent={lastWsEvent}
                onOpenWorkHub={() => navigateToTab("work_logs")}
              />
            )}

            {resolvedTab === "officials" && (() => {
              const assignedOfficials = Array.isArray(profile?.assigned_officials)
                ? profile.assigned_officials
                : [];
              return (
                <div className="space-y-5 text-xs">
                  <div className="glass-surface rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-brand-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                        <UserCheck className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                          Assigned Officials
                        </h2>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Your assigned HR, Reporting Manager, and Team Lead contacts.
                        </p>
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-full glass-option font-bold text-slate-700 dark:text-slate-200">
                      {assignedOfficials.length} Assigned
                    </span>
                  </div>

                  {assignedOfficials.length === 0 ? (
                    <div className="glass-surface rounded-2xl p-10 text-center text-slate-500 dark:text-slate-400 space-y-2">
                      <Users className="w-8 h-8 mx-auto opacity-45" />
                      <div className="font-bold text-sm text-slate-700 dark:text-slate-200">
                        No Assigned Officials Linked Yet
                      </div>
                      <p className="text-[11px]">
                        Only your assigned HR, Manager, or Team Lead will appear here once configured.
                      </p>
                    </div>
                  ) : (
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {assignedOfficials.map((off) => (
                        <div
                          key={off.id}
                          className="glass-surface glass-hover rounded-2xl p-5 space-y-4"
                        >
                          <div className="flex items-center gap-3.5">
                            {off.avatar_url ? (
                              <img
                                src={off.avatar_url}
                                alt={off.full_name}
                                className="w-14 h-14 rounded-2xl avatar-hq border border-white/80 dark:border-slate-700 shrink-0 shadow-sm"
                              />
                            ) : (
                              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-brand-600 to-indigo-600 text-white font-extrabold text-base flex items-center justify-center shrink-0 shadow-sm">
                                {(off.full_name || "GB").slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <span className="inline-block px-2.5 py-0.5 rounded-full bg-brand-50 border border-brand-200 text-brand-700 text-[10px] font-extrabold uppercase tracking-wide mb-1">
                                {off.relation}
                              </span>
                              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                                {off.full_name}
                              </h3>
                              <div className="font-mono text-[11px] font-bold text-brand-700 dark:text-indigo-300 truncate">
                                {off.employee_code}
                              </div>
                            </div>
                          </div>

                          <div className="space-y-2 pt-3 border-t border-slate-200/70 dark:border-slate-700/60">
                            <div className="flex items-center gap-2.5 text-slate-700 dark:text-slate-200 min-w-0">
                              <Mail className="w-4 h-4 text-brand-600 dark:text-indigo-300 shrink-0" />
                              {off.email ? (
                                <a
                                  href={`mailto:${off.email}`}
                                  className="truncate font-semibold hover:text-brand-700 dark:hover:text-indigo-300 hover:underline"
                                  title={off.email}
                                >
                                  {off.email}
                                </a>
                              ) : (
                                <span className="text-slate-400">Email not available</span>
                              )}
                            </div>
                            <div className="flex items-center gap-2.5 text-slate-700 dark:text-slate-200 min-w-0">
                              <Phone className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              {off.phone ? (
                                <a
                                  href={`tel:${off.phone}`}
                                  className="truncate font-semibold hover:text-emerald-700 dark:hover:text-emerald-300 hover:underline"
                                >
                                  {off.phone}
                                </a>
                              ) : (
                                <span className="text-slate-400">Phone number not available</span>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}

            {hrSectionMap[resolvedTab] && (
              <HRPanelPage
                token={token}
                currentProfile={profile}
                activeSection={hrSectionMap[resolvedTab]}
                lastWsEvent={lastWsEvent}
              />
            )}
          </div>

            {!isAndroidNative && !isElectronApp() && resolvedTab !== "chat" && resolvedTab !== "meet" && (
              <footer className="mt-6 mx-3 sm:mx-6 mb-4 glass-surface rounded-2xl px-4 sm:px-6 py-3.5 text-[11px] text-slate-500 dark:text-slate-400 flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span>© 2026 GramBasket Private Limited • CIN: U47912AP2025PTC120233 • Palnadu, AP</span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href={getAppDownloadUrl("android")}
                    download="GramBasket-Employee.apk"
                    className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                  >
                    <Smartphone className="w-3.5 h-3.5" /> Android App (.apk)
                  </a>
                  <span>•</span>
                  <a
                    href={getAppDownloadUrl("windows")}
                    download="GramBasket-Employee-Setup.exe"
                    className="font-bold text-brand-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
                  >
                    <Monitor className="w-3.5 h-3.5" /> Windows Installer (.exe)
                  </a>
                  <span>•</span>
                  <span>
                    HR:{" "}
                    <a href="mailto:hr@grambasket.in" className="font-bold text-brand-600 dark:text-indigo-400 hover:underline">
                      hr@grambasket.in
                    </a>
                  </span>
                </div>
              </footer>
            )}
          </div>
        </main>
        <div className="lg:hidden">
          <AndroidBottomNav
            activeTab={resolvedTab}
            onNavigate={(tab) => navigateToTab(tab)}
            onOpenMenu={() => setMobileMenuOpen(true)}
            unreadBadge={unreadBadge}
            pendingWorkCount={workspace?.stats?.assigned_works_pending || 0}
          />
        </div>
      </div>

      {/* Check-In / Re-Check-In / Check-Out Confirmation Modal with Meaningful SVGs */}
      <AttendanceConfirmModal
        open={Boolean(confirmModal)}
        mode={confirmModal || "check_in"}
        fullName={profile?.full_name || "Team Member"}
        shiftLabel={shiftWindow?.shift_label || profile?.shift_label || "Regular Shift"}
        checkInTime={todayAtt?.check_in_at ? formatClockTime(todayAtt.check_in_at) : ""}
        breakUsedMinutes={
          (todayAtt?.total_break_minutes || 0) +
          (todayAtt?.is_on_break ? Math.floor(liveBreakSecs / 60) : 0)
        }
        busy={punching}
        onCancel={() => !punching && setConfirmModal(null)}
        onConfirm={() =>
          handleAttendanceAction(confirmModal === "check_out" ? "check_out" : "check_in")
        }
      />

      {/* Take Break Options Modal (Lunch, Tea, Snack, Custom) */}
      <BreakPickerModal
        open={breakModalOpen}
        breakUsedMinutes={todayAtt?.total_break_minutes || 0}
        busy={punching}
        onCancel={() => !punching && setBreakModalOpen(false)}
        onConfirm={(payload) => handleAttendanceAction("break_start", payload)}
      />

      {/* Official Payslip Viewer Modal */}
      {payslipModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm overflow-y-auto p-4 flex items-start sm:items-center justify-center">
          <div className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden text-xs my-auto max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between sticky top-0 z-10">
              <div>
                <div className="font-extrabold text-sm">GramBasket Private Limited</div>
                <div className="text-[11px] text-indigo-200">
                  Official Payslip • {payslipModal.month} (Release: {payslipModal.release_date || "1st of Month"})
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPayslipModal(null)}
                className="p-1.5 rounded-lg hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <div>
                  <div className="text-slate-400">Employee</div>
                  <div className="font-bold text-slate-900">{profile?.full_name}</div>
                  <div className="font-mono text-[11px] text-slate-500">{profile?.employee_code}</div>
                </div>
                <div>
                  <div className="text-slate-400">Role / Dept</div>
                  <div className="font-bold text-slate-900">{profile?.position_label || profile?.designation}</div>
                  <div className="text-[11px] text-slate-500">{profile?.department}</div>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <div className="text-slate-400">Attendance Days</div>
                  <div className="font-bold text-slate-900">
                    {payslipModal.present_days ?? 0}/{payslipModal.working_days ?? 30} Present
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Half {payslipModal.half_days ?? 0} • WkOff {payslipModal.week_off_days ?? 0}
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 border-t border-b border-slate-200 py-3">
                <div className="space-y-1.5">
                  <div className="font-extrabold text-slate-900 uppercase text-[10px]">Earnings</div>
                  <div className="flex justify-between"><span>Basic Pay</span><strong>₹{payslipModal.basic_pay}</strong></div>
                  <div className="flex justify-between"><span>HRA</span><strong>₹{payslipModal.hra}</strong></div>
                  <div className="flex justify-between"><span>Conveyance</span><strong>₹{payslipModal.conveyance_allowance || "0.00"}</strong></div>
                  <div className="flex justify-between"><span>Medical</span><strong>₹{payslipModal.medical_allowance || "0.00"}</strong></div>
                  <div className="flex justify-between"><span>Special Allowances</span><strong>₹{payslipModal.allowances}</strong></div>
                  <div className="flex justify-between"><span>Bonus / Incentives</span><strong>₹{payslipModal.bonus}</strong></div>
                </div>
                <div className="space-y-1.5">
                  <div className="font-extrabold text-rose-700 uppercase text-[10px]">Deductions &amp; Statutory</div>
                  <div className="flex justify-between text-rose-600"><span>PF (Employee)</span><strong>-₹{payslipModal.pf_employee || "0.00"}</strong></div>
                  <div className="flex justify-between text-rose-600"><span>ESIC (Employee)</span><strong>-₹{payslipModal.esic_employee || "0.00"}</strong></div>
                  <div className="flex justify-between text-rose-600"><span>Professional Tax</span><strong>-₹{payslipModal.professional_tax || "0.00"}</strong></div>
                  <div className="flex justify-between text-rose-600"><span>TDS / Income Tax</span><strong>-₹{payslipModal.tds_deduction || "0.00"}</strong></div>
                  <div className="flex justify-between text-rose-600"><span>Other / LOP</span><strong>-₹{payslipModal.deductions}</strong></div>
                  <div className="flex justify-between text-slate-500 pt-1 border-t border-slate-100">
                    <span>Gross Earnings</span><strong>₹{payslipModal.gross_earnings || payslipModal.basic_pay}</strong>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-base font-extrabold text-emerald-700">
                <span>Net Salary Paid</span>
                <span>₹{payslipModal.net_payout}</span>
              </div>
              <div className="text-[11px] text-slate-500">
                UTR Ref: <span className="font-mono font-bold text-slate-700">{payslipModal.payment_reference}</span> • Remarks: {payslipModal.remarks}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => downloadOfficialPayslipPdf(profile, payslipModal)}
                  className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold inline-flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4" /> Download Official Payslip (PDF)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Executive Employee Full Detail Modal */}
      {execDetailEmpId && (
        <EmployeeDetailModal
          token={token}
          employeeId={execDetailEmpId}
          onClose={() => setExecDetailEmpId(null)}
          onEmployeeUpdated={() => loadWorkspace(token)}
          onOpenShiftChain={() => {
            setExecDetailEmpId(null);
            navigateToTab("hr_staff");
          }}
        />
      )}

      {/* Global Incoming / Active Audio & Video Call + Screen Share Overlay */}
      <CallErrorBoundary onReset={() => { setActiveCall(null); setIncomingCall(null); }}>
        <CallOverlay
          token={token}
          profile={profile}
          activeCall={activeCall}
          incomingCall={incomingCall}
          wsClient={wsClient}
          lastWsEvent={lastWsEvent}
          onClearIncoming={() => setIncomingCall(null)}
          onAcceptIncoming={(call) => {
            setIncomingCall(null);
            openCallExperience(call);
          }}
          onCallEnded={() => setActiveCall(null)}
        />
      </CallErrorBoundary>
    </div>
  );
}

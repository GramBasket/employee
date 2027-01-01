import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Award,
  BadgeCheck,
  Building2,
  CalendarDays,
  Check,
  ClipboardList,
  Clock,
  Coffee,
  CreditCard,
  Droplets,
  Edit3,
  ExternalLink,
  GraduationCap,
  IndianRupee,
  LifeBuoy,
  Loader2,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Shield,
  SlidersHorizontal,
  Trash2,
  User,
  UserCheck,
  X,
} from "lucide-react";
import {
  executivePromoteStaff,
  hrApproveOvertime,
  hrDecideAttendanceRequest,
  hrDecideLeave,
  hrFetchStaffDetail,
  hrMarkAttendance,
  hrResetEmployeeMfa,
  hrResendOnboarding,
  hrReviewOnboardingSubmission,
  hrUpdateStaff,
  managerRemoveWarning,
} from "../services/api";
import {
  showPlatformAlert,
  showPlatformConfirm,
  showPlatformPrompt,
} from "./PlatformDialog";

const EXECUTIVE_POSITIONS = new Set(["ceo", "founder", "cfo", "coo", "cto", "director", "admin"]);
const HR_POSITIONS = new Set(["hr_executive", "hr_manager", "hr_supervisor"]);

const POSITIONS = [
  { value: "fresher", label: "Fresher" },
  { value: "junior", label: "Junior Associate" },
  { value: "employee", label: "Employee / Associate" },
  { value: "sr_employee", label: "Senior Employee" },
  { value: "mentor", label: "Mentor" },
  { value: "tl", label: "Team Leader (TL)" },
  { value: "project_lead", label: "Project Lead" },
  { value: "deputy_manager", label: "Deputy Manager" },
  { value: "manager", label: "Manager" },
  { value: "department_head", label: "Department Head" },
  { value: "hr_executive", label: "HR Executive (Assigned Staff HR)" },
  { value: "hr_manager", label: "HR Manager (HR Team Lead)" },
  { value: "hr_supervisor", label: "HR Supervisor (Head HR)" },
  { value: "cfo", label: "Chief Financial Officer (CFO)" },
  { value: "coo", label: "Chief Operating Officer (COO)" },
  { value: "cto", label: "Chief Technology Officer (CTO)" },
  { value: "ceo", label: "Chief Executive Officer (CEO)" },
  { value: "founder", label: "Founder / Co-Founder" },
  { value: "director", label: "Managing Director" },
  { value: "admin", label: "Super Admin" },
];

function isoToTimeInput(iso) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${hh}:${mm}`;
  } catch {
    return "";
  }
}

export function formatTimeShort(iso, fallback = "—") {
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

export function getLiveStatusBadgeStyle(state) {
  switch (state) {
    case "on_break":
      return "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-500/35";
    case "checked_in":
      return "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-500/35";
    case "checked_out":
      return "bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-500/15 dark:text-sky-200 dark:border-sky-500/35";
    case "on_leave":
      return "bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-500/15 dark:text-purple-200 dark:border-purple-500/35";
    case "exempt":
      return "bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-200 dark:border-indigo-500/35";
    case "absent":
      return "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-200 dark:border-rose-500/35";
    case "week_off":
    case "holiday":
      return "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
  }
}

function calcWorkingHoursDetail(ciHHMM, coHHMM, brkMins) {
  if (!ciHHMM || !coHHMM) return "0.00";
  const [ih, im] = ciHHMM.split(":").map(Number);
  const [oh, om] = coHHMM.split(":").map(Number);
  if ([ih, im, oh, om].some((n) => Number.isNaN(n))) return "0.00";
  let inMins = ih * 60 + im;
  let outMins = oh * 60 + om;
  if (outMins <= inMins) outMins += 24 * 60;
  const netMins = Math.max(0, outMins - inMins - Number(brkMins || 0));
  return (netMins / 60).toFixed(2);
}

function applyAttendancePresetDetail(prev, nextStatus) {
  if (nextStatus === "present" || nextStatus === "wfh") {
    return {
      ...prev,
      status: nextStatus,
      check_in_time: "09:00",
      check_out_time: "18:00",
      total_break_minutes: "60",
      hours_worked: "8.00",
    };
  }
  if (nextStatus === "half_day") {
    return {
      ...prev,
      status: nextStatus,
      check_in_time: "09:00",
      check_out_time: "13:30",
      total_break_minutes: "30",
      hours_worked: "4.00",
    };
  }
  if (nextStatus === "on_leave") {
    return {
      ...prev,
      status: nextStatus,
      check_in_time: "",
      check_out_time: "",
      total_break_minutes: "0",
      hours_worked: "0.00",
      leave_type: prev.leave_type || "casual",
      leave_reason: prev.leave_reason || "",
    };
  }
  return {
    ...prev,
    status: nextStatus,
    check_in_time: "",
    check_out_time: "",
    total_break_minutes: "0",
    hours_worked: "0.00",
  };
}

export default function EmployeeDetailModal({
  token,
  employeeId,
  onClose,
  onEmployeeUpdated,
  onOpenPromote,
  onOpenShiftChain,
  isFullPage = true,
}) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [activeTab, setActiveTab] = useState("overview");
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [liveBreakSecs, setLiveBreakSecs] = useState(0);
  const [photoZoom, setPhotoZoom] = useState(false);

  // Quick edit profile state
  const [editingProfile, setEditingProfile] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [savingEdit, setSavingEdit] = useState(false);

  // Built-in Promote / Change Level state
  const [promotingOpen, setPromotingOpen] = useState(false);
  const [promoteForm, setPromoteForm] = useState({
    position: "employee",
    department: "",
    designation: "",
    monthly_salary: "",
    manager_id: "",
  });
  const [savingPromote, setSavingPromote] = useState(false);
  const [actionBanner, setActionBanner] = useState("");

  // Selected calendar day & Mark attendance inline state
  const [selectedCalDate, setSelectedCalDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [attEditOpen, setAttEditOpen] = useState(false);
  const [attForm, setAttForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    status: "present",
    check_in_time: "",
    check_out_time: "",
    total_break_minutes: "",
    hours_worked: "8.00",
    note: "Verified by Leadership / HR",
  });
  const [savingAtt, setSavingAtt] = useState(false);

  const loadDetail = async (targetMonth = month) => {
    if (!employeeId) return;
    setLoading(true);
    setErr("");
    try {
      const res = await hrFetchStaffDetail(token, employeeId, targetMonth);
      setDetail(res);
      const emp = res.employee || {};
      setEditForm({
        full_name: emp.full_name || "",
        phone: emp.phone || "",
        alternate_phone: emp.alternate_phone || "",
        work_email: emp.work_email || emp.email || "",
        department: emp.department || "",
        designation: emp.designation || "",
        employment_type: emp.employment_type || "full_time",
        work_mode: emp.work_mode === "remote" ? "wfh" : emp.work_mode || "onsite",
        shift: emp.shift === "day" || !emp.shift ? "regular" : emp.shift,
        monthly_salary: String(emp.monthly_salary || "0"),
        manager_id: emp.manager ? String(emp.manager) : "",
        address: emp.address || "",
        permanent_address: emp.permanent_address || "",
        emergency_contact: emp.emergency_contact || "",
        blood_group: emp.blood_group || "",
      });
      setPromoteForm({
        position: emp.position || "employee",
        department: emp.department || "",
        designation: emp.designation || "",
        monthly_salary: String(emp.monthly_salary || "0"),
        manager_id: emp.manager ? String(emp.manager) : "",
      });
      const calDays = res.attendance_calendar?.days || [];
      const todayIso = new Date().toISOString().slice(0, 10);
      if (calDays.length > 0) {
        setSelectedCalDate((prev) => {
          if (calDays.some((d) => d.date === prev)) return prev;
          const todayCell = calDays.find((d) => d.date === todayIso);
          return todayCell ? todayCell.date : calDays[0].date;
        });
      }
    } catch (e) {
      setErr(e.message || "Failed to load employee details.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setActiveTab("overview");
    loadDetail(month);
  }, [employeeId]);

  useEffect(() => {
    const ls = detail?.live_status;
    if (!ls?.is_on_break || !ls?.break_started_at) {
      setLiveBreakSecs(0);
      return undefined;
    }
    const tick = () => {
      const ms = new Date(ls.break_started_at).getTime();
      if (!Number.isNaN(ms)) {
        setLiveBreakSecs(Math.max(0, Math.floor((Date.now() - ms) / 1000)));
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [detail?.live_status?.is_on_break, detail?.live_status?.break_started_at]);

  if (!employeeId) return null;

  const emp = detail?.employee;
  const ls = detail?.live_status || {};
  const perms = detail?.permissions || {};
  const cal = detail?.attendance_calendar;
  const records = detail?.attendance_records || [];
  const attReqs = detail?.attendance_requests || [];
  const leaves = detail?.leaves || [];
  const balances = detail?.leave_balances || {};
  const assignments = detail?.work_assignments || [];
  const workLogs = detail?.work_logs || [];
  const tickets = detail?.tickets || [];
  const payouts = detail?.payouts || [];
  const managerOptions = detail?.managers || [];

  const openAttendanceEditorForDay = (dayOrRecord) => {
    const targetDate = dayOrRecord?.date || ls.date || new Date().toISOString().slice(0, 10);
    const curStatus = dayOrRecord?.status || ls.attendance_status || "present";
    const safeStatus =
      curStatus === "upcoming" || !curStatus ? "present" : curStatus;
    const isFull = safeStatus === "present" || safeStatus === "wfh";
    const existingCi = isoToTimeInput(dayOrRecord?.check_in_at);
    const existingCo = isoToTimeInput(dayOrRecord?.check_out_at);
    const hrs =
      dayOrRecord?.hours_worked && Number(dayOrRecord.hours_worked) > 0
        ? String(dayOrRecord.hours_worked)
        : safeStatus === "half_day"
        ? "4.00"
        : isFull
        ? "8.00"
        : "0.00";
    setAttForm({
      date: targetDate,
      status: safeStatus,
      check_in_time: existingCi || (isFull ? "09:00" : ""),
      check_out_time: existingCo || (isFull ? "18:00" : ""),
      total_break_minutes:
        dayOrRecord?.total_break_minutes !== undefined && dayOrRecord?.total_break_minutes !== null && (existingCi || existingCo)
          ? String(dayOrRecord.total_break_minutes)
          : isFull
          ? "60"
          : "0",
      hours_worked: hrs,
      leave_type: dayOrRecord?.leave_info?.leave_type || "casual",
      leave_reason: dayOrRecord?.leave_info?.reason || "",
      note: dayOrRecord?.hr_override_note || dayOrRecord?.note || "Updated from Employee Detail View",
    });
    setAttEditOpen(true);
    setActiveTab("attendance");
  };

  const handleSavePromotion = async (e) => {
    e.preventDefault();
    if (!emp) return;
    setSavingPromote(true);
    setActionBanner("");
    try {
      let res;
      if (perms.is_high_level_viewer || perms.is_superuser_viewer) {
        res = await executivePromoteStaff(token, emp.id, promoteForm);
      } else {
        res = await hrUpdateStaff(token, emp.id, promoteForm);
        res = { employee: res, detail: `${emp.full_name} position updated.` };
      }
      setPromotingOpen(false);
      setActionBanner(res.detail || `${emp.full_name} promoted/updated successfully.`);
      await loadDetail(month);
      if (onEmployeeUpdated) onEmployeeUpdated(res.employee || res);
    } catch (e2) {
      showPlatformAlert(e2.message || "Could not update position level.", { title: "Update Error", tone: "error" });
    } finally {
      setSavingPromote(false);
    }
  };

  const handleMonthSwitch = async (nextMonth) => {
    setMonth(nextMonth);
    await loadDetail(nextMonth);
  };

  const handleSaveProfileEdit = async (e) => {
    e.preventDefault();
    if (!emp) return;
    setSavingEdit(true);
    try {
      const updated = await hrUpdateStaff(token, emp.id, editForm);
      setEditingProfile(false);
      setActionBanner(`${emp.full_name} details updated successfully.`);
      await loadDetail(month);
      if (onEmployeeUpdated) onEmployeeUpdated(updated);
    } catch (e2) {
      showPlatformAlert(e2.message || "Could not update employee profile.", { title: "Save Error", tone: "error" });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSaveAttendance = async (e) => {
    e.preventDefault();
    if (!emp) return;
    if (attForm.status === "on_leave") {
      if (!attForm.leave_type) {
        showPlatformAlert("Please select which Leave Type to deduct.", { title: "Leave Type Required", tone: "warning" });
        return;
      }
      if (!attForm.leave_reason || attForm.leave_reason.trim().length < 3) {
        showPlatformAlert("Please enter the Leave Purpose / Reason.", { title: "Reason Required", tone: "warning" });
        return;
      }
    }
    setSavingAtt(true);
    try {
      const payload = {
        employee_id: emp.id,
        date: attForm.date,
        status: attForm.status,
        hours_worked: attForm.hours_worked,
        note: attForm.note,
      };
      if (attForm.status === "on_leave") {
        payload.leave_type = attForm.leave_type;
        payload.leave_reason = attForm.leave_reason.trim();
      } else {
        if (attForm.check_in_time) payload.check_in_time = attForm.check_in_time;
        if (attForm.check_out_time) payload.check_out_time = attForm.check_out_time;
        if (attForm.total_break_minutes !== "" && attForm.total_break_minutes !== null) {
          payload.total_break_minutes = Number(attForm.total_break_minutes);
        }
      }
      await hrMarkAttendance(token, payload);
      setAttEditOpen(false);
      setSelectedCalDate(attForm.date);
      setActionBanner(`Attendance for ${attForm.date} updated.`);
      await loadDetail(month);
      if (onEmployeeUpdated) onEmployeeUpdated();
    } catch (e2) {
      showPlatformAlert(e2.message || "Could not save attendance.", { title: "Attendance Error", tone: "error" });
    } finally {
      setSavingAtt(false);
    }
  };

  const handleLeaveAction = async (lv, decision) => {
    const note = await showPlatformPrompt(
      `Confirm ${decision.toUpperCase()} for ${emp?.full_name}'s ${lv.leave_type} leave (${lv.start_date} to ${lv.end_date}):`,
      decision === "approved" ? "Approved" : "Rejected",
      { title: `Leave ${decision.toUpperCase()}`, confirmLabel: `Confirm ${decision.toUpperCase()}` }
    );
    if (note === null) return;
    try {
      await hrDecideLeave(token, lv.id, decision, note);
      await loadDetail(month);
      if (onEmployeeUpdated) onEmployeeUpdated();
    } catch (e2) {
      showPlatformAlert(e2.message || "Could not update leave.", { title: "Leave Error", tone: "error" });
    }
  };

  const handleAttReqAction = async (reqItem, decision) => {
    const note = await showPlatformPrompt(
      `Note for ${decision.toUpperCase()} (${reqItem.date}):`,
      decision === "approved" ? "Approved" : "Rejected",
      { title: "Attendance Request Decision", confirmLabel: "Submit Decision" }
    );
    if (note === null) return;
    try {
      await hrDecideAttendanceRequest(token, reqItem.id, decision, note);
      await loadDetail(month);
      if (onEmployeeUpdated) onEmployeeUpdated();
    } catch (e2) {
      showPlatformAlert(e2.message || "Could not process request.", { title: "Request Error", tone: "error" });
    }
  };

  const handleOtAction = async (rec, approved) => {
    const otInput = approved
      ? await showPlatformPrompt(
          `Approve OT hours for ${rec.date} (Candidate: ${rec.overtime_candidate_hours}h):`,
          String(rec.overtime_candidate_hours || "1.00"),
          { title: "Approve Overtime Hours", confirmLabel: "Approve OT", required: true }
        )
      : "0";
    if (otInput === null) return;
    try {
      await hrApproveOvertime(token, rec.id, {
        approved,
        overtime_hours: otInput,
        note: approved ? "OT approved" : "OT rejected",
      });
      await loadDetail(month);
      if (onEmployeeUpdated) onEmployeeUpdated();
    } catch (e2) {
      showPlatformAlert(e2.message || "Could not update OT.", { title: "OT Error", tone: "error" });
    }
  };

  const handleToggleActive = async () => {
    if (!emp) return;
    const ok = await showPlatformConfirm(
      `${emp.is_active ? "Suspend" : "Activate"} ${emp.full_name} (${emp.employee_code})?`,
      {
        title: emp.is_active ? "Suspend Account" : "Activate Account",
        confirmLabel: emp.is_active ? "Suspend" : "Activate",
        tone: emp.is_active ? "error" : "info",
      }
    );
    if (!ok) return;
    try {
      const updated = await hrUpdateStaff(token, emp.id, { is_active: !emp.is_active });
      await loadDetail(month);
      if (onEmployeeUpdated) onEmployeeUpdated(updated);
    } catch (e2) {
      showPlatformAlert(e2.message, { title: "Status Update Failed", tone: "error" });
    }
  };

  const handleResetMfa = async () => {
    if (!emp) return;
    const ok = await showPlatformConfirm(
      `Reset Google Authenticator MFA for ${emp.full_name}?`,
      { title: "Reset MFA", confirmLabel: "Reset MFA" }
    );
    if (!ok) return;
    try {
      const res = await hrResetEmployeeMfa(token, emp.id);
      await showPlatformAlert(res.detail || "MFA reset.", { title: "MFA Reset", tone: "success" });
      await loadDetail(month);
      if (onEmployeeUpdated) onEmployeeUpdated(res.employee);
    } catch (e2) {
      showPlatformAlert(e2.message, { title: "MFA Reset Failed", tone: "error" });
    }
  };

  const handleResendMail = async () => {
    if (!emp) return;
    const ok = await showPlatformConfirm(
      `Generate a new temporary password and resend onboarding mail to ${emp.email}?`,
      { title: "Resend Onboarding Credentials", confirmLabel: "Generate & Send" }
    );
    if (!ok) return;
    try {
      const res = await hrResendOnboarding(token, emp.id);
      await showPlatformAlert(
        `Temporary Password: ${res.temp_password}\nEmail Status: ${res.onboarding_email_status}`,
        { title: "Credentials Dispatched", tone: "success" }
      );
      await loadDetail(month);
      if (onEmployeeUpdated) onEmployeeUpdated(res.employee);
    } catch (e2) {
      showPlatformAlert(e2.message, { title: "Dispatch Failed", tone: "error" });
    }
  };

  const handleOnboardingVerifyDecision = async (decision, rejectedFields = []) => {
    if (!emp) return;
    const note =
      decision === "approved"
        ? await showPlatformPrompt(
            `Approve onboarding profile and documents for ${emp.full_name}?`,
            "Verified and approved by HR.",
            { title: "Approve Onboarding Details", confirmLabel: "Approve" }
          )
        : await showPlatformPrompt(
            `Reason for rejecting ${emp.full_name}'s onboarding submission (employee will re-fill):`,
            "Please re-check and re-submit highlighted details.",
            { title: "Reject Onboarding Submission", confirmLabel: "Reject & Request Re-fill", multiline: true, required: true }
          );
    if (note === null) return;
    try {
      const res = await hrReviewOnboardingSubmission(token, emp.id, {
        status: decision,
        review_note: note,
        rejected_fields: rejectedFields,
      });
      setActionBanner(res.detail || `Onboarding ${decision}.`);
      await loadDetail(month);
      if (onEmployeeUpdated) onEmployeeUpdated(res.employee);
    } catch (e2) {
      showPlatformAlert(e2.message || "Could not submit onboarding review.", { title: "Verification Error", tone: "error" });
    }
  };

  const liveBreakDisplayMins =
    (ls.total_break_minutes || 0) + (ls.is_on_break ? Math.floor(liveBreakSecs / 60) : 0);

  return (
    <div
      className={
        isFullPage
          ? "w-full space-y-4 text-xs"
          : "fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm overflow-y-auto p-3 sm:p-6 flex items-start justify-center"
      }
      onClick={isFullPage ? undefined : onClose}
    >
      {isFullPage && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200 hover:border-brand-400 inline-flex items-center gap-1.5 shadow-sm"
          >
            ← Back
          </button>
          {emp && (
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono font-bold text-brand-700 dark:text-indigo-300">
                {emp.employee_code}
              </span>
              {emp.onboarding_review_status && (
                <span
                  className={`px-3 py-1 rounded-full text-[10px] font-extrabold uppercase border ${
                    emp.onboarding_review_status === "approved"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : emp.onboarding_review_status === "rejected"
                      ? "bg-rose-50 text-rose-700 border-rose-200"
                      : emp.onboarding_review_status === "pending_hr"
                      ? "bg-amber-50 text-amber-800 border-amber-200"
                      : "bg-slate-100 text-slate-600 border-slate-200"
                  }`}
                >
                  Onboarding: {emp.onboarding_review_status_label || emp.onboarding_review_status}
                </span>
              )}
            </div>
          )}
        </div>
      )}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${
          isFullPage
            ? "bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-card"
            : "max-w-5xl bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl my-auto animate-scaleIn"
        } overflow-hidden text-xs`}
      >
        {/* Top Modal Header */}
        <div className="bg-gradient-to-r from-slate-900 via-brand-900 to-indigo-900 text-white p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            {loading && !emp ? (
              <div className="flex items-center gap-3 py-4">
                <Loader2 className="w-6 h-6 animate-spin text-indigo-300" />
                <span className="text-sm font-bold">Loading full employee profile...</span>
              </div>
            ) : emp ? (
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => emp.avatar_url && setPhotoZoom(true)}
                  className="relative w-20 h-20 rounded-2xl overflow-hidden border-2 border-white/40 bg-white/10 flex items-center justify-center text-2xl font-extrabold shrink-0 shadow-lg group"
                  title={emp.avatar_url ? "Click to enlarge photo" : emp.full_name}
                >
                  {emp.avatar_url ? (
                    <img
                      src={emp.avatar_url}
                      alt={emp.full_name}
                      className="w-full h-full avatar-hq group-hover:scale-105 transition"
                    />
                  ) : (
                    (emp.full_name || "GB").slice(0, 2).toUpperCase()
                  )}
                </button>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg sm:text-xl font-extrabold truncate">
                      {emp.full_name}
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 font-mono font-bold text-[11px]">
                      {emp.employee_code}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold uppercase ${
                        emp.is_active
                          ? "bg-emerald-500/20 border-emerald-300/40 text-emerald-100"
                          : "bg-rose-500/25 border-rose-300/40 text-rose-100"
                      }`}
                    >
                      {emp.is_active ? "Active" : "Suspended"}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold uppercase ${getLiveStatusBadgeStyle(
                        ls.state
                      )}`}
                    >
                      {ls.state_label || "Status Unknown"}
                      {ls.is_on_break
                        ? ` (${liveBreakDisplayMins}m ${String(liveBreakSecs % 60).padStart(2, "0")}s)`
                        : ""}
                    </span>
                  </div>

                  <div className="text-indigo-100 font-semibold flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span>{emp.position_label}</span>
                    <span>•</span>
                    <span>{emp.designation}</span>
                    <span>•</span>
                    <span>{emp.department}</span>
                    <span>•</span>
                    <span>{emp.shift_label || emp.shift}</span>
                    <span>•</span>
                    <span>{emp.work_mode_label || emp.work_mode}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-indigo-200">
                    {(emp.email || emp.work_email) && (
                      <a
                        href={`mailto:${emp.email || emp.work_email}`}
                        className="inline-flex items-center gap-1 hover:text-white underline-offset-2 hover:underline"
                      >
                        <Mail className="w-3.5 h-3.5" /> {emp.email || emp.work_email}
                      </a>
                    )}
                    {emp.phone && (
                      <a
                        href={`tel:${emp.phone}`}
                        className="inline-flex items-center gap-1 hover:text-white underline-offset-2 hover:underline"
                      >
                        <Phone className="w-3.5 h-3.5" /> {emp.phone}
                      </a>
                    )}
                    {emp.alternate_phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3 h-3 opacity-75" /> Alt: {emp.alternate_phone}
                      </span>
                    )}
                    {emp.date_of_joining && (
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="w-3.5 h-3.5" /> Joined {emp.date_of_joining}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-rose-200 font-bold">{err || "Employee not found."}</div>
            )}

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => loadDetail(month)}
                title="Refresh Details"
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Action Bar for High-Level / HR */}
          {emp && (
            <div className="mt-4 pt-3 border-t border-white/15 flex flex-wrap items-center gap-2">
              {perms.can_manage_attendance && (
                <button
                  type="button"
                  onClick={() => openAttendanceEditorForDay({
                    date: ls.date || new Date().toISOString().slice(0, 10),
                    status: ls.attendance_status || "present",
                    check_in_at: ls.check_in_at,
                    check_out_at: ls.check_out_at,
                    total_break_minutes: ls.total_break_minutes,
                    hours_worked: ls.hours_worked,
                  })}
                  className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold inline-flex items-center gap-1.5"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Change Attendance
                </button>
              )}
              {perms.can_promote && (
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenPromote) {
                      onOpenPromote(emp);
                    } else {
                      setPromoteForm({
                        position: emp.position || "employee",
                        department: emp.department || "",
                        designation: emp.designation || "",
                        monthly_salary: String(emp.monthly_salary || "0"),
                        manager_id: emp.manager ? String(emp.manager) : "",
                      });
                      setPromotingOpen((v) => !v);
                      setEditingProfile(false);
                      setActiveTab("overview");
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-bold inline-flex items-center gap-1.5"
                >
                  <Award className="w-3.5 h-3.5" /> {promotingOpen ? "Close Promote" : "Promote / Change Level"}
                </button>
              )}
              {perms.can_edit && onOpenShiftChain && (
                <button
                  type="button"
                  onClick={() => onOpenShiftChain(emp)}
                  className="px-3 py-1.5 rounded-xl bg-sky-500/80 hover:bg-sky-500 text-white font-bold inline-flex items-center gap-1.5"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" /> Shift / Work Mode / Chain
                </button>
              )}
              {perms.can_edit && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProfile((v) => !v);
                      setPromotingOpen(false);
                      setActiveTab("overview");
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold inline-flex items-center gap-1.5"
                  >
                    <User className="w-3.5 h-3.5" /> {editingProfile ? "Cancel Edit" : "Edit Details"}
                  </button>
                  <button
                    type="button"
                    onClick={handleResendMail}
                    className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold inline-flex items-center gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5" /> Reset Password / Mail
                  </button>
                  <button
                    type="button"
                    onClick={handleResetMfa}
                    className="px-3 py-1.5 rounded-xl bg-amber-500/80 hover:bg-amber-500 text-white font-bold inline-flex items-center gap-1.5"
                  >
                    <Shield className="w-3.5 h-3.5" /> Reset MFA
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleActive}
                    className={`px-3 py-1.5 rounded-xl font-bold inline-flex items-center gap-1.5 ${
                      emp.is_active
                        ? "bg-rose-500/80 hover:bg-rose-500 text-white"
                        : "bg-emerald-500 hover:bg-emerald-400 text-white"
                    }`}
                  >
                    {emp.is_active ? "Suspend Account" : "Activate Account"}
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Navigation Tabs */}
        {emp && (
          <>
            <div className="px-5 py-2.5 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex flex-wrap gap-1.5">
              {[
                { id: "overview", label: "Live Status & Breaks", icon: Clock },
                { id: "attendance", label: `Attendance & Calendar (${records.length})`, icon: CalendarDays },
                { id: "leaves", label: `Leaves (${leaves.length})`, icon: UserCheck },
                { id: "profile", label: "Profile, Salary & Docs", icon: CreditCard },
                { id: "work", label: `Work & Tickets (${assignments.length + workLogs.length + tickets.length})`, icon: ClipboardList },
              ].map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`px-3.5 py-2 rounded-xl font-bold inline-flex items-center gap-1.5 transition ${
                      active
                        ? "bg-brand-600 text-white shadow-sm"
                        : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-brand-400"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" /> {t.label}
                  </button>
                );
              })}
            </div>

            <div className={isFullPage ? "p-5 sm:p-6 space-y-5" : "p-5 sm:p-6 max-h-[68vh] overflow-y-auto space-y-5"}>
              {perms.can_verify_onboarding && emp.onboarding_review_status === "pending_hr" && (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-extrabold text-amber-900 text-sm">
                      HR Verification Pending — Employee Onboarding Submission
                    </div>
                    <p className="text-[11px] text-amber-800 mt-0.5">
                      Review personal details, addresses, education certificate, and bank/KYC info before approving or requesting re-submission.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOnboardingVerifyDecision("approved")}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" /> Approve Onboarding
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleOnboardingVerifyDecision("rejected", [
                          "personal_photo",
                          "education_cert",
                          "address",
                          "banking_kyc",
                        ])
                      }
                      className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold inline-flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" /> Reject (Re-fill)
                    </button>
                  </div>
                </div>
              )}
              {err && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold">
                  {err}
                </div>
              )}
              {actionBanner && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold flex items-center justify-between gap-2">
                  <span>{actionBanner}</span>
                  <button
                    type="button"
                    onClick={() => setActionBanner("")}
                    className="text-emerald-700 hover:underline text-[11px]"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* BUILT-IN PROMOTE / CHANGE POSITION LEVEL PANEL */}
              {promotingOpen && perms.can_promote && (
                <form
                  onSubmit={handleSavePromotion}
                  className="p-4 rounded-2xl bg-indigo-50/90 dark:bg-slate-800 border border-indigo-300 dark:border-indigo-500/40 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Award className="w-4 h-4 text-indigo-600" /> Promote / Change Position Level
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Current: <strong>{emp.position_label}</strong> ({emp.designation}) • {emp.department}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPromotingOpen(false)}
                      className="p-1 rounded-lg hover:bg-white/70 dark:hover:bg-slate-700"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        New Position / Level *
                      </label>
                      <select
                        value={promoteForm.position}
                        onChange={(e) => setPromoteForm({ ...promoteForm, position: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-semibold"
                      >
                        {POSITIONS.filter((p) => {
                          if (perms.can_promote_executive || perms.is_superuser_viewer) return true;
                          if (EXECUTIVE_POSITIONS.has(p.value) || p.value === "hr_supervisor") return false;
                          if (HR_POSITIONS.has(p.value)) return Boolean(perms.can_promote_hr);
                          return true;
                        }).map((p) => (
                          <option key={p.value} value={p.value}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Department *
                      </label>
                      <input
                        type="text"
                        required
                        value={promoteForm.department}
                        onChange={(e) => setPromoteForm({ ...promoteForm, department: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Designation Title *
                      </label>
                      <input
                        type="text"
                        required
                        value={promoteForm.designation}
                        onChange={(e) => setPromoteForm({ ...promoteForm, designation: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Monthly Salary (₹) *
                      </label>
                      <input
                        type="number"
                        min={0}
                        required
                        value={promoteForm.monthly_salary}
                        onChange={(e) => setPromoteForm({ ...promoteForm, monthly_salary: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Reporting Manager
                      </label>
                      <select
                        value={promoteForm.manager_id}
                        onChange={(e) => setPromoteForm({ ...promoteForm, manager_id: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                      >
                        <option value="">None / Executive Direct</option>
                        {managerOptions
                          .filter((m) => m.id !== emp.id)
                          .map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.full_name} ({m.position_label} • {m.department})
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setPromotingOpen(false)}
                      className="px-4 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 font-bold bg-white dark:bg-slate-900"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingPromote}
                      className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                    >
                      {savingPromote ? "Updating..." : "Apply Promotion / Level"}
                    </button>
                  </div>
                </form>
              )}

              {/* TAB 1: OVERVIEW & LIVE STATUS */}
              {activeTab === "overview" && (
                <div className="space-y-5">
                  {editingProfile && (
                    <form
                      onSubmit={handleSaveProfileEdit}
                      className="p-4 rounded-2xl bg-indigo-50/70 dark:bg-slate-800 border border-indigo-200 dark:border-slate-700 space-y-3"
                    >
                      <div className="font-extrabold text-sm text-slate-900 dark:text-white">
                        Update Employee Profile &amp; Contact Details
                      </div>
                      <div className="grid sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Full Name</label>
                          <input
                            type="text"
                            required
                            value={editForm.full_name || ""}
                            onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
                            className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Primary Phone</label>
                          <input
                            type="text"
                            value={editForm.phone || ""}
                            onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                            className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Alternate Phone</label>
                          <input
                            type="text"
                            value={editForm.alternate_phone || ""}
                            onChange={(e) => setEditForm({ ...editForm, alternate_phone: e.target.value })}
                            className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Work Email</label>
                          <input
                            type="email"
                            value={editForm.work_email || ""}
                            onChange={(e) => setEditForm({ ...editForm, work_email: e.target.value })}
                            className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Department</label>
                          <input
                            type="text"
                            value={editForm.department || ""}
                            onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                            className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Designation</label>
                          <input
                            type="text"
                            value={editForm.designation || ""}
                            onChange={(e) => setEditForm({ ...editForm, designation: e.target.value })}
                            className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Monthly Salary (₹)</label>
                          <input
                            type="number"
                            min={0}
                            value={editForm.monthly_salary || ""}
                            onChange={(e) => setEditForm({ ...editForm, monthly_salary: e.target.value })}
                            className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Employment Type</label>
                          <select
                            value={editForm.employment_type || "full_time"}
                            onChange={(e) => setEditForm({ ...editForm, employment_type: e.target.value })}
                            className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                          >
                            <option value="full_time">Full-Time</option>
                            <option value="intern">Internship</option>
                            <option value="contract">Contract</option>
                          </select>
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Work Mode</label>
                          <select
                            value={editForm.work_mode || "onsite"}
                            onChange={(e) => setEditForm({ ...editForm, work_mode: e.target.value })}
                            className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                          >
                            <option value="onsite">On-Site</option>
                            <option value="hybrid">Hybrid</option>
                            <option value="wfh">Work From Home</option>
                          </select>
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Shift</label>
                          <select
                            value={editForm.shift || "regular"}
                            onChange={(e) => setEditForm({ ...editForm, shift: e.target.value })}
                            className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                          >
                            <option value="regular">Regular (9 AM – 6 PM)</option>
                            <option value="evening">Evening (5 PM – 1 AM)</option>
                            <option value="night">Night (1 AM – 9 AM)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Emergency Contact</label>
                          <input
                            type="text"
                            value={editForm.emergency_contact || ""}
                            onChange={(e) => setEditForm({ ...editForm, emergency_contact: e.target.value })}
                            className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Blood Group</label>
                          <input
                            type="text"
                            value={editForm.blood_group || ""}
                            onChange={(e) => setEditForm({ ...editForm, blood_group: e.target.value })}
                            className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                          />
                        </div>
                        <div className="sm:col-span-3 grid sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block font-bold text-slate-700 mb-1">Present Address</label>
                            <input
                              type="text"
                              value={editForm.address || ""}
                              onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                              className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                            />
                          </div>
                          <div>
                            <label className="block font-bold text-slate-700 mb-1">Permanent Address</label>
                            <input
                              type="text"
                              value={editForm.permanent_address || ""}
                              onChange={(e) => setEditForm({ ...editForm, permanent_address: e.target.value })}
                              className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                            />
                          </div>
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingProfile(false)}
                          className="px-4 py-1.5 rounded-xl border border-slate-300 font-bold"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingEdit}
                          className="px-4 py-1.5 rounded-xl bg-brand-600 text-white font-bold"
                        >
                          {savingEdit ? "Saving..." : "Save Changes"}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Today's Live Check-In / Check-Out / Break / Leave Cards */}
                  <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-500">Live Status</div>
                      <div className="mt-1">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full border font-extrabold text-[11px] ${getLiveStatusBadgeStyle(
                            ls.state
                          )}`}
                        >
                          {ls.state_label || "—"}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-500 mt-1">
                        Mode: {ls.work_mode_used || emp.work_mode_label}
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-500">Check-In</div>
                      <div className="text-base font-extrabold text-slate-900 mt-1">
                        {formatTimeShort(ls.check_in_at)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {ls.is_late_checkin
                          ? ls.late_regularized_by_hr
                            ? "Late (Regularized)"
                            : "Late Check-In"
                          : "On-Time / Shift"}
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-500">Check-Out</div>
                      <div className="text-base font-extrabold text-slate-900 mt-1">
                        {ls.check_out_at
                          ? formatTimeShort(ls.check_out_at)
                          : ls.check_in_at
                          ? "Active"
                          : "—"}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Hours: <strong>{ls.hours_worked || "0.00"}h</strong>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-500">Breaks Today</div>
                      <div className="text-base font-extrabold text-amber-700 mt-1 flex items-center gap-1">
                        <Coffee className="w-4 h-4" />
                        {ls.is_on_break
                          ? `${liveBreakDisplayMins}m (Live)`
                          : `${ls.total_break_minutes || 0}m`}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {(ls.break_logs || []).length} break session(s)
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-500">Leaves &amp; Tickets</div>
                      <div className="text-base font-extrabold text-purple-700 mt-1">
                        {ls.pending_leaves_count || 0} Pending Leave
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {ls.open_tickets_count || 0} open ticket(s)
                      </div>
                    </div>
                  </div>

                  {/* Today's Leave Notice (if applicable) */}
                  {ls.today_leave && (
                    <div className="p-4 rounded-2xl bg-purple-50 border border-purple-200 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="font-extrabold text-purple-900">
                          Today&apos;s Leave ({ls.today_leave.status.toUpperCase()}):{" "}
                          {ls.today_leave.leave_type_label}
                        </div>
                        <div className="text-[11px] text-purple-700">
                          {ls.today_leave.start_date} → {ls.today_leave.end_date} ({ls.today_leave.days_count}d) •{" "}
                          {ls.today_leave.reason}
                        </div>
                      </div>
                      {ls.today_leave.status === "pending" && perms.can_manage_leaves && (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleLeaveAction(ls.today_leave, "approved")}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold"
                          >
                            Approve Leave
                          </button>
                          <button
                            type="button"
                            onClick={() => handleLeaveAction(ls.today_leave, "rejected")}
                            className="px-3 py-1.5 rounded-xl bg-rose-600 text-white font-bold"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Detailed Break Logs & Worked Sessions */}
                  <div className="grid lg:grid-cols-2 gap-4">
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                      <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                        <Coffee className="w-4 h-4 text-amber-600" /> Today&apos;s Break Logs
                      </div>
                      {ls.is_on_break && (
                        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-semibold flex items-center justify-between">
                          <span>Active: {ls.active_break_label || "Break"}</span>
                          <span className="font-mono font-extrabold">
                            Started {formatTimeShort(ls.break_started_at)}
                          </span>
                        </div>
                      )}
                      {(ls.break_logs || []).length === 0 && !ls.is_on_break ? (
                        <p className="text-slate-400">No breaks taken today.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {(ls.break_logs || []).map((b, idx) => (
                            <div
                              key={idx}
                              className="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between"
                            >
                              <div>
                                <div className="font-bold text-slate-800">{b.label || b.type || "Break"}</div>
                                <div className="text-[11px] text-slate-500">
                                  {formatTimeShort(b.start)} → {formatTimeShort(b.end)}
                                </div>
                              </div>
                              <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 font-bold">
                                {b.minutes}m
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                      <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-brand-600" /> Today&apos;s Punch Sessions &amp; Notes
                      </div>
                      {(ls.worked_sessions || []).length === 0 ? (
                        <p className="text-slate-400">No punch sessions recorded today yet.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {(ls.worked_sessions || []).map((s, idx) => (
                            <div
                              key={idx}
                              className="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between"
                            >
                              <span className="font-bold text-slate-700">Session #{idx + 1}</span>
                              <span className="font-mono text-slate-900">
                                {formatTimeShort(s.check_in_at)} →{" "}
                                {s.check_out_at ? formatTimeShort(s.check_out_at) : "Active"}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                      {ls.work_summary && (
                        <div className="p-2.5 rounded-xl bg-white border border-slate-200 text-slate-600">
                          <strong>Summary:</strong> {ls.work_summary}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: ATTENDANCE, CALENDAR, LEAVES & BREAKS */}
              {activeTab === "attendance" && (() => {
                const selectedCell =
                  (cal?.days || []).find((d) => d.date === selectedCalDate) ||
                  (cal?.days || [])[0] ||
                  null;

                return (
                <div className="space-y-5">
                  {attEditOpen && perms.can_manage_attendance && (
                    <form
                      onSubmit={handleSaveAttendance}
                      className="p-4 rounded-2xl bg-indigo-50/80 dark:bg-slate-800 border border-indigo-200 dark:border-slate-700 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-extrabold text-slate-900 dark:text-white">
                          Change / Mark Attendance
                        </div>
                        <button
                          type="button"
                          onClick={() => setAttEditOpen(false)}
                          className="p-1 rounded-lg hover:bg-white/70 dark:hover:bg-slate-700"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
                        <div>
                          <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Date</label>
                          <input
                            type="date"
                            required
                            value={attForm.date}
                            onChange={(e) => setAttForm({ ...attForm, date: e.target.value })}
                            className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Status</label>
                          <select
                            value={attForm.status}
                            onChange={(e) =>
                              setAttForm((prev) => applyAttendancePresetDetail(prev, e.target.value))
                            }
                            className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                          >
                            <option value="present">Full Day (Present)</option>
                            <option value="half_day">Half Day</option>
                            <option value="absent">Absent</option>
                            <option value="wfh">Work From Home</option>
                            <option value="on_leave">On Leave (Deduct Leave)</option>
                            <option value="week_off">Week Off</option>
                            <option value="holiday">Holiday</option>
                          </select>
                        </div>
                        {attForm.status === "on_leave" ? (
                          <>
                            <div className="sm:col-span-2">
                              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Leave Type *</label>
                              <select
                                required
                                value={attForm.leave_type || "casual"}
                                onChange={(e) => setAttForm({ ...attForm, leave_type: e.target.value })}
                                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-semibold"
                              >
                                <option value="casual">
                                  Casual Leave ({balances?.casual?.remaining ?? 12}/{balances?.casual?.annual_limit ?? 12} left)
                                </option>
                                <option value="sick">
                                  Sick Leave ({balances?.sick?.remaining ?? 12}/{balances?.sick?.annual_limit ?? 12} left)
                                </option>
                                <option value="emergency">
                                  Emergency Leave ({balances?.emergency?.remaining ?? 10}/{balances?.emergency?.annual_limit ?? 10} left)
                                </option>
                                <option value="earned">Earned Leave</option>
                                <option value="unpaid">Loss of Pay (Unpaid)</option>
                              </select>
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Leave Purpose / Reason *</label>
                              <input
                                type="text"
                                required
                                value={attForm.leave_reason || ""}
                                onChange={(e) => setAttForm({ ...attForm, leave_reason: e.target.value })}
                                placeholder="e.g. Medical rest, family function..."
                                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                              />
                            </div>
                          </>
                        ) : (
                        <>
                        <div>
                          <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Check-In</label>
                          <input
                            type="time"
                            value={attForm.check_in_time || ""}
                            onChange={(e) => {
                              const ci = e.target.value;
                              setAttForm((prev) => ({
                                ...prev,
                                check_in_time: ci,
                                hours_worked: calcWorkingHoursDetail(ci, prev.check_out_time, prev.total_break_minutes),
                              }));
                            }}
                            className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Check-Out</label>
                          <input
                            type="time"
                            value={attForm.check_out_time || ""}
                            onChange={(e) => {
                              const co = e.target.value;
                              setAttForm((prev) => ({
                                ...prev,
                                check_out_time: co,
                                hours_worked: calcWorkingHoursDetail(prev.check_in_time, co, prev.total_break_minutes),
                              }));
                            }}
                            className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Break (mins)</label>
                          <input
                            type="number"
                            min={0}
                            max={720}
                            value={attForm.total_break_minutes ?? ""}
                            onChange={(e) => {
                              const brk = e.target.value;
                              setAttForm((prev) => ({
                                ...prev,
                                total_break_minutes: brk,
                                hours_worked: calcWorkingHoursDetail(prev.check_in_time, prev.check_out_time, brk),
                              }));
                            }}
                            placeholder="e.g. 60"
                            className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Working Hours</label>
                          <input
                            type="number"
                            step="0.25"
                            min={0}
                            value={attForm.hours_worked}
                            onChange={(e) => setAttForm({ ...attForm, hours_worked: e.target.value })}
                            className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                          />
                        </div>
                        </>
                        )}
                      </div>
                      {attForm.status === "on_leave" && (
                        <div className="px-3 py-2 rounded-xl bg-purple-50 border border-purple-200 text-purple-900 font-semibold text-[11px]">
                          Marking On Leave automatically approves &amp; deducts 1 day from the selected Leave Balance and notifies {emp?.full_name}.
                        </div>
                      )}
                      {(attForm.status === "present" || attForm.status === "wfh" || Number(attForm.hours_worked || 0) > 0) && (
                        <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold text-[11px] flex flex-wrap items-center justify-between gap-2">
                          <span>Working Hours: <strong>{Number(attForm.hours_worked || 0).toFixed(2)}h</strong></span>
                          <span>Break Time: <strong>{(Number(attForm.total_break_minutes || 0) / 60).toFixed(2)}h</strong> ({attForm.total_break_minutes || 0}m)</span>
                          <span>Total Shift: <strong>{(Number(attForm.hours_worked || 0) + Number(attForm.total_break_minutes || 0) / 60).toFixed(2)}h</strong></span>
                        </div>
                      )}
                      <div className="flex flex-wrap items-end gap-3">
                        <div className="flex-1 min-w-[200px]">
                          <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">HR / Override Note</label>
                          <input
                            type="text"
                            value={attForm.note}
                            onChange={(e) => setAttForm({ ...attForm, note: e.target.value })}
                            className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                          />
                        </div>
                        <div className="flex gap-1.5">
                          <button
                            type="submit"
                            disabled={savingAtt}
                            className="px-4 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold"
                          >
                            {savingAtt ? "Saving..." : "Save Attendance"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setAttEditOpen(false)}
                            className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 font-bold bg-white dark:bg-slate-900"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    </form>
                  )}

                  {cal && (
                    <div className="grid lg:grid-cols-12 gap-4 items-start">
                      <div className="lg:col-span-7 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-extrabold text-slate-900 dark:text-white">
                              Attendance Calendar ({cal.month})
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Click any date to inspect Check-In, Check-Out, Break, Leave &amp; change attendance.
                            </div>
                          </div>
                          <input
                            type="month"
                            value={month}
                            onChange={(e) => handleMonthSwitch(e.target.value)}
                            className="px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-bold"
                          />
                        </div>
                        <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-extrabold text-slate-400 uppercase">
                          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                            <div key={d}>{d}</div>
                          ))}
                        </div>
                        <div className="grid grid-cols-7 gap-1">
                          {Array.from({ length: cal.first_weekday || 0 }).map((_, idx) => (
                            <div key={`p-${idx}`} className="h-12 rounded-lg bg-white/40 dark:bg-slate-900/40" />
                          ))}
                          {(cal.days || []).map((cell) => {
                            const clsMap = {
                              present: "bg-emerald-50 border-emerald-200 text-emerald-800",
                              wfh: "bg-teal-50 border-teal-200 text-teal-800",
                              half_day: "bg-amber-50 border-amber-200 text-amber-800",
                              absent: "bg-rose-50 border-rose-200 text-rose-800",
                              week_off: "bg-slate-100 border-slate-200 text-slate-500",
                              holiday: "bg-indigo-50 border-indigo-200 text-indigo-800",
                              on_leave: "bg-purple-50 border-purple-200 text-purple-800",
                              upcoming: "bg-white border-slate-200 text-slate-400",
                            };
                            const isSelected = selectedCell?.date === cell.date;
                            return (
                              <button
                                key={cell.date}
                                type="button"
                                onClick={() => setSelectedCalDate(cell.date)}
                                title={`${cell.date}: ${cell.label}`}
                                className={`h-12 px-1 py-1 rounded-lg border flex flex-col justify-between text-left transition ${
                                  clsMap[cell.status] || clsMap.upcoming
                                } ${
                                  isSelected
                                    ? "ring-2 ring-brand-600 ring-offset-1 shadow-sm"
                                    : "hover:brightness-95"
                                }`}
                              >
                                <div className="flex justify-between w-full text-[10px] font-extrabold leading-none">
                                  <span>{cell.day}</span>
                                  {cell.hours_worked > 0 && <span>{cell.hours_worked}h</span>}
                                </div>
                                <div className="flex items-center justify-between w-full text-[9px] font-bold leading-none">
                                  <span className="truncate">
                                    {cell.status === "present"
                                      ? "Full"
                                      : cell.status === "half_day"
                                      ? "Half"
                                      : cell.status === "absent"
                                      ? "Abs"
                                      : cell.status === "on_leave"
                                      ? "Lve"
                                      : cell.status === "week_off"
                                      ? "Off"
                                      : cell.status === "holiday"
                                      ? "Hol"
                                      : cell.status === "wfh"
                                      ? "WFH"
                                      : "—"}
                                  </span>
                                  {cell.total_break_minutes > 0 && (
                                    <span className="text-[8px] opacity-80">{cell.total_break_minutes}m</span>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="lg:col-span-5 space-y-3">
                        {/* Selected Calendar Day Inspector */}
                        {selectedCell && (
                          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-3 shadow-sm">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-[10px] font-bold uppercase text-slate-400">
                                  Selected Day Details
                                </div>
                                <div className="font-extrabold text-sm text-slate-900 dark:text-white">
                                  {selectedCell.date} • {selectedCell.label}
                                </div>
                              </div>
                              {perms.can_manage_attendance && (
                                <button
                                  type="button"
                                  onClick={() => openAttendanceEditorForDay(selectedCell)}
                                  className="px-2.5 py-1 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-[11px] inline-flex items-center gap-1 shrink-0"
                                >
                                  <Edit3 className="w-3 h-3" /> Change
                                </button>
                              )}
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
                                <div className="text-[10px] font-bold uppercase text-slate-400">Check-In</div>
                                <div className="font-extrabold text-slate-900 dark:text-white">
                                  {formatTimeShort(selectedCell.check_in_at)}
                                </div>
                              </div>
                              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
                                <div className="text-[10px] font-bold uppercase text-slate-400">Check-Out</div>
                                <div className="font-extrabold text-slate-900 dark:text-white">
                                  {selectedCell.check_out_at
                                    ? formatTimeShort(selectedCell.check_out_at)
                                    : selectedCell.check_in_at
                                    ? "Active"
                                    : "—"}
                                </div>
                              </div>
                              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
                                <div className="text-[10px] font-bold uppercase text-slate-400">Break Time</div>
                                <div className="font-extrabold text-amber-700 dark:text-amber-300">
                                  {selectedCell.total_break_minutes || 0} mins
                                </div>
                              </div>
                              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
                                <div className="text-[10px] font-bold uppercase text-slate-400">Hours / OT</div>
                                <div className="font-extrabold text-slate-900 dark:text-white">
                                  {selectedCell.hours_worked || 0}h
                                  {selectedCell.overtime_approved_hours > 0
                                    ? ` (+${selectedCell.overtime_approved_hours}h OT)`
                                    : ""}
                                </div>
                              </div>
                            </div>

                            {selectedCell.leave_info && (
                              <div className="p-2.5 rounded-xl bg-purple-50 border border-purple-200 text-purple-900 text-[11px]">
                                <div className="font-extrabold">
                                  Leave: {selectedCell.leave_info.leave_type_label} ({selectedCell.leave_info.status.toUpperCase()})
                                </div>
                                <div>{selectedCell.leave_info.reason}</div>
                              </div>
                            )}

                            {(selectedCell.break_logs || []).length > 0 && (
                              <div className="space-y-1">
                                <div className="text-[10px] font-bold uppercase text-slate-400">
                                  Day Break Logs
                                </div>
                                {selectedCell.break_logs.map((b, i) => (
                                  <div
                                    key={i}
                                    className="px-2.5 py-1.5 rounded-lg bg-amber-50/70 border border-amber-200/70 flex items-center justify-between text-[11px]"
                                  >
                                    <span className="font-semibold text-amber-900">
                                      {b.label || b.type || "Break"} ({formatTimeShort(b.start)} → {formatTimeShort(b.end)})
                                    </span>
                                    <span className="font-extrabold text-amber-800">{b.minutes}m</span>
                                  </div>
                                ))}
                              </div>
                            )}

                            {selectedCell.note && (
                              <div className="text-[11px] text-slate-500 bg-slate-50 p-2 rounded-lg border border-slate-200/70">
                                <strong>Note:</strong> {selectedCell.note}
                              </div>
                            )}
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2.5">
                          {[
                            { label: "Full Days", val: cal.summary?.full_day_present ?? 0 },
                            { label: "Half Days", val: cal.summary?.half_day ?? 0 },
                            { label: "Absent", val: cal.summary?.absent ?? 0 },
                            { label: "On Leave", val: cal.summary?.on_leave ?? 0 },
                            { label: "Approved OT", val: `${cal.summary?.overtime_approved_hours ?? 0}h` },
                            { label: "Pending OT", val: `${cal.summary?.overtime_candidate_hours ?? 0}h` },
                            { label: "Total Hours", val: `${cal.summary?.total_hours ?? 0}h` },
                            { label: "Week Offs", val: cal.summary?.week_off ?? 0 },
                          ].map((s) => (
                            <div key={s.label} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                              <div className="text-[10px] font-bold uppercase text-slate-500">{s.label}</div>
                              <div className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">{s.val}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Leaves Summary & Requests right inside Attendance Tab */}
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <UserCheck className="w-4 h-4 text-purple-600" /> Leaves &amp; Balances ({leaves.length})
                      </div>
                      <div className="flex flex-wrap gap-2 text-[11px]">
                        {[
                          { key: "casual", label: "Casual" },
                          { key: "sick", label: "Sick" },
                          { key: "emergency", label: "Emergency" },
                        ].map((b) => {
                          const row = balances[b.key] || { remaining: 0, annual_limit: 12 };
                          return (
                            <span
                              key={b.key}
                              className="px-2.5 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold"
                            >
                              {b.label}: {row.remaining}/{row.annual_limit} left
                            </span>
                          );
                        })}
                      </div>
                    </div>
                    {leaves.length === 0 ? (
                      <div className="text-slate-400">No leave requests recorded.</div>
                    ) : (
                      <div className="grid sm:grid-cols-2 gap-2.5">
                        {leaves.slice(0, 6).map((lv) => (
                          <div
                            key={lv.id}
                            className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-2"
                          >
                            <div className="space-y-0.5">
                              <div className="font-bold text-slate-900 dark:text-white capitalize flex items-center gap-1.5">
                                <span>{lv.leave_type} ({lv.days_count}d)</span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase ${
                                    lv.status === "approved"
                                      ? "bg-emerald-100 text-emerald-800"
                                      : lv.status === "rejected"
                                      ? "bg-rose-100 text-rose-800"
                                      : "bg-amber-100 text-amber-800"
                                  }`}
                                >
                                  {lv.status}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {lv.start_date} → {lv.end_date}
                              </div>
                              <div className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                                {lv.reason}
                              </div>
                            </div>
                            {lv.status === "pending" && perms.can_manage_leaves && (
                              <div className="flex flex-col gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleLeaveAction(lv, "approved")}
                                  className="px-2 py-1 rounded bg-emerald-600 text-white font-bold text-[10px]"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleLeaveAction(lv, "rejected")}
                                  className="px-2 py-1 rounded bg-rose-600 text-white font-bold text-[10px]"
                                >
                                  Reject
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Warnings Breakdown & Manager Removal */}
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-rose-600" /> Warnings Sent ({(detail?.warnings || []).length})
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(detail?.warning_type_summary || []).map((s) => (
                          <span
                            key={s.warning_type}
                            className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold"
                          >
                            {s.label}: <strong className="text-rose-600">{s.count}</strong>
                          </span>
                        ))}
                      </div>
                    </div>
                    {(detail?.warnings || []).length === 0 ? (
                      <div className="text-slate-400">No discipline warnings on record for this employee.</div>
                    ) : (
                      <div className="space-y-2 max-h-52 overflow-y-auto">
                        {(detail?.warnings || []).map((w) => (
                          <div
                            key={w.id}
                            className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/50 flex items-center justify-between gap-2"
                          >
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-extrabold uppercase">
                                  {w.warning_type_label || w.warning_type}
                                </span>
                                <span className="font-mono text-[10px] text-slate-500">{w.date}</span>
                                <span className="text-[10px] text-slate-400">by {w.issued_by}</span>
                              </div>
                              <div className="text-[11px] text-slate-700 dark:text-slate-200">{w.message}</div>
                            </div>
                            {perms.can_remove_warning && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const ok = await showPlatformConfirm(
                                    `Remove '${w.warning_type_label}' warning from ${w.date}?`,
                                    { title: "Remove Warning", confirmLabel: "Remove" }
                                  );
                                  if (!ok) return;
                                  try {
                                    await managerRemoveWarning(token, w.id, "Cleared by Manager");
                                    await loadDetail(month);
                                    onEmployeeUpdated?.();
                                  } catch (err) {
                                    showPlatformAlert(err.message || "Could not remove warning.", { title: "Warning Error", tone: "error" });
                                  }
                                }}
                                className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 text-[10px] font-bold inline-flex items-center gap-1 shrink-0 transition"
                              >
                                <Trash2 className="w-3 h-3" /> Remove
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Recent Attendance Logs Table */}
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-500 uppercase text-[10px]">
                          <th className="py-2.5 px-3">Date</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-3">Check-In → Out</th>
                          <th className="py-2.5 px-3">Break Time</th>
                          <th className="py-2.5 px-3">Hours / OT</th>
                          <th className="py-2.5 px-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {records.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-6 text-center text-slate-400">
                              No attendance records found.
                            </td>
                          </tr>
                        ) : (
                          records.map((r) => (
                            <tr key={r.id}>
                              <td className="py-2.5 px-3 font-mono font-bold">{r.date}</td>
                              <td className="py-2.5 px-3">
                                <span className="font-bold uppercase text-brand-700">
                                  {r.is_on_break ? "On Break" : r.status_label || r.status}
                                </span>
                                {r.hr_overridden && (
                                  <div className="text-[10px] text-amber-700">{r.hr_override_note}</div>
                                )}
                              </td>
                              <td className="py-2.5 px-3">
                                {formatTimeShort(r.check_in_at)} →{" "}
                                {r.check_out_at ? formatTimeShort(r.check_out_at) : r.check_in_at ? "Active" : "—"}
                              </td>
                              <td className="py-2.5 px-3">
                                <span className="font-semibold text-amber-700">{r.total_break_minutes || 0}m</span>
                                {(r.break_logs || []).length > 0 && (
                                  <div className="text-[10px] text-slate-400">
                                    {(r.break_logs || []).length} break(s)
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3">
                                <span className="font-bold">{r.hours_worked}h</span>
                                {Number(r.overtime_candidate_hours || 0) > 0 && (
                                  <div className="text-[10px] text-emerald-700 font-bold">
                                    {r.overtime_approved
                                      ? `OT +${r.overtime_approved_hours}h ✓`
                                      : `Cand +${r.overtime_candidate_hours}h`}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right space-x-1 whitespace-nowrap">
                                {perms.can_manage_attendance && Number(r.overtime_candidate_hours || 0) > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => handleOtAction(r, !r.overtime_approved)}
                                    className="px-2 py-1 rounded bg-emerald-600 text-white font-bold text-[10px]"
                                  >
                                    {r.overtime_approved ? "Revoke OT" : "Approve OT"}
                                  </button>
                                )}
                                {perms.can_manage_attendance && (
                                  <button
                                    type="button"
                                    onClick={() => openAttendanceEditorForDay(r)}
                                    className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 font-bold text-[10px]"
                                  >
                                    Edit
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Attendance Regularization Requests */}
                  {attReqs.length > 0 && (
                    <div className="space-y-2">
                      <div className="font-extrabold text-slate-900 dark:text-white">
                        Attendance Regularization Requests ({attReqs.length})
                      </div>
                      {attReqs.map((ar) => (
                        <div
                          key={ar.id}
                          className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-bold text-slate-900 dark:text-white">
                              {ar.date} • Requested: <span className="uppercase text-brand-700">{ar.requested_status}</span> ({ar.status.toUpperCase()})
                            </div>
                            <div className="text-[11px] text-slate-500">{ar.reason}</div>
                          </div>
                          {ar.status === "pending" && perms.can_manage_attendance && (
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleAttReqAction(ar, "approved")}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAttReqAction(ar, "rejected")}
                                className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold"
                              >
                                Reject
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                );
              })()}

              {/* TAB 3: LEAVES & BALANCES */}
              {activeTab === "leaves" && (
                <div className="space-y-4">
                  <div className="grid sm:grid-cols-3 gap-3">
                    {[
                      { key: "casual", title: "Casual Leave (12/yr)", cls: "bg-indigo-50 border-indigo-200 text-indigo-900" },
                      { key: "sick", title: "Sick Leave (12/yr)", cls: "bg-emerald-50 border-emerald-200 text-emerald-900" },
                      { key: "emergency", title: "Emergency Leave (10/yr)", cls: "bg-amber-50 border-amber-200 text-amber-900" },
                    ].map((b) => {
                      const row = balances[b.key] || { remaining: 0, used: 0, pending: 0, annual_limit: 12 };
                      return (
                        <div key={b.key} className={`p-3.5 rounded-2xl border ${b.cls}`}>
                          <div className="font-extrabold">{b.title}</div>
                          <div className="text-xl font-extrabold mt-0.5">
                            {row.remaining} <span className="text-xs font-normal">left / {row.annual_limit}</span>
                          </div>
                          <div className="text-[11px] opacity-80">
                            Used: {row.used} • Pending: {row.pending}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="space-y-2.5">
                    {leaves.length === 0 ? (
                      <div className="py-8 text-center text-slate-400">
                        No leave requests recorded for this employee.
                      </div>
                    ) : (
                      leaves.map((lv) => (
                        <div
                          key={lv.id}
                          className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-start justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="font-extrabold text-slate-900 capitalize flex flex-wrap items-center gap-2">
                              <span>
                                {lv.leave_type} Leave ({lv.days_count}d)
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                  lv.status === "approved"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : lv.status === "rejected"
                                    ? "bg-rose-100 text-rose-800"
                                    : "bg-amber-100 text-amber-800"
                                }`}
                              >
                                {lv.status}
                              </span>
                            </div>
                            <div className="text-slate-600">
                              {lv.start_date} → {lv.end_date} • {lv.workflow_stage_label}
                            </div>
                            <div className="text-slate-700">{lv.reason}</div>
                            {lv.manager_comment && (
                              <div className="text-[11px] text-indigo-700">
                                Manager ({lv.manager_decision}): {lv.manager_comment}
                              </div>
                            )}
                            {lv.review_note && (
                              <div className="text-[11px] text-slate-500">HR Note: {lv.review_note}</div>
                            )}
                          </div>
                          {lv.status === "pending" && perms.can_manage_leaves && (
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleLeaveAction(lv, "approved")}
                                className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold inline-flex items-center gap-1"
                              >
                                <Check className="w-3.5 h-3.5" /> Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => handleLeaveAction(lv, "rejected")}
                                className="px-3 py-1.5 rounded-xl bg-rose-600 text-white font-bold inline-flex items-center gap-1"
                              >
                                <X className="w-3.5 h-3.5" /> Reject
                              </button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: PROFILE, SALARY, REPORTING CHAIN & DOCS */}
              {activeTab === "profile" && (
                <div className="space-y-5">
                  <div className="grid lg:grid-cols-2 gap-4">
                    {/* Personal & Contact Info */}
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                      <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 text-brand-600" /> Personal, Address &amp; Security
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-400">Login Email</div>
                          <div className="font-semibold text-slate-900 break-all">{emp.email || "—"}</div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-400">Work Email</div>
                          <div className="font-semibold text-slate-900 break-all">{emp.work_email || "—"}</div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-400">Phone</div>
                          <div className="font-semibold text-slate-900">{emp.phone || "—"}</div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-400">Alternate Phone</div>
                          <div className="font-semibold text-slate-900">{emp.alternate_phone || "—"}</div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-400">Emergency Contact</div>
                          <div className="font-semibold text-slate-900">{emp.emergency_contact || "—"}</div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                            <Droplets className="w-3 h-3 text-rose-500" /> Blood Group
                          </div>
                          <div className="font-semibold text-slate-900">{emp.blood_group || "—"}</div>
                        </div>
                        <div className="col-span-2">
                          <div className="text-[10px] font-bold uppercase text-slate-400">Present Address</div>
                          <div className="font-semibold text-slate-800">{emp.address || "—"}</div>
                        </div>
                        <div className="col-span-2">
                          <div className="text-[10px] font-bold uppercase text-slate-400">Permanent Address</div>
                          <div className="font-semibold text-slate-800">{emp.permanent_address || "—"}</div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-400">MFA Status</div>
                          <div className="font-bold text-slate-900">
                            {emp.mfa_enabled ? "Enrolled ✓" : emp.mfa_exempt ? "Exempt" : "Pending"}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-400">Virtual ID Code</div>
                          <div className="font-mono font-bold text-brand-700 inline-flex items-center gap-1">
                            <BadgeCheck className="w-3.5 h-3.5" /> {emp.verification_code || "—"}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Compensation & Statutory */}
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                      <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                        <IndianRupee className="w-4 h-4 text-emerald-600" /> Compensation &amp; Statutory
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-400">Monthly Salary</div>
                          <div className="text-base font-extrabold text-emerald-700">
                            ₹{Number(emp.monthly_salary || 0).toLocaleString("en-IN")}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-400">Employment Type</div>
                          <div className="font-bold text-slate-900">{emp.employment_type_label || emp.employment_type}</div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-400">PF Status</div>
                          <div className="font-semibold text-slate-900">
                            {emp.pf_applicable ? `Yes (${emp.pf_number || "No #"})` : "No"}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-400">ESIC Status</div>
                          <div className="font-semibold text-slate-900">
                            {emp.esic_applicable ? `Yes (${emp.esic_number || "No #"})` : "No"}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-400">UAN / PAN</div>
                          <div className="font-mono text-slate-800">
                            {emp.uan_number || "—"} / {emp.pan_masked || "—"}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-400">Bank / IFSC</div>
                          <div className="font-mono text-slate-800">
                            {emp.bank_account_masked || "—"} / {emp.ifsc_code || "—"}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Reporting Chain */}
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                    <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-indigo-600" /> Assigned Officials &amp; Reporting Chain
                    </div>
                    {(emp.assigned_officials || []).length === 0 ? (
                      <p className="text-slate-400">No reporting officials assigned.</p>
                    ) : (
                      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {emp.assigned_officials.map((off) => (
                          <div
                            key={off.id}
                            className="p-3 rounded-xl bg-white border border-slate-200 flex items-center gap-2.5"
                          >
                            {off.avatar_url ? (
                              <img
                                src={off.avatar_url}
                                alt={off.full_name}
                                className="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-xl bg-brand-600 text-white font-extrabold flex items-center justify-center shrink-0">
                                {(off.full_name || "GB").slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="text-[10px] font-extrabold uppercase text-brand-700">
                                {off.relation}
                              </div>
                              <div className="font-bold text-slate-900 truncate">{off.full_name}</div>
                              <div className="text-[10px] text-slate-500 truncate">
                                {off.email || off.phone || off.employee_code}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Education & Certificate + Recent Payouts */}
                  <div className="grid lg:grid-cols-2 gap-4">
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                      <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                        <GraduationCap className="w-4 h-4 text-brand-600" /> Education &amp; Documents
                      </div>
                      {emp.education_details?.course ? (
                        <div className="space-y-1">
                          <div className="font-bold text-slate-900">
                            {emp.education_details.course} ({emp.education_details.specialization})
                          </div>
                          <div className="text-slate-600">
                            {emp.education_details.university_name} — {emp.education_details.institute_name}
                          </div>
                          <div className="text-slate-500">
                            {emp.education_details.starting_year} – {emp.education_details.passing_year} ({emp.education_details.course_status})
                          </div>
                        </div>
                      ) : (
                        <p className="text-slate-400">No education records uploaded.</p>
                      )}
                      {emp.certificate_url && (
                        <a
                          href={emp.certificate_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-50 text-brand-700 border border-brand-200 font-bold hover:bg-brand-100"
                        >
                          View Uploaded Certificate <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                      <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                        <IndianRupee className="w-4 h-4 text-emerald-600" /> Recent Salary Payouts ({payouts.length})
                      </div>
                      {payouts.length === 0 ? (
                        <p className="text-slate-400">No salary payouts released yet.</p>
                      ) : (
                        <div className="space-y-1.5 max-h-40 overflow-y-auto">
                          {payouts.map((p) => (
                            <div
                              key={p.id}
                              className="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between"
                            >
                              <div>
                                <div className="font-mono font-bold text-slate-900">{p.month}</div>
                                <div className="text-[10px] text-slate-500">{p.payment_reference}</div>
                              </div>
                              <div className="text-right">
                                <div className="font-extrabold text-emerald-700">₹{p.net_payout}</div>
                                <div className="text-[10px] text-slate-400 uppercase">{p.status}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 5: WORK ASSIGNMENTS, LOGS & TICKETS */}
              {activeTab === "work" && (
                <div className="space-y-4">
                  <div className="grid lg:grid-cols-2 gap-4">
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                      <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                        <ClipboardList className="w-4 h-4 text-brand-600" /> Assigned Tasks ({assignments.length})
                      </div>
                      {assignments.length === 0 ? (
                        <p className="text-slate-400">No work tasks assigned.</p>
                      ) : (
                        <div className="space-y-2 max-h-60 overflow-y-auto">
                          {assignments.map((a) => (
                            <div key={a.id} className="p-2.5 rounded-xl bg-white border border-slate-200">
                              <div className="flex justify-between gap-2">
                                <span className="font-mono font-bold text-brand-700">{a.task_code}</span>
                                <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-bold uppercase">
                                  {a.status_label || a.status}
                                </span>
                              </div>
                              <div className="font-bold text-slate-900 mt-0.5">{a.title}</div>
                              <div className="text-[10px] text-slate-500">
                                Priority: {a.priority_label} {a.due_date ? `• Due ${a.due_date}` : ""}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                      <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                        <LifeBuoy className="w-4 h-4 text-indigo-600" /> Support Tickets ({tickets.length})
                      </div>
                      {tickets.length === 0 ? (
                        <p className="text-slate-400">No support tickets raised.</p>
                      ) : (
                        <div className="space-y-2 max-h-60 overflow-y-auto">
                          {tickets.map((t) => (
                            <div key={t.id} className="p-2.5 rounded-xl bg-white border border-slate-200">
                              <div className="flex justify-between gap-2">
                                <span className="font-mono font-bold text-brand-700">{t.ticket_number}</span>
                                <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold uppercase">
                                  {t.status}
                                </span>
                              </div>
                              <div className="font-bold text-slate-900 mt-0.5">{t.subject}</div>
                              <div className="text-[10px] text-slate-500">
                                {t.category_label} • Handler: {t.current_handler_name || "HR"}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                    <div className="font-extrabold text-slate-900">
                      Recent Work Reports ({workLogs.length})
                    </div>
                    {workLogs.length === 0 ? (
                      <p className="text-slate-400">No work reports submitted.</p>
                    ) : (
                      <div className="grid sm:grid-cols-2 gap-2.5">
                        {workLogs.map((w) => (
                          <div key={w.id} className="p-3 rounded-xl bg-white border border-slate-200 space-y-1">
                            <div className="flex justify-between gap-2">
                              <span className="font-mono font-bold text-brand-700">{w.report_code || `#${w.id}`}</span>
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-bold uppercase">
                                {w.verification_status_label || w.verification_status}
                              </span>
                            </div>
                            <div className="font-bold text-slate-900">{w.title}</div>
                            <div className="text-[11px] text-slate-500">
                              {w.date} • {w.hours_spent}h • {w.completion_percent}%
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Fullscreen Avatar Photo Lightbox */}
      {photoZoom && emp?.avatar_url && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation();
            setPhotoZoom(false);
          }}
        >
          <div className="relative max-w-md w-full bg-white rounded-3xl overflow-hidden shadow-2xl">
            <img src={emp.avatar_url} alt={emp.full_name} className="w-full max-h-[75vh] object-contain bg-slate-950" />
            <div className="p-3 flex items-center justify-between text-xs bg-white">
              <div>
                <div className="font-extrabold text-slate-900">{emp.full_name}</div>
                <div className="font-mono text-brand-700">{emp.employee_code}</div>
              </div>
              <button
                type="button"
                onClick={() => setPhotoZoom(false)}
                className="px-3 py-1.5 rounded-xl bg-slate-900 text-white font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

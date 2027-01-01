import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  Clock,
  ClipboardList,
  LifeBuoy,
  Loader2,
  MessageSquare,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  decideTicket,
  managerFetchWorkspace,
  managerRemoveWarning,
  managerReviewAttendanceRequest,
  managerReviewLeave,
  managerUnsuspendEmployee,
} from "../services/api";
import TeamAttendanceCalendarCard from "../components/TeamAttendanceCalendarCard";
import { showPlatformAlert, showPlatformPrompt } from "../components/PlatformDialog";

export default function ManagerPanelPage({
  token,
  currentProfile = null,
  lastWsEvent = null,
  onOpenWorkHub,
  onOpenEmployeePage,
}) {
  const isFinalManager = Boolean(
    currentProfile?.is_superuser ||
      currentProfile?.is_high_level ||
      currentProfile?.position === "manager" ||
      currentProfile?.position === "department_head"
  );
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reviewModal, setReviewModal] = useState(null);
  const [decision, setDecision] = useState("approved");
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [ticketModal, setTicketModal] = useState(null);
  const [ticketDecision, setTicketDecision] = useState("approved");
  const [ticketNote, setTicketNote] = useState("");
  const [savingTicket, setSavingTicket] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await managerFetchWorkspace(token);
      setData(res);
    } catch (err) {
      showPlatformAlert(err.message || "Could not load manager workspace.", { title: "Load Error", tone: "error" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [token]);

  useEffect(() => {
    if (lastWsEvent?.event === "workspace.sync") {
      managerFetchWorkspace(token).then(setData).catch(() => {});
    }
  }, [lastWsEvent]);

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!reviewModal) return;
    setSubmitting(true);
    try {
      const updated = await managerReviewLeave(token, reviewModal.id, decision, comment);
      setData((prev) => ({
        ...prev,
        leave_reviews: (prev?.leave_reviews || []).map((l) =>
          l.id === updated.id ? updated : l
        ),
      }));
      setReviewModal(null);
      setComment("");
    } catch (err) {
      showPlatformAlert(err.message || "Could not submit review.", { title: "Review Error", tone: "error" });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 flex justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-brand-600" />
      </div>
    );
  }

  const team = data?.team || [];
  const leaveReviews = data?.leave_reviews || [];
  const tickets = data?.tickets || [];
  const attToday = data?.team_attendance_today || [];
  const pendingLateReqs = data?.pending_late_requests || [];
  const suspendedTeam = team.filter((m) => m.is_suspended);
  const workLogs = data?.team_work_logs || [];
  const teamWarnings = data?.team_warnings || [];
  const teamWarningSummary = data?.team_warning_type_summary || [];
  const pendingForManager = leaveReviews.filter((l) => l.status === "pending");
  const activeTickets = tickets.filter((t) => ["open", "transferred", "in_review"].includes(t.status));

  const handleRemoveWarning = async (w) => {
    const reason = await showPlatformPrompt(
      `Remove '${w.warning_type_label}' warning for ${w.employee_name} (${w.date})? Add an optional note:`,
      "Cleared by Manager after review",
      { title: "Remove Team Warning", confirmLabel: "Remove Warning" }
    );
    if (reason === null) return;
    try {
      await managerRemoveWarning(token, w.id, reason);
      setData((prev) => ({
        ...prev,
        team_warnings: (prev?.team_warnings || []).filter((x) => x.id !== w.id),
      }));
    } catch (err) {
      showPlatformAlert(err.message || "Could not remove warning.", { title: "Warning Error", tone: "error" });
    }
  };

  const handleLateReqDecision = async (reqId, decisionChoice) => {
    try {
      await managerReviewAttendanceRequest(
        token,
        reqId,
        decisionChoice,
        decisionChoice === "approved" ? "Late check-in approved by Manager." : "Late check-in declined."
      );
      setData((prev) => ({
        ...prev,
        pending_late_requests: (prev?.pending_late_requests || []).filter((r) => r.id !== reqId),
      }));
    } catch (err) {
      showPlatformAlert(err.message || "Could not process late check-in request.", { title: "Request Error", tone: "error" });
    }
  };

  const handleUnsuspend = async (emp) => {
    try {
      await managerUnsuspendEmployee(token, emp.id, "Suspension removed by Manager.");
      setData((prev) => ({
        ...prev,
        team: (prev?.team || []).map((m) =>
          m.id === emp.id ? { ...m, is_suspended: false, suspension_reason: "" } : m
        ),
      }));
    } catch (err) {
      showPlatformAlert(err.message || "Could not remove suspension.", { title: "Action Failed", tone: "error" });
    }
  };

  const handleSubmitTicketReview = async (e) => {
    e.preventDefault();
    if (!ticketModal) return;
    setSavingTicket(true);
    try {
      const updated = await decideTicket(token, ticketModal.id, {
        status: ticketDecision,
        note: ticketNote,
      });
      setData((prev) => ({
        ...prev,
        tickets: (prev?.tickets || []).filter((t) => t.id !== updated.id),
      }));
      setTicketModal(null);
      setTicketNote("");
    } catch (err) {
      showPlatformAlert(err.message || "Could not update ticket recommendation.", { title: "Ticket Error", tone: "error" });
    } finally {
      setSavingTicket(false);
    }
  };

  return (
    <div className="space-y-6 text-xs">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card">
          <div className="text-slate-500 font-semibold">Team Members</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{team.length}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card">
          <div className="text-slate-500 font-semibold">Pending My Review</div>
          <div className="text-2xl font-extrabold text-amber-600 mt-1">
            {pendingForManager.length}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card">
          <div className="text-slate-500 font-semibold">Team Clocked In Today</div>
          <div className="text-2xl font-extrabold text-emerald-600 mt-1">{attToday.length}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card">
          <div className="text-slate-500 font-semibold">Transferred Tickets</div>
          <div className="text-2xl font-extrabold text-brand-600 mt-1">{tickets.length}</div>
        </div>
      </div>

      {/* Suspended Accounts (Only Manager Can Remove Suspension) */}
      {suspendedTeam.length > 0 && (
        <div className="bg-rose-50 rounded-2xl border border-rose-200 p-5 shadow-card space-y-3">
          <h2 className="text-sm font-extrabold text-rose-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600" />
            Suspended Team Accounts ({suspendedTeam.length}) — Manager Action Required
          </h2>
          <p className="text-[11px] text-rose-700">
            Accounts automatically suspended after more than 2 late check-ins in the same month. Only a Manager can lift this suspension.
          </p>
          <div className="grid sm:grid-cols-2 gap-3">
            {suspendedTeam.map((emp) => (
              <div
                key={emp.id}
                className="bg-white rounded-xl border border-rose-200 p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-900">
                    {emp.full_name} ({emp.employee_code})
                  </div>
                  <div className="text-[11px] text-rose-700 mt-0.5">
                    {emp.suspension_reason || "Exceeded monthly late check-in limit."}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleUnsuspend(emp)}
                  className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] shrink-0 inline-flex items-center gap-1"
                >
                  <ShieldCheck className="w-3.5 h-3.5" /> Remove Suspension
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pending Late Check-In Approvals (After 9:10 AM) */}
      {pendingLateReqs.length > 0 && (
        <div className="bg-white rounded-2xl border border-amber-200 shadow-card overflow-hidden">
          <div className="px-5 py-4 border-b border-amber-100 bg-amber-50/50">
            <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600" />
              Late Check-In Approvals Pending ({pendingLateReqs.length})
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Employees checking in after 9:10 AM require Manager or HR approval before check-in is allowed.
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {pendingLateReqs.map((req) => (
              <div key={req.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-slate-900">
                    {req.employee_name} ({req.employee_code}) • {req.date}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">{req.reason}</div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleLateReqDecision(req.id, "approved")}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold text-[11px]"
                  >
                    Approve Late Check-In
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLateReqDecision(req.id, "rejected")}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold text-[11px]"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Transferred / Team Tickets */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <LifeBuoy className="w-4 h-4 text-brand-600" />
              Team &amp; HR-Transferred Support Tickets ({activeTickets.length})
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Review active tickets transferred by HR to you (TL / Deputy Manager / Manager / HOD).
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                <th className="py-3 px-4">Ticket &amp; Employee</th>
                <th className="py-3 px-4">Subject &amp; Category</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Lead Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeTickets.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-slate-400">
                    No active team tickets right now.
                  </td>
                </tr>
              ) : (
                activeTickets.map((t) => (
                  <tr key={t.id}>
                    <td className="py-3 px-4">
                      <div className="font-mono font-extrabold text-brand-700">{t.ticket_number}</div>
                      <div className="font-bold text-slate-900">{t.employee_name}</div>
                      <div className="text-[11px] text-slate-400">{t.employee_code}</div>
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <div className="font-bold text-slate-900">{t.subject}</div>
                      <div className="text-[11px] text-slate-500">{t.category_label}</div>
                      <div className="text-[11px] text-slate-600 line-clamp-2 mt-0.5">{t.description}</div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold uppercase text-[10px]">
                        {t.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                      {(t.status === "transferred" || t.status === "open" || t.status === "in_review") && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setTicketModal(t);
                              setTicketDecision("approved");
                              setTicketNote("Verified & recommended approval by reporting lead.");
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold text-[11px]"
                          >
                            Recommend OK
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setTicketModal(t);
                              setTicketDecision("rejected");
                              setTicketNote("");
                            }}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold text-[11px]"
                          >
                            Decline
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Leaves Assigned by HR for Manager Recommendation */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-brand-600" />
              Team &amp; HR-Transferred Leave Requests ({pendingForManager.length} pending)
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Approve or reject leave requests directly; approved leaves immediately deduct from the employee&apos;s balance.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Type &amp; Dates</th>
                <th className="py-3 px-4">Reason</th>
                <th className="py-3 px-4">Workflow Stage</th>
                <th className="py-3 px-4 text-right">Manager Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {leaveReviews.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    No team leave requests currently assigned.
                  </td>
                </tr>
              ) : (
                leaveReviews.map((l) => (
                  <tr key={l.id}>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{l.employee_name}</div>
                      <div className="text-[11px] text-slate-400">
                        {l.employee_code} • {l.employee_position || l.department}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold capitalize">
                        {l.leave_type} ({l.days_count}d)
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {l.start_date} → {l.end_date}
                      </div>
                    </td>
                    <td className="py-3 px-4 max-w-xs text-slate-600">{l.reason}</td>
                    <td className="py-3 px-4 space-y-1">
                      <div className="font-bold text-indigo-700">{l.workflow_stage_label}</div>
                      {l.hr_comment && (
                        <div className="text-[10px] text-slate-600">
                          HR ({l.hr_decision?.toUpperCase()}): {l.hr_comment}
                        </div>
                      )}
                      {l.tl_comment && (
                        <div className="text-[10px] text-slate-600">
                          TL ({l.tl_decision?.toUpperCase()}): {l.tl_comment}
                        </div>
                      )}
                      {l.deputy_comment && (
                        <div className="text-[10px] text-slate-600">
                          Deputy ({l.deputy_decision?.toUpperCase()}): {l.deputy_comment}
                        </div>
                      )}
                      {l.manager_comment && (
                        <div className="text-[11px] text-indigo-700 font-semibold">
                          Manager Final ({l.manager_decision?.toUpperCase()}): {l.manager_comment}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {l.status === "pending" && !l.locked_by_manager ? (
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setReviewModal(l);
                              setDecision("approved");
                              setComment("Approved by Manager.");
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold inline-flex items-center gap-1"
                          >
                            <Check className="w-3 h-3" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReviewModal(l);
                              setDecision("rejected");
                              setComment("");
                            }}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold inline-flex items-center gap-1"
                          >
                            <X className="w-3 h-3" /> Reject
                          </button>
                        </div>
                      ) : l.status === "approved" && isFinalManager ? (
                        l.is_past_leave ? (
                          <span className="text-[10px] font-bold uppercase text-slate-400">
                            Approved • Past (Locked)
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setReviewModal(l);
                              setDecision("cancelled");
                              setComment("Cancelled by Manager.");
                            }}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-bold inline-flex items-center gap-1"
                          >
                            <X className="w-3 h-3" /> Cancel Leave
                          </button>
                        )
                      ) : (
                        <span className="text-[11px] font-bold uppercase text-slate-500">
                          {l.status}
                          {l.locked_by_manager ? " (Manager Final)" : ""}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Team Discipline & Warnings Breakdown (Manager Can Remove Individual Warnings) */}
      <div className="bg-white rounded-2xl border border-rose-200 shadow-card overflow-hidden">
        <div className="px-5 py-4 border-b border-rose-100 bg-rose-50/40 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              Team Warnings &amp; Warning Types ({teamWarnings.length})
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Breakdown by warning category (Late Check-In, Missing Work Report, Break Violation, Manual). Managers can clear any team warning here.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {teamWarningSummary.map((s) => (
              <span
                key={s.warning_type}
                className="px-2.5 py-1 rounded-full bg-white border border-rose-200 text-[10px] font-bold text-slate-700"
              >
                {s.label}: <strong className="text-rose-600">{s.count}</strong>
              </span>
            ))}
          </div>
        </div>
        {teamWarnings.length === 0 ? (
          <div className="p-6 text-center text-slate-400">
            No active discipline warnings across your team.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {teamWarnings.map((w) => (
              <div key={w.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900">
                      {w.employee_name} ({w.employee_code})
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                        w.warning_type === "late_checkin"
                          ? "bg-rose-100 text-rose-800"
                          : w.warning_type === "break_violation"
                          ? "bg-amber-100 text-amber-800"
                          : w.warning_type === "missing_work_report"
                          ? "bg-indigo-100 text-indigo-800"
                          : "bg-slate-200 text-slate-800"
                      }`}
                    >
                      {w.warning_type_label || w.warning_type}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">{w.date}</span>
                  </div>
                  <div className="text-[11px] text-slate-600">{w.message}</div>
                  <div className="text-[10px] text-slate-400">Issued by: {w.issued_by}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveWarning(w)}
                  className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 font-bold text-[11px] inline-flex items-center gap-1 shrink-0 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove Warning
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Team Members & Today Attendance */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Users className="w-4 h-4 text-brand-600" /> My Team Directory
          </h3>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {team.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onOpenEmployeePage?.(m.id)}
                className="w-full text-left p-3 rounded-xl bg-slate-50 hover:bg-indigo-50/60 border border-slate-200 hover:border-brand-400 flex items-center justify-between transition group"
              >
                <div>
                  <div className="font-bold text-slate-900 group-hover:text-brand-700">
                    {m.full_name}{" "}
                    <span className="font-mono text-brand-700">({m.employee_code})</span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {m.position_label} • {m.designation}
                  </div>
                  {m.total_warnings > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {Object.entries(m.warning_type_counts || {}).map(([wt, cnt]) => (
                        <span
                          key={wt}
                          className="px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-[9px] font-bold text-rose-700"
                        >
                          {wt.replace(/_/g, " ")}: {cnt}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 font-bold text-[10px] text-slate-600 shrink-0">
                  {m.work_mode_label} →
                </span>
              </button>
            ))}
            {team.length === 0 && <p className="text-slate-400">No direct reports assigned yet.</p>}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Clock className="w-4 h-4 text-emerald-600" /> Team Attendance Today &amp; Logs
          </h3>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {attToday.map((a) => (
              <div
                key={a.id}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between"
              >
                <div>
                  <div className="font-bold text-slate-900">{a.employee_name}</div>
                  <div className="text-[11px] text-slate-500">
                    In: {a.check_in_at ? new Date(a.check_in_at).toLocaleTimeString() : "—"} • Break:{" "}
                    {a.total_break_minutes || 0}m
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold text-[10px] uppercase">
                  {a.is_on_break ? "On Break" : a.status_label || a.status}
                </span>
              </div>
            ))}
            {attToday.length === 0 && (
              <p className="text-slate-400">No team check-ins recorded today yet.</p>
            )}
          </div>
        </div>
      </div>

      {/* Team Monthly Attendance Calendar */}
      <TeamAttendanceCalendarCard
        token={token}
        title="Team Attendance Calendar"
        subtitle="Inspect full monthly attendance, approved optional holidays, leaves & OT across your team."
        onSelectEmployeePage={onOpenEmployeePage}
      />

      {/* Team Work Logs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-brand-600" /> Team Work Reports &amp; Verification
          </h3>
          {onOpenWorkHub && (
            <button
              type="button"
              onClick={onOpenWorkHub}
              className="px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-[11px]"
            >
              Assign Work &amp; Verify Reports →
            </button>
          )}
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          {workLogs.slice(0, 8).map((w) => (
            <div key={w.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900">{w.employee_name}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    w.verification_status === "verified"
                      ? "bg-emerald-50 text-emerald-700"
                      : w.verification_status === "needs_revision" || w.verification_status === "rejected"
                      ? "bg-rose-50 text-rose-700"
                      : "bg-amber-50 text-amber-800"
                  }`}
                >
                  {w.verification_status_label || w.verification_status || w.status}
                </span>
              </div>
              <div className="font-semibold text-slate-800">{w.title}</div>
              <div className="text-[11px] text-slate-500 flex flex-wrap gap-2">
                {w.report_code && <span className="font-mono text-brand-700">{w.report_code}</span>}
                {w.assignment_task_code && <span className="font-mono">{w.assignment_task_code}</span>}
                <span>
                  {w.date} • {w.hours_spent} hrs
                </span>
                {w.attachments?.length > 0 && <span>• {w.attachments.length} attachment(s)</span>}
              </div>
            </div>
          ))}
          {workLogs.length === 0 && (
            <p className="text-slate-400">No team work reports submitted yet.</p>
          )}
        </div>
      </div>

      {ticketModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm overflow-y-auto p-4 flex items-start sm:items-center justify-center">
          <form
            onSubmit={handleSubmitTicketReview}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 space-y-4 my-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                Lead Ticket Review ({ticketModal.ticket_number})
              </h3>
              <button
                type="button"
                onClick={() => setTicketModal(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="font-bold text-slate-900">{ticketModal.subject}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {ticketModal.employee_name} • {ticketModal.category_label}
              </div>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Review Note for HR *</label>
              <textarea
                rows={3}
                required
                value={ticketNote}
                onChange={(e) => setTicketNote(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTicketModal(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingTicket}
                className={`px-4 py-2 rounded-xl text-white font-bold ${
                  ticketDecision === "approved" ? "bg-emerald-600" : "bg-rose-600"
                }`}
              >
                {savingTicket ? "Submitting..." : `Submit (${ticketDecision.toUpperCase()})`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manager Comment Modal */}
      {reviewModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm overflow-y-auto p-4 flex items-start sm:items-center justify-center">
          <form
            onSubmit={handleSubmitReview}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 space-y-4 my-auto max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                Confirm Leave{" "}
                {decision === "approved"
                  ? "Approval"
                  : decision === "cancelled"
                  ? "Cancellation"
                  : "Rejection"}
              </h3>
              <button
                type="button"
                onClick={() => setReviewModal(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="font-bold text-slate-900">{reviewModal.employee_name}</div>
              <div className="text-[11px] text-slate-600">
                {reviewModal.leave_type} • {reviewModal.start_date} → {reviewModal.end_date} (
                {reviewModal.days_count} days)
              </div>
              <div className="text-[11px] text-slate-500 mt-1">{reviewModal.reason}</div>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Review Note (Optional)
              </label>
              <textarea
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Optional note on team coverage..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewModal(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={`px-4 py-2 rounded-xl text-white font-bold ${
                  decision === "approved" ? "bg-emerald-600" : "bg-rose-600"
                }`}
              >
                {submitting ? "Saving..." : `Confirm ${decision.toUpperCase()}`}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

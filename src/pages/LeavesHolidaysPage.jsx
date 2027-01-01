import React, { useEffect, useMemo, useState } from "react";
import {
  CalendarCheck2,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  applyLeave,
  applyOptionalHoliday,
  deleteCompanyHoliday,
  fetchCompanyHolidays,
  hrDecideOptionalHoliday,
  hrFetchOptionalHolidays,
  saveCompanyHoliday,
  withdrawOptionalHoliday,
} from "../services/api";
import {
  showPlatformAlert,
  showPlatformConfirm,
  showPlatformPrompt,
  showPlatformToast,
} from "../components/PlatformDialog";

export default function LeavesHolidaysPage({
  token,
  profile,
  workspace,
  effectiveRole = "employee",
  initialSubTab = "leaves",
  onWorkspaceSync,
}) {
  const [subTab, setSubTab] = useState(initialSubTab);
  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const canManageHolidays = ["manager", "hr", "executive", "admin"].includes(effectiveRole);
  const canApproveOptional = ["hr", "executive", "admin"].includes(effectiveRole);

  // Leave form state
  const [leaveForm, setLeaveForm] = useState({
    leave_type: "casual",
    start_date: new Date().toISOString().slice(0, 10),
    end_date: new Date().toISOString().slice(0, 10),
    reason: "",
  });
  const [savingLeave, setSavingLeave] = useState(false);

  // Holidays state
  const [holidays, setHolidays] = useState(workspace?.holidays || []);
  const [holLoading, setHolLoading] = useState(false);
  const [holMonth, setHolMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [holForm, setHolForm] = useState({
    date: "",
    name: "",
    holiday_type: "casual",
    description: "",
  });
  const [savingHol, setSavingHol] = useState(false);

  // HR Optional Holiday Approvals state
  const [hrOptRequests, setHrOptRequests] = useState([]);
  const [loadingOptReqs, setLoadingOptReqs] = useState(false);

  const loadHolidays = async () => {
    setHolLoading(true);
    try {
      const res = await fetchCompanyHolidays(token);
      setHolidays(res.holidays || []);
    } catch {
      // keep existing workspace holidays
    } finally {
      setHolLoading(false);
    }
  };

  const loadHrOptReqs = async () => {
    if (!canApproveOptional) return;
    setLoadingOptReqs(true);
    try {
      const list = await hrFetchOptionalHolidays(token);
      setHrOptRequests(list);
    } catch {
      setHrOptRequests([]);
    } finally {
      setLoadingOptReqs(false);
    }
  };

  useEffect(() => {
    if (workspace?.holidays) {
      setHolidays(workspace.holidays);
    }
  }, [workspace?.holidays]);

  useEffect(() => {
    loadHolidays();
    if (canApproveOptional) loadHrOptReqs();
  }, [token, canApproveOptional]);

  const handleApplyLeave = async (e) => {
    e.preventDefault();
    setSavingLeave(true);
    try {
      const res = await applyLeave(token, leaveForm);
      setLeaveForm((f) => ({ ...f, reason: "" }));
      showPlatformToast(res.notice || "Leave request submitted to HR & reporting hierarchy.", "success");
      onWorkspaceSync?.();
    } catch (err) {
      showPlatformAlert(err.message || "Could not submit leave request.", {
        title: "Leave Application Error",
        tone: "error",
      });
    } finally {
      setSavingLeave(false);
    }
  };

  const handleAddHoliday = async (e) => {
    e.preventDefault();
    setSavingHol(true);
    try {
      const created = await saveCompanyHoliday(token, holForm);
      setHolidays((prev) =>
        [...prev.filter((h) => h.id !== created.id), created].sort((a, b) =>
          a.date.localeCompare(b.date)
        )
      );
      setHolForm({ date: "", name: "", holiday_type: holForm.holiday_type, description: "" });
      showPlatformToast(
        `${created.holiday_type === "optional" ? "Optional" : "Casual"} holiday "${created.name}" added.`,
        "success"
      );
      onWorkspaceSync?.();
    } catch (err) {
      showPlatformAlert(err.message || "Could not save holiday.", {
        title: "Holiday Error",
        tone: "error",
      });
    } finally {
      setSavingHol(false);
    }
  };

  const handleDeleteHoliday = async (hol) => {
    const ok = await showPlatformConfirm(
      `Remove holiday "${hol.name}" (${hol.date}) from company calendar?`,
      { title: "Remove Holiday", confirmLabel: "Remove", tone: "error" }
    );
    if (!ok) return;
    try {
      await deleteCompanyHoliday(token, hol.id);
      setHolidays((prev) => prev.filter((h) => h.id !== hol.id));
      onWorkspaceSync?.();
    } catch (err) {
      showPlatformAlert(err.message || "Could not remove holiday.", { title: "Error", tone: "error" });
    }
  };

  const handleApplyOptional = async (hol) => {
    const reason = await showPlatformPrompt(
      `Apply for Optional Holiday "${hol.name}" on ${hol.date}?\nHR approval is required for it to be marked as a holiday on your attendance calendar.`,
      "Requesting optional holiday off",
      { title: "Apply Optional Holiday", confirmLabel: "Send Request to HR", placeholder: "Optional reason..." }
    );
    if (reason === null) return;
    try {
      await applyOptionalHoliday(token, hol.id, reason);
      await loadHolidays();
      onWorkspaceSync?.();
      showPlatformToast(`Optional holiday request for ${hol.name} sent to HR.`, "success");
    } catch (err) {
      showPlatformAlert(err.message || "Could not apply for optional holiday.", {
        title: "Request Failed",
        tone: "error",
      });
    }
  };

  const handleWithdrawOptional = async (hol) => {
    if (!hol.my_request_id) return;
    const ok = await showPlatformConfirm(
      `Withdraw your pending optional holiday request for "${hol.name}" (${hol.date})?`,
      { title: "Withdraw Request", confirmLabel: "Withdraw" }
    );
    if (!ok) return;
    try {
      await withdrawOptionalHoliday(token, hol.my_request_id);
      await loadHolidays();
      onWorkspaceSync?.();
    } catch (err) {
      showPlatformAlert(err.message || "Could not withdraw request.", { title: "Error", tone: "error" });
    }
  };

  const handleHrDecideOptional = async (reqObj, decision) => {
    const note = await showPlatformPrompt(
      `${decision === "approved" ? "Approve" : "Reject"} optional holiday "${reqObj.holiday_name}" (${reqObj.holiday_date}) for ${reqObj.employee_name}?`,
      decision === "approved" ? "Approved by HR" : "Declined due to staffing requirements",
      { title: `Optional Holiday ${decision.toUpperCase()}`, confirmLabel: `Confirm ${decision.toUpperCase()}` }
    );
    if (note === null) return;
    try {
      const updated = await hrDecideOptionalHoliday(token, reqObj.id, decision, note);
      setHrOptRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      await loadHolidays();
      onWorkspaceSync?.();
      showPlatformToast(`Optional holiday ${decision} for ${reqObj.employee_name}.`, "success");
    } catch (err) {
      showPlatformAlert(err.message || "Could not update optional holiday request.", {
        title: "Decision Error",
        tone: "error",
      });
    }
  };

  const leaveBalances = workspace?.leave_balances || {};
  const leaveList = workspace?.leaves || [];
  const totalQuotaSummary = useMemo(() => {
    const keys = ["casual", "sick", "emergency"];
    let totalLimit = 0;
    let totalUsed = 0;
    let totalPending = 0;
    let totalRemaining = 0;
    for (const k of keys) {
      const b = leaveBalances[k] || { annual_limit: k === "emergency" ? 10 : 12, used: 0, pending: 0, remaining: k === "emergency" ? 10 : 12 };
      totalLimit += Number(b.annual_limit || 0);
      totalUsed += Number(b.used || 0);
      totalPending += Number(b.pending || 0);
      totalRemaining += Number(b.remaining ?? b.available_to_apply ?? 0);
    }
    return { totalLimit, totalUsed, totalPending, totalRemaining };
  }, [leaveBalances]);

  const calMeta = useMemo(() => {
    const [yStr, mStr] = (holMonth || new Date().toISOString().slice(0, 7)).split("-");
    const year = Number(yStr) || new Date().getFullYear();
    const month = Number(mStr) || new Date().getMonth() + 1;
    const daysInMonth = new Date(year, month, 0).getDate();
    const jsWeekday = new Date(year, month - 1, 1).getDay();
    const firstWeekday = (jsWeekday + 6) % 7; // Mon=0..Sun=6
    const holByDate = {};
    holidays.forEach((h) => {
      holByDate[h.date] = h;
    });
    const days = Array.from({ length: daysInMonth }, (_, i) => {
      const d = i + 1;
      const iso = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      return { day: d, date: iso, holiday: holByDate[iso] || null };
    });
    return { year, month, firstWeekday, days };
  }, [holMonth, holidays]);

  const pendingOptCount = hrOptRequests.filter((r) => r.status === "pending").length;

  return (
    <div className="space-y-6 text-xs">
      {/* Unified Header with Leaves / Holidays Sub-Sections */}
      <div className="glass-surface rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand-600 text-white flex items-center justify-center shrink-0 shadow-sm">
            <CalendarDays className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Leaves &amp; Holidays Center
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              View available &amp; used leave quotas, apply for leaves, and check Casual &amp; Optional company holidays.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab("leaves")}
            className={`px-4 py-2 rounded-xl font-bold inline-flex items-center gap-1.5 border transition ${
              subTab === "leaves"
                ? "bg-brand-600 text-white border-brand-600 shadow-sm"
                : "glass-option text-slate-700 dark:text-slate-200 hover:border-brand-400"
            }`}
          >
            <Clock className="w-3.5 h-3.5" /> Leaves ({totalQuotaSummary.totalRemaining} Left • {totalQuotaSummary.totalUsed} Used)
          </button>
          <button
            type="button"
            onClick={() => setSubTab("holidays")}
            className={`px-4 py-2 rounded-xl font-bold inline-flex items-center gap-1.5 border transition ${
              subTab === "holidays"
                ? "bg-brand-600 text-white border-brand-600 shadow-sm"
                : "glass-option text-slate-700 dark:text-slate-200 hover:border-brand-400"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" /> Holidays Calendar ({holidays.length})
            {canApproveOptional && pendingOptCount > 0 && (
              <span className="ml-1 px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold">
                {pendingOptCount} Pending
              </span>
            )}
          </button>
        </div>
      </div>

      {subTab === "leaves" ? (
        <div className="space-y-6">
          {/* Leave Balances Overview (Available vs Used) */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sm:p-5 shadow-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  My Leave Balance Summary ({new Date().getFullYear()})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Shows total annual leave allowance, leaves you have remaining, pending approvals, and leaves used.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800">
                  Available Total: {totalQuotaSummary.totalRemaining} days
                </span>
                <span className="px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-800">
                  Used Total: {totalQuotaSummary.totalUsed} days
                </span>
                <span className="px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800">
                  Pending: {totalQuotaSummary.totalPending} days
                </span>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              {[
                {
                  key: "casual",
                  title: "Casual Leave (12 / Year)",
                  note: "Max 3 consecutive days without special HR approval",
                  cls: "border-indigo-200 bg-indigo-50/90 text-indigo-950",
                  barCls: "bg-indigo-600",
                },
                {
                  key: "sick",
                  title: "Sick Leave (12 / Year)",
                  note: "Medical / health leave balance",
                  cls: "border-emerald-200 bg-emerald-50/90 text-emerald-950",
                  barCls: "bg-emerald-600",
                },
                {
                  key: "emergency",
                  title: "Emergency Leave (10 / Year)",
                  note: "Urgent personal/family situations",
                  cls: "border-amber-200 bg-amber-50/90 text-amber-950",
                  barCls: "bg-amber-600",
                },
              ].map((q) => {
                const defaultLim = q.key === "emergency" ? 10 : 12;
                const bal = leaveBalances[q.key] || {
                  annual_limit: defaultLim,
                  used: 0,
                  pending: 0,
                  remaining: defaultLim,
                  available_to_apply: defaultLim,
                };
                const usedPct = Math.min(100, Math.round(((bal.used || 0) / (bal.annual_limit || 1)) * 100));
                return (
                  <div key={q.key} className={`rounded-2xl border p-4 space-y-2 ${q.cls}`}>
                    <div className="font-extrabold text-sm">{q.title}</div>
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <span className="text-2xl font-extrabold">{bal.remaining}</span>{" "}
                        <span className="text-xs font-semibold opacity-75">available / {bal.annual_limit}</span>
                      </div>
                      <div className="text-right text-[11px] font-bold">
                        Used: {bal.used} • Pending: {bal.pending}
                      </div>
                    </div>
                    <div className="w-full h-2 rounded-full bg-white/80 overflow-hidden border border-black/5">
                      <div className={`h-full ${q.barCls}`} style={{ width: `${usedPct}%` }} />
                    </div>
                    <div className="text-[11px] opacity-80">{q.note}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Apply Leave + History */}
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleApplyLeave}
              className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 shadow-card space-y-4"
            >
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">Apply for Leave</h3>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Leave Type</label>
                <select
                  value={leaveForm.leave_type}
                  onChange={(e) => setLeaveForm({ ...leaveForm, leave_type: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="casual">Casual Leave ({leaveBalances.casual?.remaining ?? 12} left / 12)</option>
                  <option value="sick">Sick Leave ({leaveBalances.sick?.remaining ?? 12} left / 12)</option>
                  <option value="emergency">Emergency Leave ({leaveBalances.emergency?.remaining ?? 10} left / 10)</option>
                  <option value="earned">Earned Leave</option>
                  <option value="unpaid">Loss of Pay (Unpaid)</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">From Date *</label>
                  <input
                    type="date"
                    required
                    value={leaveForm.start_date}
                    onChange={(e) => setLeaveForm({ ...leaveForm, start_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">To Date *</label>
                  <input
                    type="date"
                    required
                    value={leaveForm.end_date}
                    onChange={(e) => setLeaveForm({ ...leaveForm, end_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Reason *</label>
                <textarea
                  rows={3}
                  required
                  value={leaveForm.reason}
                  onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                  placeholder="Brief reason for your leave request..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700"
                />
              </div>
              <button
                type="submit"
                disabled={savingLeave}
                className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold disabled:opacity-60"
              >
                {savingLeave ? "Submitting..." : "Submit Leave Request (HR → TL → Deputy → Manager)"}
              </button>
            </form>

            <div className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  My Leave Applications &amp; Used Leaves ({leaveList.length})
                </h3>
              </div>
              {leaveList.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-8 text-center text-slate-400">
                  No leave requests submitted yet.
                </div>
              ) : (
                leaveList.map((l) => (
                  <div
                    key={l.id}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 shadow-card flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="font-extrabold text-slate-900 dark:text-white capitalize">
                        {l.leave_type} Leave • {l.days_count} day(s)
                        {l.needs_special_hr_approval && (
                          <span className="ml-2 px-2 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px]">
                            Special HR (&gt;3d Casual)
                          </span>
                        )}
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">
                        {l.start_date} → {l.end_date} •{" "}
                        <span className="text-indigo-700 dark:text-indigo-300 font-semibold">
                          {l.workflow_stage_label || "Hierarchy Review"}
                        </span>
                      </div>
                      <p className="text-slate-500 dark:text-slate-400">{l.reason}</p>
                      {l.hr_comment && (
                        <div className="text-[11px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded text-slate-700 dark:text-slate-200">
                          HR ({l.hr_decision?.toUpperCase()}): {l.hr_comment}
                        </div>
                      )}
                      {l.tl_comment && (
                        <div className="text-[11px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded text-slate-700 dark:text-slate-200">
                          TL ({l.tl_decision?.toUpperCase()}): {l.tl_comment}
                        </div>
                      )}
                      {l.deputy_comment && (
                        <div className="text-[11px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded text-slate-700 dark:text-slate-200">
                          Deputy ({l.deputy_decision?.toUpperCase()}): {l.deputy_comment}
                        </div>
                      )}
                      {l.manager_comment && (
                        <div className="text-[11px] bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded text-indigo-800 font-semibold">
                          Manager Final ({l.manager_decision?.toUpperCase()}): {l.manager_comment}
                        </div>
                      )}
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase shrink-0 ${
                        l.status === "approved"
                          ? "bg-emerald-50 text-emerald-700"
                          : l.status === "rejected"
                          ? "bg-rose-50 text-rose-700"
                          : l.status === "cancelled"
                          ? "bg-slate-200 text-slate-700"
                          : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {l.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Legend & Manager Add Holiday Form */}
          {canManageHolidays && (
            <form
              onSubmit={handleAddHoliday}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sm:p-5 shadow-card space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <Plus className="w-4 h-4 text-brand-600" /> Add Holiday to Calendar (Manager / HR)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Choose <strong>Casual Holiday</strong> (automatically off for all employees) or <strong>Optional Holiday</strong> (requires HR approval per employee).
                  </p>
                </div>
              </div>
              <div className="grid sm:grid-cols-12 gap-2.5 items-end">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={holForm.date}
                    onChange={(e) => setHolForm({ ...holForm, date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Holiday Name *</label>
                  <input
                    type="text"
                    required
                    value={holForm.name}
                    onChange={(e) => setHolForm({ ...holForm, name: e.target.value })}
                    placeholder="e.g. Pongal / Sankranti / Good Friday"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Holiday Type *</label>
                  <select
                    value={holForm.holiday_type}
                    onChange={(e) => setHolForm({ ...holForm, holiday_type: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold"
                  >
                    <option value="casual">Casual Holiday (For Everyone)</option>
                    <option value="optional">Optional Holiday (HR Approval Needed)</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Note</label>
                  <input
                    type="text"
                    value={holForm.description}
                    onChange={(e) => setHolForm({ ...holForm, description: e.target.value })}
                    placeholder="Optional note..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={savingHol}
                    className="w-full py-2 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold disabled:opacity-60"
                  >
                    {savingHol ? "Saving..." : "Publish Holiday"}
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="grid lg:grid-cols-12 gap-5 items-start">
            {/* Visual Holidays Month Calendar */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sm:p-5 shadow-card space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Monthly Holidays Calendar
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Casual holidays apply to everyone; Optional holidays turn green only after HR approval.
                  </p>
                </div>
                <input
                  type="month"
                  value={holMonth}
                  onChange={(e) => setHolMonth(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 font-bold"
                />
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-extrabold text-slate-400 uppercase">
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                  <div key={d} className="py-1">{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: calMeta.firstWeekday }).map((_, idx) => (
                  <div key={`pad-${idx}`} className="h-16 rounded-xl bg-slate-50/50 dark:bg-slate-950/30" />
                ))}
                {calMeta.days.map((cell) => {
                  const hol = cell.holiday;
                  const isOpt = Boolean(hol && (hol.is_optional || hol.holiday_type === "optional"));
                  const optApproved = hol?.my_request_status === "approved";
                  const optPending = hol?.my_request_status === "pending";
                  const cardCls = !hol
                    ? "bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-500"
                    : !isOpt
                    ? "bg-indigo-50 border-indigo-300 text-indigo-900"
                    : optApproved
                    ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                    : optPending
                    ? "bg-amber-50 border-amber-300 text-amber-900"
                    : "bg-purple-50 border-purple-200 text-purple-900";
                  return (
                    <div
                      key={cell.date}
                      title={hol ? `${hol.name} (${isOpt ? "Optional Holiday" : "Casual Holiday"})` : cell.date}
                      className={`h-16 p-1.5 rounded-xl border flex flex-col justify-between ${cardCls}`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-[11px]">{cell.day}</span>
                        {hol && (
                          <span className="text-[8px] font-extrabold uppercase px-1 rounded bg-white/80">
                            {!isOpt ? "Casual" : optApproved ? "Approved" : optPending ? "Pending" : "Optional"}
                          </span>
                        )}
                      </div>
                      {hol && (
                        <div className="text-[9px] font-bold leading-tight line-clamp-2">
                          {hol.name}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-indigo-400 inline-block" /> Casual Holiday (All Staff)</span>
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-purple-400 inline-block" /> Optional Holiday (Requires HR Approval)</span>
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-emerald-400 inline-block" /> Your Approved Optional Holiday</span>
              </div>
            </div>

            {/* Holidays List & Employee Optional Apply */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sm:p-5 shadow-card space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Company Holiday Directory ({holidays.length})
                </h3>
                {holLoading && <Loader2 className="w-4 h-4 animate-spin text-brand-600" />}
              </div>

              {holidays.length === 0 ? (
                <div className="p-8 text-center text-slate-400">
                  No holidays scheduled yet.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[500px] overflow-y-auto pr-1">
                  {holidays.map((hol) => {
                    const isOpt = Boolean(hol.is_optional || hol.holiday_type === "optional");
                    return (
                      <div
                        key={hol.id}
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                                {hol.date}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                                  isOpt
                                    ? "bg-purple-100 text-purple-800 border border-purple-200"
                                    : "bg-indigo-100 text-indigo-800 border border-indigo-200"
                                }`}
                              >
                                {isOpt ? "Optional Holiday" : "Casual (All Staff)"}
                              </span>
                            </div>
                            <div className="font-extrabold text-sm text-slate-900 dark:text-white mt-0.5">
                              {hol.name}
                            </div>
                            {hol.description && (
                              <div className="text-[11px] text-slate-500 mt-0.5">{hol.description}</div>
                            )}
                          </div>
                          {canManageHolidays && (
                            <button
                              type="button"
                              onClick={() => handleDeleteHoliday(hol)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              title="Delete Holiday"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {isOpt ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700">
                            {hol.my_request_status === "approved" ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Approved by HR — Marked as Holiday
                              </span>
                            ) : hol.my_request_status === "pending" ? (
                              <>
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700">
                                  <Clock className="w-3.5 h-3.5" /> Pending HR Approval
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleWithdrawOptional(hol)}
                                  className="px-2.5 py-1 rounded-lg border border-slate-300 font-bold text-slate-600 hover:bg-white text-[10px]"
                                >
                                  Withdraw
                                </button>
                              </>
                            ) : hol.my_request_status === "rejected" ? (
                              <>
                                <span className="text-[11px] font-bold text-rose-700">
                                  Rejected by HR{hol.my_review_note ? `: ${hol.my_review_note}` : ""}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleApplyOptional(hol)}
                                  className="px-2.5 py-1 rounded-lg bg-brand-600 text-white font-bold text-[10px]"
                                >
                                  Re-Apply
                                </button>
                              </>
                            ) : (
                              <>
                                <span className="text-[10px] text-slate-500 flex items-center gap-1">
                                  <Info className="w-3 h-3" /> Requires HR approval to mark off
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleApplyOptional(hol)}
                                  className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-[11px]"
                                >
                                  Apply Optional Holiday
                                </button>
                              </>
                            )}
                          </div>
                        ) : (
                          <div className="text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                            Automatic Holiday for every team member.
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* HR Optional Holiday Approval Queue */}
          {canApproveOptional && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-purple-200 dark:border-purple-900/40 shadow-card overflow-hidden">
              <div className="px-5 py-4 border-b border-purple-100 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <CalendarCheck2 className="w-4 h-4 text-purple-600" />
                    Optional Holiday Requests Requiring HR Approval ({hrOptRequests.length})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Optional holidays are only marked on an employee&apos;s attendance calendar once approved here by HR.
                  </p>
                </div>
                {loadingOptReqs && <Loader2 className="w-4 h-4 animate-spin text-purple-600" />}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-500 uppercase text-[10px]">
                      <th className="py-3 px-4">Employee</th>
                      <th className="py-3 px-4">Optional Holiday</th>
                      <th className="py-3 px-4">Reason / Note</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">HR Decision</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {hrOptRequests.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-400">
                          No optional holiday requests submitted yet.
                        </td>
                      </tr>
                    ) : (
                      hrOptRequests.map((req) => (
                        <tr key={req.id}>
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900 dark:text-white">{req.employee_name}</div>
                            <div className="text-[10px] text-slate-500">{req.employee_code} • {req.department}</div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-purple-800 dark:text-purple-300">{req.holiday_name}</div>
                            <div className="font-mono text-[10px] text-slate-500">{req.holiday_date}</div>
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                            {req.reason || "—"}
                            {req.review_note && (
                              <div className="text-[10px] text-slate-400 mt-0.5">Note: {req.review_note}</div>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                req.status === "approved"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : req.status === "rejected"
                                  ? "bg-rose-50 text-rose-700"
                                  : "bg-amber-50 text-amber-800"
                              }`}
                            >
                              {req.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                            {req.status === "pending" && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleHrDecideOptional(req, "approved")}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold inline-flex items-center gap-1"
                                >
                                  <Check className="w-3 h-3" /> Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleHrDecideOptional(req, "rejected")}
                                  className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold inline-flex items-center gap-1"
                                >
                                  <X className="w-3 h-3" /> Reject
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
          )}
        </div>
      )}
    </div>
  );
}

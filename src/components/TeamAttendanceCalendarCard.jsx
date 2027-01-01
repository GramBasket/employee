import React, { useEffect, useState } from "react";
import { CalendarDays, Loader2, RefreshCw, Users } from "lucide-react";
import { fetchTeamAttendanceCalendar } from "../services/api";

const STATUS_BADGE = {
  present: "bg-emerald-50 border-emerald-200 text-emerald-800",
  wfh: "bg-teal-50 border-teal-200 text-teal-800",
  half_day: "bg-amber-50 border-amber-200 text-amber-800",
  absent: "bg-rose-50 border-rose-200 text-rose-800",
  week_off: "bg-slate-100 border-slate-200 text-slate-500",
  holiday: "bg-indigo-50 border-indigo-200 text-indigo-800",
  on_leave: "bg-purple-50 border-purple-200 text-purple-800",
  upcoming: "bg-white border-slate-200 text-slate-400",
};

const SHORT_LABEL = {
  present: "Full",
  wfh: "WFH",
  half_day: "Half",
  absent: "Abs",
  week_off: "Off",
  holiday: "Hol",
  on_leave: "Lve",
  upcoming: "—",
};

const MATRIX_DOT = {
  present: "bg-emerald-500 text-white",
  wfh: "bg-teal-500 text-white",
  half_day: "bg-amber-400 text-slate-950",
  absent: "bg-rose-500 text-white",
  week_off: "bg-slate-200 text-slate-600",
  holiday: "bg-indigo-500 text-white",
  on_leave: "bg-purple-500 text-white",
  upcoming: "bg-slate-100 text-slate-400",
};

const MATRIX_CODE = {
  present: "P",
  wfh: "W",
  half_day: "H",
  absent: "A",
  week_off: "O",
  holiday: "★",
  on_leave: "L",
  upcoming: "·",
};

export default function TeamAttendanceCalendarCard({
  token,
  title = "Team Attendance Calendar",
  subtitle = "Inspect monthly attendance, holidays (including approved optional holidays), leaves, and OT for any employee.",
  onSelectEmployeePage,
  refreshSignal = null,
}) {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [selectedEmpId, setSelectedEmpId] = useState("");
  const [calData, setCalData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [viewMode, setViewMode] = useState("calendar"); // "calendar" | "matrix"

  const load = async (targetMonth = month, targetEmp = selectedEmpId) => {
    setLoading(true);
    try {
      const res = await fetchTeamAttendanceCalendar(token, {
        month: targetMonth,
        employeeId: targetEmp,
      });
      setCalData(res);
      if (res.selected_employee_id && String(res.selected_employee_id) !== String(targetEmp)) {
        setSelectedEmpId(String(res.selected_employee_id));
      }
    } catch {
      // handled gracefully in empty state
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(month, selectedEmpId);
  }, [token, month, selectedEmpId, refreshSignal]);

  const monthCal = calData?.calendar;
  const employees = calData?.employees || [];
  const teamMatrix = calData?.team_matrix || [];
  const selectedDay = (monthCal?.days || []).find((d) => d.date === selectedDate) || null;
  const activeEmp = employees.find((e) => String(e.id) === String(selectedEmpId));

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sm:p-5 shadow-card space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-brand-600" />
            {title}
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setViewMode("calendar")}
              className={`px-3 py-1.5 ${
                viewMode === "calendar"
                  ? "bg-brand-600 text-white"
                  : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
              }`}
            >
              Employee Calendar
            </button>
            <button
              type="button"
              onClick={() => setViewMode("matrix")}
              className={`px-3 py-1.5 ${
                viewMode === "matrix"
                  ? "bg-brand-600 text-white"
                  : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
              }`}
            >
              Team Month Matrix ({teamMatrix.length})
            </button>
          </div>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 font-bold bg-white dark:bg-slate-950"
          />
          <button
            type="button"
            onClick={() => load(month, selectedEmpId)}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            title="Refresh Attendance Calendar"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-brand-600" : ""}`} />
          </button>
        </div>
      </div>

      {loading && !calData ? (
        <div className="py-10 flex justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-brand-600" />
        </div>
      ) : employees.length === 0 ? (
        <div className="py-8 text-center text-slate-400">
          No active employees in your scope to display calendar.
        </div>
      ) : viewMode === "matrix" ? (
        <div className="space-y-3 overflow-x-auto">
          <table className="w-full text-left border-collapse text-[11px]">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-500">
                <th className="py-2 px-2.5 sticky left-0 bg-slate-50 dark:bg-slate-800 z-10 min-w-[160px]">
                  Employee
                </th>
                {(teamMatrix[0]?.days || []).map((d) => (
                  <th key={d.day} className="py-2 px-1 text-center font-mono text-[10px]">
                    {d.day}
                  </th>
                ))}
                <th className="py-2 px-2 text-right whitespace-nowrap">P / H / L / A</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {teamMatrix.map((row) => (
                <tr key={row.employee_id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-2 px-2.5 sticky left-0 bg-white dark:bg-slate-900 z-10">
                    <button
                      type="button"
                      onClick={() => {
                        if (onSelectEmployeePage) {
                          onSelectEmployeePage(row.employee_id);
                        } else {
                          setSelectedEmpId(String(row.employee_id));
                          setViewMode("calendar");
                        }
                      }}
                      className="text-left font-bold text-slate-900 dark:text-white hover:text-brand-600 truncate block max-w-[155px]"
                    >
                      {row.full_name}
                      <span className="block font-mono text-[9px] text-slate-400">
                        {row.employee_code}
                      </span>
                    </button>
                  </td>
                  {row.days.map((d) => (
                    <td key={d.date} className="py-1.5 px-0.5 text-center">
                      <span
                        title={`${row.full_name} (${d.date}): ${d.label}`}
                        className={`inline-flex items-center justify-center w-5 h-5 rounded text-[9px] font-extrabold ${
                          MATRIX_DOT[d.status] || MATRIX_DOT.upcoming
                        }`}
                      >
                        {MATRIX_CODE[d.status] || "·"}
                      </span>
                    </td>
                  ))}
                  <td className="py-2 px-2 text-right font-mono font-bold whitespace-nowrap">
                    <span className="text-emerald-700">{row.summary?.full_day_present ?? 0}</span>/
                    <span className="text-amber-700">{row.summary?.half_day ?? 0}</span>/
                    <span className="text-purple-700">{row.summary?.on_leave ?? 0}</span>/
                    <span className="text-rose-700">{row.summary?.absent ?? 0}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex flex-wrap gap-3 text-[10px] font-bold text-slate-500">
            <span>P = Present</span>
            <span>W = WFH</span>
            <span>H = Half Day</span>
            <span>A = Absent</span>
            <span>L = Leave</span>
            <span>★ = Holiday</span>
            <span>O = Week Off</span>
          </div>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                <Users className="w-4 h-4 text-brand-600 shrink-0" />
                <select
                  value={selectedEmpId}
                  onChange={(e) => setSelectedEmpId(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold"
                >
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.full_name} ({e.employee_code}) — {e.department}
                    </option>
                  ))}
                </select>
              </div>
              {activeEmp && onSelectEmployeePage && (
                <button
                  type="button"
                  onClick={() => onSelectEmployeePage(activeEmp.id)}
                  className="px-3 py-1.5 rounded-xl bg-brand-50 text-brand-700 border border-brand-200 font-bold hover:bg-brand-100"
                >
                  Open Full Profile →
                </button>
              )}
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-extrabold text-slate-400 uppercase">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                <div key={d} className="py-1">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: monthCal?.first_weekday || 0 }).map((_, idx) => (
                <div key={`pad-${idx}`} className="h-12 rounded-lg bg-slate-50/50 dark:bg-slate-950/30" />
              ))}
              {(monthCal?.days || []).map((cell) => {
                const isSelected = selectedDate === cell.date;
                return (
                  <button
                    key={cell.date}
                    type="button"
                    onClick={() => setSelectedDate(cell.date)}
                    title={`${cell.date}: ${cell.label}`}
                    className={`h-12 px-1.5 py-1 rounded-lg border text-left flex flex-col justify-between transition hover:ring-2 hover:ring-brand-400 ${
                      STATUS_BADGE[cell.status] || STATUS_BADGE.upcoming
                    } ${isSelected ? "ring-2 ring-brand-600" : ""}`}
                  >
                    <div className="flex items-center justify-between w-full leading-none">
                      <span className="font-extrabold text-[11px]">{cell.day}</span>
                      {cell.hours_worked > 0 && (
                        <span className="text-[9px] font-mono">{cell.hours_worked}h</span>
                      )}
                    </div>
                    <div className="text-[9px] font-bold truncate w-full leading-none">
                      {SHORT_LABEL[cell.status] || "—"}
                      {cell.is_late_checkin ? " !" : ""}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Summary & Day Inspector */}
          <div className="lg:col-span-5 space-y-3">
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: "Full Days", val: monthCal?.summary?.full_day_present ?? 0, cls: "bg-emerald-50 border-emerald-200 text-emerald-800" },
                { label: "Half Days", val: monthCal?.summary?.half_day ?? 0, cls: "bg-amber-50 border-amber-200 text-amber-800" },
                { label: "Absent", val: monthCal?.summary?.absent ?? 0, cls: "bg-rose-50 border-rose-200 text-rose-800" },
                { label: "Holidays", val: monthCal?.summary?.holidays ?? 0, cls: "bg-indigo-50 border-indigo-200 text-indigo-800" },
                { label: "On Leave", val: monthCal?.summary?.on_leave ?? 0, cls: "bg-purple-50 border-purple-200 text-purple-800" },
                { label: "Approved OT", val: `${monthCal?.summary?.overtime_approved_hours ?? 0}h`, cls: "bg-brand-50 border-brand-200 text-brand-800" },
              ].map((b) => (
                <div key={b.label} className={`rounded-xl border p-2.5 ${b.cls}`}>
                  <div className="text-[10px] font-bold uppercase">{b.label}</div>
                  <div className="text-base font-extrabold mt-0.5">{b.val}</div>
                </div>
              ))}
            </div>

            {selectedDay && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-slate-900 dark:text-white">
                    {selectedDay.date}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-brand-50 border border-brand-200 text-brand-700 text-[10px] font-bold uppercase">
                    {selectedDay.label}
                  </span>
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                  Hours: <strong>{selectedDay.hours_worked || 0}h</strong> • Break:{" "}
                  <strong>{selectedDay.total_break_minutes || 0}m</strong> • Approved OT:{" "}
                  <strong>{selectedDay.overtime_approved ? `${selectedDay.overtime_approved_hours}h` : "0h"}</strong>
                </div>
                {selectedDay.holiday_info && (
                  <div className="text-[11px] text-indigo-700 dark:text-indigo-300 font-semibold">
                    {selectedDay.holiday_info.is_optional ? "Optional Holiday" : "Casual Holiday"}: {selectedDay.holiday_info.name}
                    {selectedDay.holiday_info.is_optional && !selectedDay.holiday_info.effective_for_employee
                      ? ` (Not approved for this employee — ${selectedDay.holiday_info.optional_request_status || "not requested"})`
                      : ""}
                  </div>
                )}
                {selectedDay.note && (
                  <div className="text-[11px] text-slate-500">Note: {selectedDay.note}</div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

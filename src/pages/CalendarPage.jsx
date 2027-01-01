import React, { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Plus,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  createCalendarEvent,
  deleteCalendarEvent,
  fetchCompanyCalendar,
} from "../services/api";
import {
  showPlatformAlert,
  showPlatformConfirm,
  showPlatformToast,
} from "../components/PlatformDialog";

const EVENT_TYPE_BADGES = {
  event: { label: "Company Event", cls: "bg-indigo-100 text-indigo-800 border-indigo-200" },
  meeting: { label: "Meeting", cls: "bg-sky-100 text-sky-800 border-sky-200" },
  townhall: { label: "Townhall", cls: "bg-fuchsia-100 text-fuchsia-800 border-fuchsia-200" },
  training: { label: "Training", cls: "bg-teal-100 text-teal-800 border-teal-200" },
  celebration: { label: "Celebration", cls: "bg-amber-100 text-amber-800 border-amber-200" },
  deadline: { label: "Deadline", cls: "bg-rose-100 text-rose-800 border-rose-200" },
  reminder: { label: "Reminder", cls: "bg-slate-200 text-slate-800 border-slate-300" },
};

export default function CalendarPage({ token, profile, lastWsEvent = null }) {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [filterKind, setFilterKind] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    title: "",
    event_type: "event",
    date: new Date().toISOString().slice(0, 10),
    end_date: "",
    start_time: "",
    end_time: "",
    location_or_link: "",
    description: "",
    visibility: "all",
    department: profile?.department || "",
  });

  const load = async (m = month) => {
    setLoading(true);
    try {
      const res = await fetchCompanyCalendar(token, m);
      setData(res);
    } catch (err) {
      showPlatformAlert(err.message || "Could not load calendar.", {
        title: "Calendar Error",
        tone: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(month);
  }, [token, month]);

  useEffect(() => {
    if (lastWsEvent?.event === "workspace.sync" && ["calendar", "holidays", "leaves"].includes(lastWsEvent?.module)) {
      load(month);
    }
  }, [lastWsEvent]);

  const canManageCompany = Boolean(data?.can_manage_company_events);

  useEffect(() => {
    if (!canManageCompany) {
      setForm((f) => ({ ...f, visibility: "personal", event_type: "reminder" }));
    }
  }, [canManageCompany]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await createCalendarEvent(token, form);
      setModalOpen(false);
      setForm({
        title: "",
        event_type: canManageCompany ? "event" : "reminder",
        date: selectedDate,
        end_date: "",
        start_time: "",
        end_time: "",
        location_or_link: "",
        description: "",
        visibility: canManageCompany ? "all" : "personal",
        department: profile?.department || "",
      });
      await load(month);
      showPlatformToast("Event added to calendar.", "success");
    } catch (err) {
      showPlatformAlert(err.message || "Could not create calendar event.", {
        title: "Event Error",
        tone: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEvent = async (ev) => {
    const ok = await showPlatformConfirm(`Remove event "${ev.title}" (${ev.date})?`, {
      title: "Delete Event",
      confirmLabel: "Remove",
      tone: "error",
    });
    if (!ok) return;
    try {
      await deleteCalendarEvent(token, ev.id);
      await load(month);
    } catch (err) {
      showPlatformAlert(err.message || "Could not delete event.", { title: "Error", tone: "error" });
    }
  };

  const itemsByDate = useMemo(() => {
    const map = {};
    const addItem = (iso, item) => {
      if (!iso) return;
      if (!map[iso]) map[iso] = [];
      map[iso].push(item);
    };

    const [yStr, mStr] = (data?.month || month).split("-");
    const year = Number(yStr);
    const mon = Number(mStr);
    const daysInMonth = data?.days_in_month || new Date(year, mon, 0).getDate();
    const minIso = `${yStr}-${mStr}-01`;
    const maxIso = `${yStr}-${mStr}-${String(daysInMonth).padStart(2, "0")}`;

    if (filterKind === "all" || filterKind === "events") {
      (data?.events || []).forEach((ev) => {
        const s = ev.date;
        const e = ev.end_date || ev.date;
        let cur = new Date(`${s < minIso ? minIso : s}T00:00:00`);
        const last = new Date(`${e > maxIso ? maxIso : e}T00:00:00`);
        while (cur <= last) {
          const iso = cur.toISOString().slice(0, 10);
          addItem(iso, { kind: "event", raw: ev, label: ev.title, sub: ev.event_type });
          cur.setDate(cur.getDate() + 1);
        }
      });
    }

    if (filterKind === "all" || filterKind === "holidays") {
      (data?.holidays || []).forEach((h) => {
        addItem(h.date, {
          kind: "holiday",
          raw: h,
          label: h.name,
          isOptional: Boolean(h.is_optional || h.holiday_type === "optional"),
        });
      });
    }

    if (filterKind === "all" || filterKind === "leaves") {
      (data?.leaves || []).forEach((lv) => {
        const s = lv.start_date < minIso ? minIso : lv.start_date;
        const e = lv.end_date > maxIso ? maxIso : lv.end_date;
        let cur = new Date(`${s}T00:00:00`);
        const last = new Date(`${e}T00:00:00`);
        while (cur <= last) {
          const iso = cur.toISOString().slice(0, 10);
          addItem(iso, {
            kind: "leave",
            raw: lv,
            label: lv.is_own ? `My ${lv.leave_type} Leave` : `${lv.employee_name} (Leave)`,
          });
          cur.setDate(cur.getDate() + 1);
        }
      });
    }

    if (filterKind === "all" || filterKind === "deadlines") {
      (data?.deadlines || []).forEach((d) => {
        addItem(d.due_date, {
          kind: "deadline",
          raw: d,
          label: `Due: ${d.title}`,
        });
      });
    }
    return map;
  }, [data, month, filterKind]);

  const calendarDays = useMemo(() => {
    const [yStr, mStr] = (data?.month || month).split("-");
    const year = Number(yStr);
    const mon = Number(mStr);
    const count = data?.days_in_month || new Date(year, mon, 0).getDate();
    return Array.from({ length: count }, (_, idx) => {
      const day = idx + 1;
      const iso = `${yStr}-${mStr}-${String(day).padStart(2, "0")}`;
      return { day, date: iso, items: itemsByDate[iso] || [] };
    });
  }, [data, month, itemsByDate]);

  const shiftMonth = (delta) => {
    const [y, m] = month.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };

  const selectedItems = itemsByDate[selectedDate] || [];

  return (
    <div className="space-y-5 text-xs">
      {/* Calendar Top Header */}
      <div className="glass-surface rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand-600 text-white flex items-center justify-center shrink-0 shadow-sm">
            <CalendarDays className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              GramBasket Events &amp; Schedule Calendar
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              All company events, meetings, Casual &amp; Optional holidays, approved leaves, and task deadlines in one place.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="px-3 py-1.5 rounded-xl glass-option font-bold"
          >
            ← Prev
          </button>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
          />
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="px-3 py-1.5 rounded-xl glass-option font-bold"
          >
            Next →
          </button>
          <button
            type="button"
            onClick={() => {
              setForm((f) => ({ ...f, date: selectedDate }));
              setModalOpen(true);
            }}
            className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold inline-flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" /> {canManageCompany ? "Add Event" : "Add Reminder"}
          </button>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: "all", label: "Everything" },
          { id: "events", label: `Events & Meetings (${(data?.events || []).length})` },
          { id: "holidays", label: `Holidays (${(data?.holidays || []).length})` },
          { id: "leaves", label: `Leaves (${(data?.leaves || []).length})` },
          { id: "deadlines", label: `Task Deadlines (${(data?.deadlines || []).length})` },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilterKind(f.id)}
            className={`px-3.5 py-1.5 rounded-xl font-bold border transition ${
              filterKind === f.id
                ? "bg-brand-600 text-white border-brand-600 shadow-sm"
                : "glass-option text-slate-700 dark:text-slate-200 hover:border-brand-400"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-brand-600" />
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          {/* Month Grid */}
          <div className="lg:col-span-8 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sm:p-5 shadow-card space-y-2.5">
            <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-extrabold text-slate-400 uppercase">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                <div key={d} className="py-1">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: data?.first_weekday || 0 }).map((_, idx) => (
                <div key={`pad-${idx}`} className="min-h-[82px] rounded-xl bg-slate-50/50 dark:bg-slate-950/30" />
              ))}
              {calendarDays.map((cell) => {
                const isSelected = selectedDate === cell.date;
                const isToday = cell.date === new Date().toISOString().slice(0, 10);
                return (
                  <button
                    key={cell.date}
                    type="button"
                    onClick={() => setSelectedDate(cell.date)}
                    className={`min-h-[82px] p-1.5 rounded-xl border text-left flex flex-col gap-1 transition hover:border-brand-400 ${
                      isSelected
                        ? "border-brand-600 ring-2 ring-brand-500/40 bg-indigo-50/30 dark:bg-indigo-950/30"
                        : isToday
                        ? "border-emerald-400 bg-emerald-50/30 dark:bg-emerald-950/20"
                        : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60"
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className={`font-extrabold text-[11px] ${isToday ? "text-emerald-700 dark:text-emerald-300" : "text-slate-800 dark:text-slate-100"}`}>
                        {cell.day}
                      </span>
                      {cell.items.length > 0 && (
                        <span className="text-[9px] font-bold px-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {cell.items.length}
                        </span>
                      )}
                    </div>
                    <div className="space-y-0.5 w-full overflow-hidden">
                      {cell.items.slice(0, 3).map((it, idx) => {
                        const chipCls =
                          it.kind === "holiday"
                            ? it.isOptional
                              ? "bg-purple-100 text-purple-800"
                              : "bg-indigo-100 text-indigo-800"
                            : it.kind === "leave"
                            ? "bg-amber-100 text-amber-900"
                            : it.kind === "deadline"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-emerald-100 text-emerald-900";
                        return (
                          <div
                            key={idx}
                            className={`text-[9px] font-bold px-1.5 py-0.5 rounded truncate ${chipCls}`}
                          >
                            {it.label}
                          </div>
                        );
                      })}
                      {cell.items.length > 3 && (
                        <div className="text-[9px] font-bold text-brand-600 px-1">
                          +{cell.items.length - 3} more
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Panel: Day Details + Upcoming Events */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sm:p-5 shadow-card space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Schedule for {selectedDate}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {selectedItems.length} item(s) on this day
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setForm((f) => ({ ...f, date: selectedDate }));
                    setModalOpen(true);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-brand-50 text-brand-700 border border-brand-200 font-bold text-[11px]"
                >
                  + Add
                </button>
              </div>

              {selectedItems.length === 0 ? (
                <div className="p-5 text-center text-slate-400 rounded-xl bg-slate-50 dark:bg-slate-950/40">
                  No events, holidays, or deadlines on {selectedDate}.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {selectedItems.map((it, idx) => {
                    if (it.kind === "event") {
                      const ev = it.raw;
                      const badge = EVENT_TYPE_BADGES[ev.event_type] || EVENT_TYPE_BADGES.event;
                      const canDel = ev.created_by === profile?.id || ["hr", "executive", "admin"].includes(profile?.effective_role);
                      return (
                        <div key={`ev-${ev.id}-${idx}`} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}>
                              {badge.label}
                            </span>
                            {canDel && (
                              <button
                                type="button"
                                onClick={() => handleDeleteEvent(ev)}
                                className="p-1 text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <div className="font-extrabold text-slate-900 dark:text-white">{ev.title}</div>
                          {(ev.start_time || ev.location_or_link) && (
                            <div className="flex flex-wrap gap-2 text-[11px] text-slate-500">
                              {ev.start_time && (
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="w-3 h-3" /> {ev.start_time.slice(0, 5)}
                                  {ev.end_time ? ` – ${ev.end_time.slice(0, 5)}` : ""}
                                </span>
                              )}
                              {ev.location_or_link && (
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="w-3 h-3" /> {ev.location_or_link}
                                </span>
                              )}
                            </div>
                          )}
                          {ev.description && <p className="text-[11px] text-slate-600 dark:text-slate-300">{ev.description}</p>}
                          <div className="text-[10px] text-slate-400">
                            Scope: {ev.visibility_label || ev.visibility} • By {ev.created_by_name || "Admin"}
                          </div>
                        </div>
                      );
                    }
                    if (it.kind === "holiday") {
                      const h = it.raw;
                      return (
                        <div key={`hol-${h.id}`} className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 space-y-1">
                          <div className="flex items-center gap-1.5 font-extrabold text-indigo-900">
                            <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                            {h.name}
                          </div>
                          <div className="text-[11px] text-indigo-700 font-semibold">
                            {it.isOptional
                              ? `Optional Holiday • Status: ${h.my_request_status || "Requires HR Approval"}`
                              : "Casual Holiday — Applicable for all employees"}
                          </div>
                        </div>
                      );
                    }
                    if (it.kind === "leave") {
                      const lv = it.raw;
                      return (
                        <div key={`lv-${lv.id}`} className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-0.5">
                          <div className="font-extrabold text-amber-950 flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-amber-700" />
                            {lv.employee_name} ({lv.employee_code})
                          </div>
                          <div className="text-[11px] text-amber-800 capitalize">
                            {lv.leave_type} Leave • {lv.status} ({lv.start_date} → {lv.end_date})
                          </div>
                        </div>
                      );
                    }
                    const d = it.raw;
                    return (
                      <div key={`due-${d.id}`} className="p-3 rounded-xl bg-rose-50 border border-rose-200 space-y-0.5">
                        <div className="font-extrabold text-rose-900">Task Deadline: {d.title}</div>
                        <div className="text-[11px] text-rose-700 font-mono">{d.task_code} • {d.status}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Monthly Events Agenda */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sm:p-5 shadow-card space-y-2.5">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Upcoming Month Highlights
              </h3>
              {(data?.events || []).length === 0 && (data?.holidays || []).length === 0 ? (
                <p className="text-slate-400">No events or holidays in this month yet.</p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {(data?.holidays || []).map((h) => (
                    <div key={`ag-h-${h.id}`} className="p-2.5 rounded-xl bg-indigo-50/70 border border-indigo-200 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-indigo-950">{h.name}</div>
                        <div className="text-[10px] text-indigo-700">
                          {h.date} • {h.is_optional ? "Optional Holiday" : "Casual Holiday"}
                        </div>
                      </div>
                    </div>
                  ))}
                  {(data?.events || []).map((ev) => (
                    <div key={`ag-e-${ev.id}`} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">{ev.title}</div>
                        <div className="text-[10px] text-slate-500">
                          {ev.date}{ev.start_time ? ` at ${ev.start_time.slice(0, 5)}` : ""} • {ev.event_type_label || ev.event_type}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Event / Reminder Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setModalOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreate}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-5 sm:p-6 space-y-4 my-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {canManageCompany ? "Create Calendar Event" : "Add Personal Reminder"}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Title *</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Monthly All-Hands Townhall / Team Review"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Event Type *</label>
                <select
                  value={form.event_type}
                  onChange={(e) => setForm({ ...form, event_type: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {canManageCompany ? (
                    <>
                      <option value="event">Company Event</option>
                      <option value="meeting">Team Meeting</option>
                      <option value="townhall">Townhall / All-Hands</option>
                      <option value="training">Training / Workshop</option>
                      <option value="celebration">Celebration / Milestone</option>
                      <option value="deadline">Important Deadline</option>
                      <option value="reminder">Personal Reminder</option>
                    </>
                  ) : (
                    <>
                      <option value="reminder">Personal Reminder</option>
                      <option value="meeting">Personal Meeting</option>
                      <option value="deadline">Deadline</option>
                    </>
                  )}
                </select>
              </div>
              {canManageCompany && (
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Visibility</label>
                  <select
                    value={form.visibility}
                    onChange={(e) => setForm({ ...form, visibility: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="all">All Employees</option>
                    <option value="department">Department Only ({form.department || profile?.department})</option>
                    <option value="personal">Only Me (Personal)</option>
                  </select>
                </div>
              )}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Date *</label>
                <input
                  type="date"
                  required
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">End Date (Optional)</label>
                <input
                  type="date"
                  value={form.end_date}
                  onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Start Time</label>
                <input
                  type="time"
                  value={form.start_time}
                  onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">End Time</label>
                <input
                  type="time"
                  value={form.end_time}
                  onChange={(e) => setForm({ ...form, end_time: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Location / Meet Link</label>
                <input
                  value={form.location_or_link}
                  onChange={(e) => setForm({ ...form, location_or_link: e.target.value })}
                  placeholder="Conference Room A or https://meet..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Agenda, instructions, or notes..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold disabled:opacity-60"
              >
                {saving ? "Saving..." : "Save Event"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

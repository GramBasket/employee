import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  ArrowLeft,
  Check,
  CheckSquare,
  Download,
  Edit,
  FileText,
  Forward,
  Inbox,
  Info,
  Loader2,
  Mail,
  MailOpen,
  Maximize2,
  Minimize2,
  Paperclip,
  RefreshCw,
  Reply,
  ReplyAll,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Square,
  Star,
  Trash2,
  X,
} from "lucide-react";
import {
  bulkUpdateMailState,
  fetchInternalMailDirectory,
  fetchMailAttachmentBlob,
  fetchOfficialMails,
  replyOfficialMail,
  sendInternalMail,
  updateMailState,
} from "../services/api";
import { showPlatformAlert } from "../components/PlatformDialog";

const FOLDERS = [
  { id: "inbox", label: "Inbox", icon: Inbox },
  { id: "starred", label: "Starred", icon: Star },
  { id: "sent", label: "Sent", icon: Send },
  { id: "drafts", label: "Drafts", icon: FileText },
  { id: "archive", label: "Archive", icon: Archive },
  { id: "all", label: "All Mail", icon: Mail },
  { id: "trash", label: "Trash", icon: Trash2 },
];

const CATEGORIES = [
  { id: "all", label: "All" },
  { id: "primary", label: "Primary" },
  { id: "official", label: "Official & HR" },
  { id: "work", label: "Work & Tasks" },
];

function formatMailDate(iso) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) {
      return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
    }
    if (d.getFullYear() === now.getFullYear()) {
      return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
    }
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "2-digit" });
  } catch {
    return "";
  }
}

function formatBytes(bytes) {
  const n = Number(bytes || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function resolveRecipientToken(raw, directory) {
  const val = String(raw || "").trim().toLowerCase();
  if (!val) return { ok: true, addr: "" };
  if (!val.includes("@")) {
    const byCode = directory.find((d) => d.employee_code?.toLowerCase() === val);
    if (byCode) return { ok: true, addr: byCode.official_mail_address };
    const nameMatches = directory.filter(
      (d) =>
        d.full_name?.toLowerCase().includes(val) ||
        d.employee_code?.toLowerCase().includes(val)
    );
    if (nameMatches.length === 1) {
      return { ok: true, addr: nameMatches[0].official_mail_address };
    }
    return { ok: false, error: `Select an employee or enter <employeeid>@grambasket.in (got "${raw}").` };
  }
  const domain = val.split("@")[1] || "";
  if (domain !== "grambasket.in") {
    return {
      ok: false,
      error: `Blocked: External email "${val}" is not allowed. Only @grambasket.in internal addresses can receive mail.`,
    };
  }
  const found = directory.find(
    (d) =>
      d.official_mail_address?.toLowerCase() === val ||
      d.work_email?.toLowerCase() === val ||
      d.login_email?.toLowerCase() === val
  );
  if (found) return { ok: true, addr: found.official_mail_address };
  if (directory.length === 0) return { ok: true, addr: val };
  return { ok: false, error: `No active employee found for ${val}.` };
}

function RecipientChipsInput({
  label,
  emails,
  onChange,
  directory,
  pendingText,
  onPendingTextChange,
  placeholder = "Type name, employee ID, or @grambasket.in...",
}) {
  const [localQuery, setLocalQuery] = useState("");
  const query = pendingText !== undefined ? pendingText : localQuery;
  const setQuery = (val) => {
    if (onPendingTextChange) onPendingTextChange(val);
    else setLocalQuery(val);
  };
  const [focused, setFocused] = useState(false);
  const [err, setErr] = useState("");

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = directory.filter((d) => !emails.includes(d.official_mail_address));
    if (!q) return list.slice(0, 6);
    return list
      .filter(
        (d) =>
          d.full_name?.toLowerCase().includes(q) ||
          d.employee_code?.toLowerCase().includes(q) ||
          d.official_mail_address?.toLowerCase().includes(q) ||
          d.work_email?.toLowerCase().includes(q) ||
          d.login_email?.toLowerCase().includes(q) ||
          d.department?.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [directory, emails, query]);

  const tryAddAddress = (raw) => {
    const res = resolveRecipientToken(raw, directory);
    if (!res.ok) {
      setErr(res.error);
      return false;
    }
    setErr("");
    if (res.addr && !emails.includes(res.addr)) {
      onChange([...emails, res.addr]);
    }
    setQuery("");
    return true;
  };

  return (
    <div className="relative border-b border-slate-200 dark:border-slate-700 py-1.5 px-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-bold text-slate-500 w-9 shrink-0">{label}</span>
        {emails.map((addr) => {
          const info = directory.find((d) => d.official_mail_address === addr);
          return (
            <span
              key={addr}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-700 text-[11px] font-semibold text-indigo-800 dark:text-indigo-200"
            >
              <span>{info ? `${info.full_name} <${addr}>` : addr}</span>
              <button
                type="button"
                onClick={() => onChange(emails.filter((x) => x !== addr))}
                className="hover:text-rose-600"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          );
        })}
        <input
          type="text"
          value={query}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setTimeout(() => {
              setFocused(false);
              if (query.trim()) {
                tryAddAddress(query);
              }
            }, 180);
          }}
          onChange={(e) => {
            setErr("");
            setQuery(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === "," || e.key === "Tab") {
              if (query.trim()) {
                e.preventDefault();
                tryAddAddress(query);
              }
            } else if (e.key === "Backspace" && !query && emails.length > 0) {
              onChange(emails.slice(0, -1));
            }
          }}
          placeholder={emails.length === 0 ? placeholder : "Add another @grambasket.in..."}
          className="flex-1 min-w-[160px] !bg-transparent outline-none text-xs py-0.5"
        />
      </div>

      {err && (
        <div className="mt-1 text-[11px] font-semibold text-rose-600">{err}</div>
      )}

      {focused && matches.length > 0 && (
        <div className="absolute left-2 right-2 top-full mt-1 z-50 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl max-h-52 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {matches.map((emp) => (
            <button
              key={emp.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                tryAddAddress(emp.official_mail_address);
              }}
              className="w-full text-left px-3 py-2 hover:bg-indigo-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <div className="font-bold text-slate-900 dark:text-white truncate">
                  {emp.full_name}{" "}
                  <span className="font-mono text-[10px] text-indigo-600">
                    ({emp.employee_code})
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {emp.position_label} • {emp.department}
                </div>
              </div>
              <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                {emp.official_mail_address}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function MailPage({ token, profile, lastWsEvent, onMailSync }) {
  const [folder, setFolder] = useState("inbox");
  const [category, setCategory] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [mails, setMails] = useState([]);
  const [counts, setCounts] = useState({
    inbox: 0,
    inbox_unread: 0,
    starred: 0,
    sent: 0,
    drafts: 0,
    archive: 0,
    trash: 0,
    all: 0,
  });
  const [myAddress, setMyAddress] = useState(
    profile?.official_mail_address ||
      (profile?.employee_code ? `${profile.employee_code.toLowerCase()}@grambasket.in` : "")
  );
  const [directory, setDirectory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedMail, setSelectedMail] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [appInfoOpen, setAppInfoOpen] = useState(false);

  // Compose modal state
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeMinimized, setComposeMinimized] = useState(false);
  const [composeMaximized, setComposeMaximized] = useState(false);
  const [composeShowCcBcc, setComposeShowCcBcc] = useState(false);
  const [composeDraftId, setComposeDraftId] = useState(null);
  const [composeTo, setComposeTo] = useState([]);
  const [composeToText, setComposeToText] = useState("");
  const [composeCc, setComposeCc] = useState([]);
  const [composeCcText, setComposeCcText] = useState("");
  const [composeBcc, setComposeBcc] = useState([]);
  const [composeBccText, setComposeBccText] = useState("");
  const [composeSubject, setComposeSubject] = useState("");
  const [composeBody, setComposeBody] = useState("");
  const [composeFiles, setComposeFiles] = useState([]);
  const [composeSending, setComposeSending] = useState(false);
  const [composeError, setComposeError] = useState("");
  const composeFileRef = useRef(null);

  // Thread inline reply / forward state
  const [replyMode, setReplyMode] = useState(""); // "" | "reply" | "reply_all" | "forward"
  const [replyBody, setReplyBody] = useState("");
  const [replyFwdTo, setReplyFwdTo] = useState([]);
  const [replyFwdToText, setReplyFwdToText] = useState("");
  const [replyFiles, setReplyFiles] = useState([]);
  const [sendingReply, setSendingReply] = useState(false);
  const replyFileRef = useRef(null);

  const loadDirectory = async () => {
    try {
      const res = await fetchInternalMailDirectory(token);
      setDirectory(res.directory || []);
      if (res.my_mail_address) setMyAddress(res.my_mail_address);
    } catch {
      // ignore
    }
  };

  const loadMails = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetchOfficialMails(token, {
        folder,
        category: folder === "inbox" ? category : "all",
        q: searchQuery,
      });
      setMails(res.mails || []);
      if (res.counts) setCounts(res.counts);
      if (res.my_mail_address) setMyAddress(res.my_mail_address);
      if (selectedMail) {
        const updated = (res.mails || []).find((m) => m.id === selectedMail.id);
        if (updated) setSelectedMail(updated);
      }
    } catch (err) {
      if (!silent) showPlatformAlert(err.message || "Could not load GramBasket Mail.", { title: "Mail Error", tone: "error" });
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadDirectory();
  }, [token]);

  useEffect(() => {
    setSelectedIds([]);
    loadMails(false);
  }, [token, folder, category, searchQuery]);

  useEffect(() => {
    if (
      lastWsEvent?.event === "workspace.sync" &&
      (lastWsEvent?.domain === "mail" || !lastWsEvent?.domain)
    ) {
      loadMails(true);
    } else if (lastWsEvent?.event === "notification.created" && lastWsEvent?.notification?.notif_type === "mail") {
      loadMails(true);
    }
  }, [lastWsEvent]);

  const openComposeNew = () => {
    setComposeDraftId(null);
    setComposeTo([]);
    setComposeToText("");
    setComposeCc([]);
    setComposeCcText("");
    setComposeBcc([]);
    setComposeBccText("");
    setComposeSubject("");
    setComposeBody("");
    setComposeFiles([]);
    setComposeError("");
    setComposeShowCcBcc(false);
    setComposeMinimized(false);
    setComposeOpen(true);
  };

  const openDraftInCompose = (draft) => {
    setComposeDraftId(draft.id);
    setComposeTo(draft.to_emails || []);
    setComposeToText("");
    setComposeCc(draft.cc_emails || []);
    setComposeCcText("");
    setComposeBcc(draft.bcc_emails || []);
    setComposeBccText("");
    setComposeSubject(draft.subject === "(Draft)" ? "" : draft.subject || "");
    setComposeBody(draft.body || "");
    setComposeFiles([]);
    setComposeError("");
    setComposeShowCcBcc(Boolean((draft.cc_emails || []).length || (draft.bcc_emails || []).length));
    setComposeMinimized(false);
    setComposeOpen(true);
  };

  const flushPendingEmails = (chips, pendingStr) => {
    const merged = [...chips];
    const parts = String(pendingStr || "")
      .split(/[,;\s]+/)
      .map((x) => x.trim())
      .filter(Boolean);
    for (const p of parts) {
      const r = resolveRecipientToken(p, directory);
      if (!r.ok) return { ok: false, error: r.error, list: merged };
      if (r.addr && !merged.includes(r.addr)) merged.push(r.addr);
    }
    return { ok: true, list: merged };
  };

  const handleComposeSubmit = async (asDraft = false) => {
    setComposeError("");
    const toRes = flushPendingEmails(composeTo, composeToText);
    if (!toRes.ok) {
      setComposeError(toRes.error);
      return;
    }
    const ccRes = flushPendingEmails(composeCc, composeCcText);
    if (!ccRes.ok) {
      setComposeError(ccRes.error);
      return;
    }
    const bccRes = flushPendingEmails(composeBcc, composeBccText);
    if (!bccRes.ok) {
      setComposeError(bccRes.error);
      return;
    }
    setComposeTo(toRes.list);
    setComposeToText("");
    setComposeCc(ccRes.list);
    setComposeCcText("");
    setComposeBcc(bccRes.list);
    setComposeBccText("");

    if (!asDraft && toRes.list.length === 0) {
      setComposeError("Add at least one internal recipient (@grambasket.in).");
      return;
    }
    setComposeSending(true);
    try {
      await sendInternalMail(token, {
        draft_id: composeDraftId,
        is_draft: asDraft,
        to_emails: toRes.list,
        cc_emails: ccRes.list,
        bcc_emails: bccRes.list,
        subject: composeSubject.trim(),
        body: composeBody,
        attachments: composeFiles,
      });
      setComposeOpen(false);
      setComposeDraftId(null);
      setComposeFiles([]);
      await loadMails(true);
      onMailSync?.();
    } catch (err) {
      setComposeError(err.message || "Failed to send mail.");
    } finally {
      setComposeSending(false);
    }
  };

  const handleOpenMail = async (mail) => {
    if (mail.is_draft) {
      openDraftInCompose(mail);
      return;
    }
    setSelectedMail(mail);
    setReplyMode("");
    setReplyBody("");
    setReplyFwdTo([]);
    setReplyFiles([]);
    if (mail.state && !mail.state.is_read) {
      try {
        const res = await updateMailState(token, mail.id, "read");
        const updated = res.mail;
        setMails((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        setSelectedMail(updated);
        setCounts((c) => ({
          ...c,
          inbox_unread: Math.max(0, (c.inbox_unread || 0) - (mail.state?.folder === "inbox" ? 1 : 0)),
        }));
        onMailSync?.();
      } catch {
        // ignore
      }
    }
  };

  const handleMailAction = async (mail, action, e = null) => {
    if (e) e.stopPropagation();
    try {
      const res = await updateMailState(token, mail.id, action);
      if (action === "delete_forever" || action === "trash" || action === "archive" || action === "restore") {
        if (selectedMail?.id === mail.id && action !== "star" && action !== "unstar") {
          setSelectedMail(null);
        }
        await loadMails(true);
      } else if (res.mail) {
        setMails((prev) => prev.map((m) => (m.id === res.mail.id ? res.mail : m)));
        if (selectedMail?.id === res.mail.id) setSelectedMail(res.mail);
        loadMails(true);
      }
      onMailSync?.();
    } catch (err) {
      showPlatformAlert(err.message || "Action failed.", { title: "Mail Action Failed", tone: "error" });
    }
  };

  const handleBulkAction = async (action) => {
    if (selectedIds.length === 0) return;
    try {
      await bulkUpdateMailState(token, selectedIds, action);
      setSelectedIds([]);
      await loadMails(true);
      onMailSync?.();
    } catch (err) {
      showPlatformAlert(err.message || "Bulk update failed.", { title: "Bulk Update Error", tone: "error" });
    }
  };

  const handleSendThreadReply = async (e) => {
    e.preventDefault();
    if (!selectedMail) return;
    let finalFwdTo = replyFwdTo;
    if (replyMode === "forward") {
      const fwdRes = flushPendingEmails(replyFwdTo, replyFwdToText);
      if (!fwdRes.ok) {
        showPlatformAlert(fwdRes.error, { title: "Invalid Recipient", tone: "error" });
        return;
      }
      finalFwdTo = fwdRes.list;
      setReplyFwdTo(finalFwdTo);
      setReplyFwdToText("");
      if (finalFwdTo.length === 0) {
        showPlatformAlert("Select at least one @grambasket.in recipient to forward to.", { title: "Recipient Required", tone: "warning" });
        return;
      }
    }
    setSendingReply(true);
    try {
      const updated = await replyOfficialMail(token, selectedMail.id, {
        body: replyBody.trim(),
        reply_type: replyMode || "reply",
        ...(replyMode === "forward" ? { to_emails: finalFwdTo } : {}),
        attachments: replyFiles,
      });
      setSelectedMail(updated);
      setMails((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      setReplyMode("");
      setReplyBody("");
      setReplyFwdTo([]);
      setReplyFwdToText("");
      setReplyFiles([]);
      onMailSync?.();
    } catch (err) {
      showPlatformAlert(err.message || "Could not send reply.", { title: "Reply Error", tone: "error" });
    } finally {
      setSendingReply(false);
    }
  };

  const handleDownloadAttachment = async (att) => {
    try {
      const { url } = await fetchMailAttachmentBlob(token, att.id, false);
      const a = document.createElement("a");
      a.href = url;
      a.download = att.original_name || "attachment";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (err) {
      showPlatformAlert(err.message || "Could not download attachment.", { title: "Download Error", tone: "error" });
    }
  };

  const allSelected = mails.length > 0 && selectedIds.length === mails.length;

  return (
    <div className="h-[calc(100dvh-8.5rem)] min-h-[560px] flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-card overflow-hidden text-xs">
      {/* Top Gmail Header Bar */}
      <div className="px-3 sm:px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/70 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-rose-500 via-amber-500 to-indigo-600 text-white flex items-center justify-center shadow-sm">
            <Mail className="w-4 h-4" />
          </div>
          <div>
            <div className="text-sm font-extrabold text-slate-900 dark:text-white leading-none">
              GramBasket Mail
            </div>
            <div className="text-[10px] font-mono font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">
              {myAddress} • Internal Only (@grambasket.in)
            </div>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSearchQuery(searchInput);
          }}
          className="flex-1 max-w-xl flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-full px-3.5 py-1.5 shadow-sm"
        >
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              if (!e.target.value) setSearchQuery("");
            }}
            placeholder="Search mail by subject, sender, @grambasket.in, or file..."
            className="flex-1 bg-transparent outline-none text-xs"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                setSearchQuery("");
              }}
              className="text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </form>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => loadMails(false)}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Refresh Mail"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-brand-600" : ""}`} />
          </button>
          <button
            type="button"
            onClick={() => setAppInfoOpen((v) => !v)}
            className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold text-[11px] inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Info className="w-3.5 h-3.5 text-indigo-600" />
            <span className="hidden sm:inline">Mail App Info</span>
          </button>
        </div>
      </div>

      {appInfoOpen && (
        <div className="px-4 py-3 bg-indigo-50 dark:bg-indigo-950/60 border-b border-indigo-200 dark:border-indigo-800 flex items-start justify-between gap-3 text-[11px]">
          <div className="space-y-1 text-indigo-950 dark:text-indigo-100">
            <div className="font-extrabold flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Internal Company Mail ({myAddress})
            </div>
            <p>
              Every employee gets an official internal mailbox at <strong>{myAddress}</strong>.
              All system notices (Onboarding, Tasks, Leaves, HR) and employee-to-employee messages are stored here.
              Sending to external domains (like @gmail.com or other companies) is strictly blocked.
            </p>
            <p className="text-indigo-700 dark:text-indigo-300">
              Note on external mobile apps (Gmail/Outlook): Mobile mail apps require a public MX + IMAP/SMTP mail server with domain DNS/TLS certificates. Until an IMAP/SMTP gateway is hosted for <code>grambasket.in</code>, use this built-in GramBasket Mail client on Web, Windows Desktop, and Android APK.
            </p>
          </div>
          <button type="button" onClick={() => setAppInfoOpen(false)} className="p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Gmail Body: Left Folder Rail + List/Reader Pane */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left Navigation Rail */}
        <aside className="w-44 sm:w-52 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-2.5 flex flex-col justify-between overflow-y-auto">
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={openComposeNew}
              className="w-full py-2.5 px-4 rounded-2xl bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-700 hover:to-indigo-700 text-white font-extrabold text-xs shadow-md flex items-center justify-center gap-2 transition active:scale-[0.98]"
            >
              <Edit className="w-4 h-4" /> Compose
            </button>

            <nav className="space-y-0.5">
              {FOLDERS.map((f) => {
                const Icon = f.icon;
                const active = folder === f.id;
                const countVal =
                  f.id === "inbox"
                    ? counts.inbox_unread
                    : counts[f.id] || 0;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setFolder(f.id);
                      setSelectedMail(null);
                    }}
                    className={`w-full px-3 py-2 rounded-r-full flex items-center justify-between text-xs transition ${
                      active
                        ? "bg-indigo-100 dark:bg-indigo-950/80 text-brand-700 dark:text-indigo-200 font-extrabold"
                        : "text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/60 font-semibold"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5 truncate">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{f.label}</span>
                    </span>
                    {countVal > 0 && (
                      <span
                        className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-full ${
                          f.id === "inbox"
                            ? "bg-brand-600 text-white"
                            : "text-slate-500"
                        }`}
                      >
                        {countVal}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="mt-4 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1 text-[10px]">
            <div className="font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Internal Mail Policy
            </div>
            <div className="text-slate-500 leading-snug">
              Restricted strictly to <strong>@grambasket.in</strong> employees.
            </div>
          </div>
        </aside>

        {/* Right Mail List OR Thread Reader */}
        <section className="flex-1 min-w-0 flex flex-col overflow-hidden">
          {selectedMail ? (
            /* Thread Conversation Reader */
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 shrink-0">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedMail(null)}
                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Back to list"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleMailAction(
                        selectedMail,
                        selectedMail.state?.is_archived ? "unarchive" : "archive"
                      )
                    }
                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                    title={selectedMail.state?.is_archived ? "Move to Inbox" : "Archive"}
                  >
                    <Archive className="w-4 h-4" />
                  </button>
                  {selectedMail.state?.is_trashed ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleMailAction(selectedMail, "restore")}
                        className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMailAction(selectedMail, "delete_forever")}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete Forever
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleMailAction(selectedMail, "trash")}
                      className="p-1.5 rounded-lg hover:bg-rose-50 hover:text-rose-600"
                      title="Delete to Trash"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleMailAction(selectedMail, "unread")}
                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Mark as Unread"
                  >
                    <Mail className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleMailAction(
                        selectedMail,
                        selectedMail.state?.is_starred ? "unstar" : "star"
                      )
                    }
                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Star / Unstar"
                  >
                    <Star
                      className={`w-4 h-4 ${
                        selectedMail.state?.is_starred
                          ? "fill-amber-400 text-amber-400"
                          : "text-slate-400"
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setReplyMode("reply")}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Reply className="w-3.5 h-3.5" /> Reply
                  </button>
                  <button
                    type="button"
                    onClick={() => setReplyMode("reply_all")}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <ReplyAll className="w-3.5 h-3.5" /> Reply All
                  </button>
                  <button
                    type="button"
                    onClick={() => setReplyMode("forward")}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Forward className="w-3.5 h-3.5" /> Forward
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                    {selectedMail.subject}
                  </h2>
                  <div className="flex items-center gap-1.5">
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold uppercase">
                      {String(selectedMail.category || "general").replace(/_/g, " ")}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                      Internal
                    </span>
                  </div>
                </div>

                {/* Root Message Card */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-brand-600 text-white font-extrabold text-xs flex items-center justify-center shrink-0">
                        {(selectedMail.sender_display_name || "GB").slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-extrabold text-slate-900 dark:text-white">
                          {selectedMail.sender_display_name}{" "}
                          <span className="font-mono font-normal text-[11px] text-slate-500">
                            &lt;{selectedMail.sender_email}&gt;
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          To:{" "}
                          {(selectedMail.to_emails && selectedMail.to_emails.length > 0
                            ? selectedMail.to_emails
                            : [selectedMail.recipient_email]
                          ).join(", ")}
                          {selectedMail.cc_emails?.length > 0 && (
                            <> • Cc: {selectedMail.cc_emails.join(", ")}</>
                          )}
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {new Date(selectedMail.created_at).toLocaleString()}
                    </span>
                  </div>

                  <div className="pt-2 text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed text-[13px]">
                    {selectedMail.body}
                  </div>

                  {selectedMail.attachments?.length > 0 && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
                      {selectedMail.attachments.map((att) => (
                        <button
                          key={att.id}
                          type="button"
                          onClick={() => handleDownloadAttachment(att)}
                          className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-brand-500 inline-flex items-center gap-2 text-[11px] font-semibold"
                        >
                          <Paperclip className="w-3.5 h-3.5 text-brand-600" />
                          <span>{att.original_name}</span>
                          <span className="text-slate-400">({formatBytes(att.file_size)})</span>
                          <Download className="w-3.5 h-3.5 text-slate-500" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Thread Replies */}
                {(selectedMail.replies || []).map((r) => (
                  <div
                    key={r.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 sm:p-5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-indigo-600 text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                          {(r.sender_name || "GB").slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">
                            {r.sender_name}{" "}
                            <span className="font-mono font-normal text-[11px] text-slate-500">
                              &lt;{r.sender_email}&gt;
                            </span>
                            {r.reply_type === "forward" && (
                              <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                Forwarded
                              </span>
                            )}
                          </div>
                          {r.to_emails?.length > 0 && (
                            <div className="text-[10px] text-slate-500">
                              To: {r.to_emails.join(", ")}
                            </div>
                          )}
                        </div>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {new Date(r.created_at).toLocaleString()}
                      </span>
                    </div>
                    <div className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed text-[13px]">
                      {r.body}
                    </div>
                    {r.attachments?.length > 0 && (
                      <div className="pt-2 flex flex-wrap gap-2">
                        {r.attachments.map((att) => (
                          <button
                            key={att.id}
                            type="button"
                            onClick={() => handleDownloadAttachment(att)}
                            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 inline-flex items-center gap-2 text-[11px] font-semibold"
                          >
                            <Paperclip className="w-3.5 h-3.5 text-brand-600" />
                            <span>{att.original_name}</span>
                            <Download className="w-3.5 h-3.5 text-slate-500" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                {/* Inline Reply / Reply-All / Forward Composer */}
                {replyMode ? (
                  <form
                    onSubmit={handleSendThreadReply}
                    className="rounded-2xl border-2 border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 shadow-lg overflow-hidden"
                  >
                    <div className="px-4 py-2 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] font-bold">
                      <span className="capitalize text-indigo-700 dark:text-indigo-300">
                        {replyMode.replace("_", " ")} • From {myAddress}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setReplyMode("");
                          setReplyBody("");
                          setReplyFiles([]);
                        }}
                        className="text-slate-400 hover:text-rose-600"
                      >
                        Discard
                      </button>
                    </div>
                    {replyMode === "forward" && (
                      <RecipientChipsInput
                        label="To"
                        emails={replyFwdTo}
                        onChange={setReplyFwdTo}
                        pendingText={replyFwdToText}
                        onPendingTextChange={setReplyFwdToText}
                        directory={directory}
                      />
                    )}
                    <textarea
                      rows={4}
                      value={replyBody}
                      onChange={(e) => setReplyBody(e.target.value)}
                      placeholder="Write your reply..."
                      className="w-full p-3.5 bg-transparent outline-none text-xs resize-y"
                    />
                    {replyFiles.length > 0 && (
                      <div className="px-3.5 pb-2 flex flex-wrap gap-1.5">
                        {replyFiles.map((f, idx) => (
                          <span
                            key={`${f.name}-${idx}`}
                            className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] inline-flex items-center gap-1.5"
                          >
                            <Paperclip className="w-3 h-3" /> {f.name}
                            <button
                              type="button"
                              onClick={() =>
                                setReplyFiles((prev) => prev.filter((_, i) => i !== idx))
                              }
                            >
                              <X className="w-3 h-3 text-rose-500" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                      <div>
                        <input
                          ref={replyFileRef}
                          type="file"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            const files = Array.from(e.target.files || []);
                            e.target.value = "";
                            setReplyFiles((prev) => [...prev, ...files].slice(0, 5));
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => replyFileRef.current?.click()}
                          className="px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 text-[11px] font-semibold"
                        >
                          <Paperclip className="w-3.5 h-3.5" /> Attach
                        </button>
                      </div>
                      <button
                        type="submit"
                        disabled={sendingReply}
                        className="px-4 py-1.5 rounded-full bg-brand-600 hover:bg-brand-700 text-white font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        {sendingReply ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        Send
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setReplyMode("reply")}
                      className="px-4 py-2 rounded-full border border-slate-300 dark:border-slate-700 font-bold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Reply className="w-3.5 h-3.5" /> Reply
                    </button>
                    <button
                      type="button"
                      onClick={() => setReplyMode("forward")}
                      className="px-4 py-2 rounded-full border border-slate-300 dark:border-slate-700 font-bold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Forward className="w-3.5 h-3.5" /> Forward
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Mail List View */
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {/* Bulk Action Toolbar */}
              <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 shrink-0">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedIds(allSelected ? [] : mails.map((m) => m.id))
                    }
                    className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600"
                    title="Select All"
                  >
                    {allSelected ? (
                      <CheckSquare className="w-4 h-4 text-brand-600" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>
                  {selectedIds.length > 0 && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleBulkAction("read")}
                        className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold inline-flex items-center gap-1"
                      >
                        <MailOpen className="w-3.5 h-3.5" /> Read
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBulkAction("unread")}
                        className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold inline-flex items-center gap-1"
                      >
                        <Mail className="w-3.5 h-3.5" /> Unread
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBulkAction("archive")}
                        className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold inline-flex items-center gap-1"
                      >
                        <Archive className="w-3.5 h-3.5" /> Archive
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleBulkAction(folder === "trash" ? "delete_forever" : "trash")
                        }
                        className="px-2 py-1 rounded-lg bg-rose-50 text-rose-700 font-bold inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />{" "}
                        {folder === "trash" ? "Delete Forever" : "Trash"}
                      </button>
                    </div>
                  )}
                </div>

                {folder === "inbox" && (
                  <div className="flex items-center gap-1 overflow-x-auto">
                    {CATEGORIES.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setCategory(c.id)}
                        className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
                          category === c.id
                            ? "bg-brand-600 text-white"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Rows */}
              <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <div className="py-16 flex justify-center">
                    <Loader2 className="w-6 h-6 animate-spin text-brand-600" />
                  </div>
                ) : mails.length === 0 ? (
                  <div className="py-16 text-center text-slate-400 space-y-2">
                    <Mail className="w-9 h-9 mx-auto opacity-35" />
                    <div className="font-bold text-sm text-slate-600 dark:text-slate-300">
                      No messages in {FOLDERS.find((f) => f.id === folder)?.label || folder}
                    </div>
                    <p className="text-[11px]">
                      Click <strong>Compose</strong> to send an internal mail to any{" "}
                      <span className="font-mono">@grambasket.in</span> teammate.
                    </p>
                  </div>
                ) : (
                  mails.map((m) => {
                    const isUnread = Boolean(m.state && !m.state.is_read && !m.is_draft);
                    const isStarred = Boolean(m.state?.is_starred);
                    const checked = selectedIds.includes(m.id);
                    const whoDisplay =
                      folder === "sent"
                        ? `To: ${(m.to_emails && m.to_emails[0]) || m.recipient_email}`
                        : m.is_draft
                        ? "Draft"
                        : m.sender_display_name || m.sender_email;
                    return (
                      <div
                        key={m.id}
                        onClick={() => handleOpenMail(m)}
                        className={`group px-3 sm:px-4 py-2.5 flex items-center gap-2.5 cursor-pointer transition hover:bg-slate-50 dark:hover:bg-slate-800/70 ${
                          isUnread
                            ? "bg-indigo-50/45 dark:bg-indigo-950/30 font-bold"
                            : "bg-white dark:bg-slate-900"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedIds((prev) =>
                              checked ? prev.filter((x) => x !== m.id) : [...prev, m.id]
                            );
                          }}
                          className="p-1 text-slate-400 hover:text-slate-700 shrink-0"
                        >
                          {checked ? (
                            <CheckSquare className="w-4 h-4 text-brand-600" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={(e) =>
                            handleMailAction(m, isStarred ? "unstar" : "star", e)
                          }
                          className="p-1 shrink-0"
                        >
                          <Star
                            className={`w-4 h-4 ${
                              isStarred
                                ? "fill-amber-400 text-amber-400"
                                : "text-slate-300 hover:text-amber-400"
                            }`}
                          />
                        </button>

                        <div
                          className={`w-36 sm:w-44 truncate shrink-0 ${
                            m.is_draft
                              ? "text-rose-600 font-bold"
                              : isUnread
                              ? "text-slate-900 dark:text-white font-extrabold"
                              : "text-slate-700 dark:text-slate-300 font-semibold"
                          }`}
                        >
                          {whoDisplay}
                          {m.replies?.length > 0 && (
                            <span className="ml-1.5 text-[10px] text-slate-400 font-semibold">
                              ({m.replies.length + 1})
                            </span>
                          )}
                        </div>

                        <div className="flex-1 min-w-0 flex items-center gap-1.5 truncate">
                          <span
                            className={`truncate ${
                              isUnread
                                ? "text-slate-900 dark:text-white font-extrabold"
                                : "text-slate-800 dark:text-slate-200 font-semibold"
                            }`}
                          >
                            {m.subject || "(No Subject)"}
                          </span>
                          <span className="text-slate-400 font-normal truncate hidden sm:inline">
                            — {String(m.body || "").replace(/\s+/g, " ").slice(0, 90)}
                          </span>
                        </div>

                        {m.attachments?.length > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 text-[10px] inline-flex items-center gap-1 shrink-0">
                            <Paperclip className="w-3 h-3" /> {m.attachments.length}
                          </span>
                        )}

                        <div className="hidden group-hover:flex items-center gap-1 shrink-0">
                          {!m.is_draft && (
                            <button
                              type="button"
                              onClick={(e) =>
                                handleMailAction(m, isUnread ? "read" : "unread", e)
                              }
                              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700"
                              title={isUnread ? "Mark read" : "Mark unread"}
                            >
                              {isUnread ? (
                                <MailOpen className="w-3.5 h-3.5" />
                              ) : (
                                <Mail className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) =>
                              handleMailAction(
                                m,
                                folder === "trash" ? "delete_forever" : "trash",
                                e
                              )
                            }
                            className="p-1 rounded hover:bg-rose-100 text-rose-600"
                            title={folder === "trash" ? "Delete Forever" : "Move to Trash"}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <span
                          className={`group-hover:hidden text-[11px] whitespace-nowrap shrink-0 ${
                            isUnread
                              ? "font-extrabold text-slate-900 dark:text-white"
                              : "text-slate-400"
                          }`}
                        >
                          {formatMailDate(m.updated_at || m.created_at)}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Floating Gmail Compose Window */}
      {composeOpen && (
        <div
          className={`fixed z-50 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden transition-all ${
            composeMaximized
              ? "inset-4 sm:inset-10 rounded-2xl"
              : composeMinimized
              ? "bottom-0 right-4 w-72 rounded-t-2xl"
              : "bottom-0 right-0 sm:right-6 w-full sm:w-[540px] h-[85dvh] sm:h-[520px] sm:rounded-t-2xl"
          }`}
        >
          <div
            onClick={() => composeMinimized && setComposeMinimized(false)}
            className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between cursor-pointer shrink-0"
          >
            <div className="font-extrabold text-xs truncate">
              New Internal Mail • {myAddress}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setComposeMinimized((v) => !v);
                }}
                className="p-1 rounded hover:bg-white/10"
              >
                <Minimize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setComposeMinimized(false);
                  setComposeMaximized((v) => !v);
                }}
                className="p-1 rounded hover:bg-white/10"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setComposeOpen(false);
                }}
                className="p-1 rounded hover:bg-white/10"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {!composeMinimized && (
            <>
              <div className="px-3 py-1.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  From:{" "}
                  <strong className="font-mono text-slate-800 dark:text-slate-200">
                    {myAddress}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => setComposeShowCcBcc((v) => !v)}
                  className="font-bold text-indigo-600 hover:underline"
                >
                  {composeShowCcBcc ? "Hide Cc/Bcc" : "Cc / Bcc"}
                </button>
              </div>

              <RecipientChipsInput
                label="To"
                emails={composeTo}
                onChange={setComposeTo}
                pendingText={composeToText}
                onPendingTextChange={setComposeToText}
                directory={directory}
              />

              {composeShowCcBcc && (
                <>
                  <RecipientChipsInput
                    label="Cc"
                    emails={composeCc}
                    onChange={setComposeCc}
                    pendingText={composeCcText}
                    onPendingTextChange={setComposeCcText}
                    directory={directory}
                  />
                  <RecipientChipsInput
                    label="Bcc"
                    emails={composeBcc}
                    onChange={setComposeBcc}
                    pendingText={composeBccText}
                    onPendingTextChange={setComposeBccText}
                    directory={directory}
                  />
                </>
              )}

              <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-700">
                <input
                  type="text"
                  value={composeSubject}
                  onChange={(e) => setComposeSubject(e.target.value)}
                  placeholder="Subject"
                  className="w-full bg-transparent outline-none text-xs font-semibold"
                />
              </div>

              {composeError && (
                <div className="mx-3 mt-2 px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold">
                  {composeError}
                </div>
              )}

              <textarea
                value={composeBody}
                onChange={(e) => setComposeBody(e.target.value)}
                placeholder="Write your internal mail message (internal @grambasket.in employees only)..."
                className="flex-1 p-3 bg-transparent outline-none text-xs resize-none"
              />

              {composeFiles.length > 0 && (
                <div className="px-3 pb-2 flex flex-wrap gap-1.5">
                  {composeFiles.map((f, idx) => (
                    <span
                      key={`${f.name}-${idx}`}
                      className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] inline-flex items-center gap-1.5"
                    >
                      <Paperclip className="w-3 h-3" /> {f.name} ({formatBytes(f.size)})
                      <button
                        type="button"
                        onClick={() =>
                          setComposeFiles((prev) => prev.filter((_, i) => i !== idx))
                        }
                      >
                        <X className="w-3 h-3 text-rose-500" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="px-3 py-2.5 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={composeSending}
                    onClick={() => handleComposeSubmit(false)}
                    className="px-5 py-2 rounded-full bg-brand-600 hover:bg-brand-700 text-white font-extrabold text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {composeSending ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    Send
                  </button>
                  <button
                    type="button"
                    disabled={composeSending}
                    onClick={() => handleComposeSubmit(true)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Save Draft
                  </button>
                  <input
                    ref={composeFileRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      e.target.value = "";
                      setComposeFiles((prev) => [...prev, ...files].slice(0, 5));
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => composeFileRef.current?.click()}
                    className="p-2 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800"
                    title="Attach files (max 5, 10MB each)"
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setComposeOpen(false)}
                  className="p-2 rounded-xl hover:bg-rose-50 text-slate-500 hover:text-rose-600"
                  title="Discard"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

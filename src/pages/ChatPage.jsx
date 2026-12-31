import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ArrowDown,
  ArrowLeft,
  Check,
  CheckCheck,
  Copy,
  Download,
  FileText,
  Hash,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Paperclip,
  Phone,
  Plus,
  Reply,
  Search,
  Send,
  Smile,
  UserPlus,
  Users,
  Video,
  Wifi,
  X,
} from "lucide-react";
import {
  createGroupChat,
  createOrOpenDmRoom,
  fetchChatAttachmentBlob,
  fetchChatDirectory,
  fetchChatMessages,
  fetchChatRooms,
  markChatRoomRead,
  sendChatMessage,
  updateGroupChat,
} from "../services/api";
import { getCached, setCached } from "../utils/deviceCache";

export const PRESENCE_META = {
  available: { label: "Available", dot: "bg-emerald-500", ring: "ring-emerald-400" },
  busy: { label: "Busy", dot: "bg-rose-500", ring: "ring-rose-400" },
  dnd: { label: "Do Not Disturb", dot: "bg-red-600", ring: "ring-red-400" },
  brb: { label: "Be Right Back", dot: "bg-amber-500", ring: "ring-amber-400" },
  away: { label: "Away", dot: "bg-yellow-400", ring: "ring-yellow-300" },
  offline: { label: "Offline", dot: "bg-slate-400", ring: "ring-slate-300" },
};

const QUICK_EMOJIS = ["👍", "❤️", "😂", "🎉", "🙏", "🔥", "👏", "✅", "👀", "🚀", "😊", "⚡"];

export function PresenceDot({ status = "available", size = "w-2.5 h-2.5" }) {
  const meta = PRESENCE_META[status] || PRESENCE_META.available;
  return (
    <span
      title={meta.label}
      className={`inline-block rounded-full border-2 border-white dark:border-slate-900 ${size} ${meta.dot}`}
    />
  );
}

function formatDayDivider(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  const sameDay = (a, b) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  if (sameDay(d, now)) return "Today";
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  if (sameDay(d, yest)) return "Yesterday";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function formatSmartTime(iso) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) {
      return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
    }
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  } catch {
    return "";
  }
}

function InlineAttachmentPreview({ msg, token, isMe, onDownload, onPreviewImage }) {
  const [thumbUrl, setThumbUrl] = useState("");
  const isImage = Boolean(msg.attachment_mime?.startsWith("image/"));

  useEffect(() => {
    let active = true;
    let objUrl = "";
    if (isImage && msg.id && !String(msg.id).startsWith("temp-")) {
      fetchChatAttachmentBlob(token, msg.id, true)
        .then(({ url }) => {
          objUrl = url;
          if (active) setThumbUrl(url);
          else URL.revokeObjectURL(url);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [msg.id, isImage, token]);

  const sizeLabel =
    msg.attachment_size >= 1024 * 1024
      ? `${(msg.attachment_size / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.max(1, Math.round((msg.attachment_size || 0) / 1024))} KB`;

  return (
    <div className="space-y-1.5">
      {isImage && thumbUrl && (
        <button
          type="button"
          onClick={() => onPreviewImage?.({ url: thumbUrl, name: msg.attachment_name })}
          className="block rounded-xl overflow-hidden border border-black/10 max-w-xs"
        >
          <img
            src={thumbUrl}
            alt={msg.attachment_name}
            className="max-h-56 w-auto object-cover hover:opacity-95 transition"
          />
        </button>
      )}
      <button
        type="button"
        onClick={() => onDownload(msg)}
        className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl border text-left transition ${
          isMe
            ? "bg-white/15 border-white/25 hover:bg-white/25 text-white"
            : "bg-white/85 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700 hover:bg-slate-50"
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {isImage ? (
            <ImageIcon className="w-4 h-4 shrink-0" />
          ) : (
            <FileText className="w-4 h-4 shrink-0" />
          )}
          <div className="min-w-0">
            <div className="font-bold truncate">{msg.attachment_name}</div>
            <div className="text-[10px] opacity-75">{sizeLabel}</div>
          </div>
        </div>
        <Download className="w-4 h-4 shrink-0" />
      </button>
    </div>
  );
}

export default function ChatPage({
  token,
  profile,
  lastWsEvent,
  wsClient,
  onStartCall,
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [rooms, setRooms] = useState(() => getCached("chat_rooms", 10 * 60 * 1000) || []);
  const [directory, setDirectory] = useState(() => getCached("chat_dir", 10 * 60 * 1000) || []);
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [mobileShowThread, setMobileShowThread] = useState(false);
  const [railTab, setRailTab] = useState("all"); // all | unread | groups | people
  const [messages, setMessages] = useState([]);
  const [reactionsMap, setReactionsMap] = useState({}); // { msgId: { emoji: [empName,...] } }
  const [loadingRooms, setLoadingRooms] = useState(
    () => (getCached("chat_rooms", 10 * 60 * 1000) || []).length === 0
  );
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [searchQ, setSearchQ] = useState("");
  const [bodyText, setBodyText] = useState("");
  const [pendingFile, setPendingFile] = useState(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState("");
  const [replyingTo, setReplyingTo] = useState(null);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");
  const [typingUser, setTypingUser] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [reactMenuMsgId, setReactMenuMsgId] = useState(null);
  const [copiedMsgId, setCopiedMsgId] = useState(null);
  const [draggingOver, setDraggingOver] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [lightboxImg, setLightboxImg] = useState(null);
  const [groupInfoOpen, setGroupInfoOpen] = useState(false);

  // Create Group Modal
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [groupDesc, setGroupDesc] = useState("");
  const [selectedMemberIds, setSelectedMemberIds] = useState([]);
  const [creatingGroup, setCreatingGroup] = useState(false);

  // Add Members modal
  const [addMembersOpen, setAddMembersOpen] = useState(false);
  const [extraMemberIds, setExtraMemberIds] = useState([]);

  const fileInputRef = useRef(null);
  const composerRef = useRef(null);
  const scrollAreaRef = useRef(null);
  const bottomRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const lastTypingSentRef = useRef(0);

  const loadAll = async () => {
    try {
      const [rms, dir] = await Promise.all([
        fetchChatRooms(token),
        fetchChatDirectory(token),
      ]);
      setRooms(rms);
      setDirectory(dir);
      setCached("chat_rooms", rms);
      setCached("chat_dir", dir);
      const targetRoomId = Number(searchParams.get("room") || 0);
      if (targetRoomId) {
        const deepTarget = rms.find((r) => r.id === targetRoomId);
        if (deepTarget) {
          setSelectedRoom(deepTarget);
          setMobileShowThread(true);
          searchParams.delete("room");
          setSearchParams(searchParams, { replace: true });
          return;
        }
      }
      if (!selectedRoom && rms.length > 0 && window.innerWidth >= 1024) {
        setSelectedRoom(rms[0]);
      } else if (selectedRoom) {
        const refreshed = rms.find((r) => r.id === selectedRoom.id);
        if (refreshed) setSelectedRoom(refreshed);
      }
    } catch (e) {
      setErr(e.message || "Could not load chat workspace.");
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [token]);

  useEffect(() => {
    const targetRoomId = Number(searchParams.get("room") || 0);
    if (!targetRoomId || rooms.length === 0) return;
    const match = rooms.find((r) => r.id === targetRoomId);
    if (match) {
      setSelectedRoom(match);
      setMobileShowThread(true);
      searchParams.delete("room");
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, rooms.length]);

  useEffect(() => {
    if (!pendingFile || !pendingFile.type?.startsWith("image/")) {
      setPendingPreviewUrl("");
      return undefined;
    }
    const u = URL.createObjectURL(pendingFile);
    setPendingPreviewUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [pendingFile]);

  const scrollToBottom = (behavior = "smooth") => {
    bottomRef.current?.scrollIntoView({ behavior });
  };

  useEffect(() => {
    if (!selectedRoom) return;
    let active = true;
    const cachedMsgs = getCached(`chat_msgs_${selectedRoom.id}`, 10 * 60 * 1000);
    if (cachedMsgs) {
      setMessages(cachedMsgs);
      setLoadingMsgs(false);
    } else {
      setLoadingMsgs(true);
    }
    setTypingUser("");
    setReplyingTo(null);
    setEmojiOpen(false);
    wsClient?.send?.({ type: "room.subscribe", room_id: selectedRoom.id });
    wsClient?.send?.({ type: "chat.read", room_id: selectedRoom.id });

    fetchChatMessages(token, selectedRoom.id)
      .then((list) => {
        if (!active) return;
        const capped = list.slice(-120);
        setMessages(capped);
        setCached(`chat_msgs_${selectedRoom.id}`, capped);
        markChatRoomRead(token, selectedRoom.id);
        setRooms((prev) => {
          const next = prev.map((r) =>
            r.id === selectedRoom.id ? { ...r, unread_count: 0 } : r
          );
          setCached("chat_rooms", next);
          return next;
        });
        setTimeout(() => scrollToBottom("auto"), 60);
      })
      .catch((e) => active && setErr(e.message))
      .finally(() => active && setLoadingMsgs(false));
    return () => {
      active = false;
    };
  }, [selectedRoom?.id]);

  useEffect(() => {
    if (!showScrollBottom) {
      scrollToBottom("smooth");
    }
  }, [messages.length]);

  // Live 2-way WebSocket events (lossless pub/sub subscription so rapid events never get dropped)
  const wsHandlerRef = useRef(null);
  wsHandlerRef.current = (ev) => {
    if (!ev) return;
    if (ev.event === "presence.updated") {
      setDirectory((prev) => {
        const next = prev.map((d) =>
          d.id === ev.employee_id
            ? {
                ...d,
                presence_status: ev.presence_status,
                presence_note: ev.presence_note,
              }
            : d
        );
        setCached("chat_dir", next);
        return next;
      });
      setRooms((prev) =>
        prev.map((r) => ({
          ...r,
          members: (r.members || []).map((m) =>
            m.id === ev.employee_id
              ? { ...m, presence_status: ev.presence_status }
              : m
          ),
        }))
      );
    } else if (ev.event === "chat.typing") {
      if (
        selectedRoom &&
        ev.room_id === selectedRoom.id &&
        ev.employee_id !== profile?.id
      ) {
        setTypingUser(ev.is_typing ? ev.full_name : "");
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = setTimeout(() => setTypingUser(""), 2600);
      }
    } else if (ev.event === "chat.react") {
      const { message_id, emoji, full_name } = ev;
      if (message_id && emoji) {
        setReactionsMap((prev) => {
          const forMsg = { ...(prev[message_id] || {}) };
          const list = new Set(forMsg[emoji] || []);
          const actor = full_name || "Teammate";
          if (list.has(actor)) list.delete(actor);
          else list.add(actor);
          if (list.size === 0) delete forMsg[emoji];
          else forMsg[emoji] = Array.from(list);
          return { ...prev, [message_id]: forMsg };
        });
      }
    } else if (ev.event === "chat.message") {
      const msg = ev.message;
      if (selectedRoom && ev.room_id === selectedRoom.id) {
        setTypingUser("");
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          const next = [...prev, msg].slice(-120);
          setCached(`chat_msgs_${selectedRoom.id}`, next);
          return next;
        });
        wsClient?.send?.({ type: "chat.read", room_id: selectedRoom.id });
        if (typeof document === "undefined" || document.visibilityState === "visible") {
          markChatRoomRead(token, selectedRoom.id).catch(() => {});
        }
      }
      setRooms((prev) => {
        const next = prev
          .map((r) => {
            if (r.id !== ev.room_id) return r;
            const isActive = selectedRoom?.id === r.id;
            return {
              ...r,
              last_message: msg,
              unread_count:
                isActive || msg.sender === profile?.id ? 0 : (r.unread_count || 0) + 1,
            };
          })
          .sort((a, b) =>
            a.id === ev.room_id ? -1 : b.id === ev.room_id ? 1 : 0
          );
        setCached("chat_rooms", next);
        return next;
      });
    } else if (ev.event === "chat.room_added") {
      fetchChatRooms(token)
        .then((rms) => {
          setRooms(rms);
          setCached("chat_rooms", rms);
        })
        .catch(() => {});
    }
  };

  useEffect(() => {
    if (wsClient?.subscribe) {
      return wsClient.subscribe((ev) => wsHandlerRef.current?.(ev));
    }
    if (lastWsEvent) {
      wsHandlerRef.current?.(lastWsEvent);
    }
    return undefined;
  }, [wsClient, lastWsEvent]);

  const selectRoomAndOpen = (room) => {
    setSelectedRoom(room);
    setMobileShowThread(true);
  };

  const handleOpenDm = async (emp) => {
    setErr("");
    try {
      const room = await createOrOpenDmRoom(token, emp.id);
      setRooms((prev) => {
        const next = prev.some((r) => r.id === room.id) ? prev : [room, ...prev];
        setCached("chat_rooms", next);
        return next;
      });
      selectRoomAndOpen(room);
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    if (!groupName.trim()) return;
    setCreatingGroup(true);
    setErr("");
    try {
      const room = await createGroupChat(
        token,
        groupName.trim(),
        selectedMemberIds,
        groupDesc.trim()
      );
      setRooms((prev) => {
        const next = [room, ...prev];
        setCached("chat_rooms", next);
        return next;
      });
      selectRoomAndOpen(room);
      setGroupModalOpen(false);
      setGroupName("");
      setGroupDesc("");
      setSelectedMemberIds([]);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setCreatingGroup(false);
    }
  };

  const handleAddMembers = async () => {
    if (!selectedRoom || extraMemberIds.length === 0) return;
    try {
      const updated = await updateGroupChat(token, selectedRoom.id, {
        add_member_ids: extraMemberIds,
      });
      setSelectedRoom(updated);
      setRooms((prev) => {
        const next = prev.map((r) => (r.id === updated.id ? updated : r));
        setCached("chat_rooms", next);
        return next;
      });
      setAddMembersOpen(false);
      setExtraMemberIds([]);
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleTypingChange = (val) => {
    setBodyText(val);
    if (composerRef.current) {
      composerRef.current.style.height = "auto";
      composerRef.current.style.height = `${Math.min(116, composerRef.current.scrollHeight)}px`;
    }
    if (!selectedRoom || !wsClient) return;
    const now = Date.now();
    if (now - lastTypingSentRef.current > 1100) {
      lastTypingSentRef.current = now;
      wsClient.send({
        type: "chat.typing",
        room_id: selectedRoom.id,
        is_typing: Boolean(val.trim()),
      });
    }
  };

  const submitMessage = async () => {
    if (!selectedRoom || (!bodyText.trim() && !pendingFile)) return;
    const textToSend = bodyText.trim();
    const replyId = replyingTo?.id || null;

    if (
      !pendingFile &&
      wsClient?.send?.({
        type: "chat.send",
        room_id: selectedRoom.id,
        body: textToSend,
        ...(replyId ? { reply_to: replyId } : {}),
      })
    ) {
      setBodyText("");
      setReplyingTo(null);
      setEmojiOpen(false);
      if (composerRef.current) composerRef.current.style.height = "auto";
      wsClient.send({ type: "chat.typing", room_id: selectedRoom.id, is_typing: false });
      return;
    }

    setSending(true);
    setErr("");
    try {
      const msg = await sendChatMessage(token, selectedRoom.id, {
        body: textToSend,
        file: pendingFile,
        replyTo: replyId,
      });
      setMessages((prev) => {
        const next = prev.some((m) => m.id === msg.id) ? prev : [...prev, msg].slice(-120);
        setCached(`chat_msgs_${selectedRoom.id}`, next);
        return next;
      });
      setBodyText("");
      setPendingFile(null);
      setReplyingTo(null);
      setEmojiOpen(false);
      if (composerRef.current) composerRef.current.style.height = "auto";
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSending(false);
    }
  };

  const handleComposerKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submitMessage();
    }
  };

  const handlePaste = (e) => {
    const items = e.clipboardData?.items || [];
    for (const item of items) {
      if (item.type?.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          setPendingFile(file);
          break;
        }
      }
    }
  };

  const handleReact = (msgId, emoji) => {
    setReactMenuMsgId(null);
    if (!selectedRoom || !msgId) return;
    wsClient?.send?.({
      type: "chat.react",
      room_id: selectedRoom.id,
      message_id: msgId,
      emoji,
    });
  };

  const handleDownloadAttachment = async (msg) => {
    try {
      const { url } = await fetchChatAttachmentBlob(token, msg.id, false);
      const a = document.createElement("a");
      a.href = url;
      a.download = msg.attachment_name || "attachment";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (e) {
      setErr(e.message);
    }
  };

  const filteredRooms = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return rooms.filter((r) => {
      if (railTab === "unread" && !(r.unread_count > 0)) return false;
      if (railTab === "groups" && r.room_type !== "group") return false;
      if (q && !(r.display_name || r.name || "").toLowerCase().includes(q)) return false;
      return true;
    });
  }, [rooms, searchQ, railTab]);

  const dmPeerIds = useMemo(() => {
    const s = new Set();
    rooms.forEach((r) => {
      if (r.room_type === "dm") {
        (r.members || []).forEach((m) => {
          if (m.id !== profile?.id) s.add(m.id);
        });
      }
    });
    return s;
  }, [rooms, profile?.id]);

  const filteredDir = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return directory.filter((d) => {
      if (railTab !== "people" && dmPeerIds.has(d.id)) return false;
      return !q || `${d.full_name} ${d.employee_code} ${d.department}`.toLowerCase().includes(q);
    });
  }, [directory, searchQ, railTab, dmPeerIds]);

  const otherDmMember =
    selectedRoom?.room_type === "dm"
      ? (selectedRoom.members || []).find((m) => m.id !== profile?.id)
      : null;

  return (
    <div className="space-y-3 text-xs">
      {err && (
        <div className="px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold flex items-center justify-between gap-2">
          <span>{err}</span>
          <button type="button" onClick={() => setErr("")}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="glass-surface rounded-none sm:rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-[290px_1fr] h-[calc(100dvh-7.25rem)] lg:h-[calc(100dvh-4.75rem)] min-h-[480px]">
        {/* Left Rail: Conversations + People */}
        <div
          className={`${
            mobileShowThread && selectedRoom ? "hidden lg:flex" : "flex"
          } flex-col min-h-0 lg:border-r border-slate-200/70 dark:border-slate-700/60`}
        >
          <div className="p-3.5 border-b border-slate-200/70 dark:border-slate-700/60 space-y-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-brand-600" />
                Teams Chat
                <span
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[9px] font-bold"
                  title="Instant 2-Way WebSocket Connected"
                >
                  <Wifi className="w-2.5 h-2.5" /> Live
                </span>
              </div>
              <button
                type="button"
                onClick={() => setGroupModalOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-[11px] shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" /> New Group
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Search chats, groups, or teammates..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-900/70 outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            {/* Filter Pills */}
            <div className="grid grid-cols-4 gap-1 bg-slate-100/90 dark:bg-slate-900/60 p-1 rounded-xl">
              {[
                { id: "all", label: "All" },
                { id: "unread", label: "Unread" },
                { id: "groups", label: "Groups" },
                { id: "people", label: "People" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setRailTab(t.id)}
                  className={`py-1.5 rounded-lg text-[11px] font-bold transition ${
                    railTab === t.id
                      ? "bg-white dark:bg-slate-800 text-brand-700 dark:text-white shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-4">
            {railTab !== "people" && (
              <div>
                <div className="px-2 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  Conversations ({filteredRooms.length})
                </div>
                {loadingRooms ? (
                  <div className="p-6 text-center text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto" />
                  </div>
                ) : filteredRooms.length === 0 ? (
                  <div className="px-2 py-3 text-[11px] text-slate-400">
                    No matching chats. Pick a colleague below to message!
                  </div>
                ) : (
                  <div className="space-y-1">
                    {filteredRooms.map((room) => {
                      const isSel = selectedRoom?.id === room.id;
                      const peer =
                        room.room_type === "dm"
                          ? (room.members || []).find((m) => m.id !== profile?.id)
                          : null;
                      return (
                        <button
                          key={room.id}
                          type="button"
                          onClick={() => selectRoomAndOpen(room)}
                          className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center gap-3 transition ${
                            isSel
                              ? "bg-brand-600 text-white shadow-md shadow-brand-600/20"
                              : "hover:bg-slate-100/90 dark:hover:bg-slate-800/60 text-slate-800 dark:text-slate-100"
                          }`}
                        >
                          <div className="relative shrink-0">
                            {peer?.avatar_url ? (
                              <img
                                src={peer.avatar_url}
                                alt={peer.full_name}
                                className="w-10 h-10 rounded-xl object-cover"
                              />
                            ) : (
                              <div
                                className={`w-10 h-10 rounded-xl flex items-center justify-center font-extrabold text-xs ${
                                  isSel
                                    ? "bg-white/20 text-white"
                                    : "bg-brand-50 text-brand-700 dark:bg-indigo-950 dark:text-indigo-200"
                                }`}
                              >
                                {room.room_type === "group" ? (
                                  <Hash className="w-4 h-4" />
                                ) : (
                                  (room.display_name || "DM").slice(0, 2).toUpperCase()
                                )}
                              </div>
                            )}
                            {peer && (
                              <span className="absolute -bottom-0.5 -right-0.5">
                                <PresenceDot status={peer.presence_status} />
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold truncate">{room.display_name}</span>
                              <span
                                className={`text-[9px] shrink-0 ${
                                  isSel ? "text-indigo-100" : "text-slate-400"
                                }`}
                              >
                                {formatSmartTime(room.last_message?.created_at || room.updated_at)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-1 mt-0.5">
                              <span
                                className={`text-[11px] truncate ${
                                  isSel ? "text-indigo-100" : "text-slate-500 dark:text-slate-400"
                                }`}
                              >
                                {room.last_message
                                  ? room.last_message.message_type === "call_event"
                                    ? room.last_message.body.replace(/\s*\([a-f0-9-]{8,24}\)\.?/gi, "")
                                    : room.last_message.body ||
                                      (room.last_message.attachment_name
                                        ? `📎 ${room.last_message.attachment_name}`
                                        : "Message")
                                  : room.room_type === "group"
                                  ? `${(room.members || []).length} members`
                                  : peer?.position_label || "Start conversation"}
                              </span>
                              {room.unread_count > 0 && (
                                <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[9px] font-extrabold shrink-0">
                                  {room.unread_count}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div>
              <div className="px-2 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                Team Directory ({filteredDir.length})
              </div>
              <div className="space-y-1">
                {filteredDir.map((emp) => (
                  <button
                    key={emp.id}
                    type="button"
                    onClick={() => handleOpenDm(emp)}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100/90 dark:hover:bg-slate-800/60 flex items-center gap-2.5 transition"
                  >
                    <div className="relative shrink-0">
                      {emp.avatar_url ? (
                        <img
                          src={emp.avatar_url}
                          alt={emp.full_name}
                          className="w-9 h-9 rounded-lg object-cover"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-slate-200 dark:bg-slate-700 flex items-center justify-center font-bold text-[11px] text-slate-700 dark:text-slate-100">
                          {(emp.full_name || "U").slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <span className="absolute -bottom-0.5 -right-0.5">
                        <PresenceDot status={emp.presence_status} />
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-slate-800 dark:text-slate-100 truncate">
                        {emp.full_name}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {emp.employee_code} • {PRESENCE_META[emp.presence_status]?.label || "Available"}
                        {emp.presence_note ? ` — ${emp.presence_note}` : ""}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right Conversation Canvas */}
        <div
          className={`${
            mobileShowThread && selectedRoom ? "flex" : "hidden lg:flex"
          } flex-col min-h-0 relative`}
          onDragOver={(e) => {
            e.preventDefault();
            if (selectedRoom) setDraggingOver(true);
          }}
          onDragLeave={() => setDraggingOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDraggingOver(false);
            const f = e.dataTransfer?.files?.[0];
            if (f) setPendingFile(f);
          }}
        >
          {draggingOver && (
            <div className="absolute inset-0 z-30 bg-brand-600/20 backdrop-blur-sm border-2 border-dashed border-brand-500 rounded-2xl flex items-center justify-center pointer-events-none">
              <div className="px-6 py-4 rounded-2xl bg-white dark:bg-slate-900 shadow-xl font-extrabold text-sm text-brand-700 dark:text-indigo-300">
                Drop file here to share (up to 10 MB)
              </div>
            </div>
          )}

          {!selectedRoom ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-8 text-center">
              <MessageSquare className="w-12 h-12 mb-3 opacity-35" />
              <div className="font-extrabold text-base text-slate-700 dark:text-slate-200">
                GramBasket Teams Messaging
              </div>
              <p className="text-xs mt-1 max-w-sm">
                Pick a conversation or teammate on the left for instant 2-way WebSocket chat, replies, reactions, file sharing, and voice/video calls.
              </p>
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <div className="px-3 sm:px-4 py-3 border-b border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between gap-2 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileShowThread(false)}
                    className="lg:hidden p-1.5 rounded-xl glass-option text-slate-700 dark:text-slate-200"
                    title="Back to chats"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="relative shrink-0">
                    {otherDmMember?.avatar_url ? (
                      <img
                        src={otherDmMember.avatar_url}
                        alt={otherDmMember.full_name}
                        className="w-9 h-9 rounded-xl object-cover"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-xl bg-brand-600 text-white font-extrabold flex items-center justify-center">
                        {selectedRoom.room_type === "group" ? (
                          <Users className="w-4 h-4" />
                        ) : (
                          (selectedRoom.display_name || "DM").slice(0, 2).toUpperCase()
                        )}
                      </div>
                    )}
                    {otherDmMember && (
                      <span className="absolute -bottom-0.5 -right-0.5">
                        <PresenceDot status={otherDmMember.presence_status} />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="font-extrabold text-sm text-slate-900 dark:text-white truncate">
                      {selectedRoom.display_name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {typingUser ? (
                        <span className="text-emerald-600 font-bold">{typingUser} is typing...</span>
                      ) : selectedRoom.room_type === "group" ? (
                        `${(selectedRoom.members || []).length} members`
                      ) : (
                        `${otherDmMember?.position_label || "Teammate"} • ${
                          PRESENCE_META[otherDmMember?.presence_status]?.label || "Available"
                        }`
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {selectedRoom.room_type === "group" && (
                    <>
                      <button
                        type="button"
                        onClick={() => setGroupInfoOpen((v) => !v)}
                        className="p-2 sm:px-2.5 sm:py-1.5 rounded-xl glass-option font-bold inline-flex items-center gap-1"
                        title="Group Members"
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{(selectedRoom.members || []).length}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddMembersOpen(true)}
                        className="p-2 sm:px-2.5 sm:py-1.5 rounded-xl glass-option font-bold inline-flex items-center gap-1"
                        title="Add Members"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Add</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onStartCall?.({
                        room_id: selectedRoom.id,
                        call_type: "audio",
                        title: selectedRoom.display_name,
                      })
                    }
                    className="px-2.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 shadow-sm"
                    title="Voice Call (Audio Only)"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Voice</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onStartCall?.({
                        room_id: selectedRoom.id,
                        call_type: "video",
                        title: selectedRoom.display_name,
                      })
                    }
                    className="px-2.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold inline-flex items-center gap-1.5 shadow-sm"
                    title="Video Call & Screen Share"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Video</span>
                  </button>
                </div>
              </div>

              {groupInfoOpen && selectedRoom.room_type === "group" && (
                <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-700 flex flex-wrap gap-1.5 shrink-0">
                  {(selectedRoom.members || []).map((mem) => (
                    <span
                      key={mem.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold"
                    >
                      <PresenceDot status={mem.presence_status} size="w-2 h-2" />
                      {mem.full_name}
                    </span>
                  ))}
                </div>
              )}

              {/* Message Feed */}
              <div
                ref={scrollAreaRef}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
                  setShowScrollBottom(distFromBottom > 180);
                }}
                className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-2.5 bg-slate-50/40 dark:bg-slate-950/30"
              >
                {loadingMsgs ? (
                  <div className="text-center py-12 text-slate-400">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto" />
                  </div>
                ) : messages.length === 0 ? (
                  <div className="text-center py-14 text-slate-400 space-y-2">
                    <MessageSquare className="w-10 h-10 mx-auto opacity-30" />
                    <div className="font-bold text-slate-600 dark:text-slate-300">
                      Start the conversation
                    </div>
                    <p className="text-[11px]">
                      Messages, replies, screenshots, and files sync instantly via WebSocket.
                    </p>
                  </div>
                ) : (
                  messages.map((m, idx) => {
                    const isMe = m.sender === profile?.id;
                    const prev = messages[idx - 1];
                    if (m.message_type !== "system" && m.message_type !== "call_event" && !m.body?.trim() && !m.attachment_name) {
                      return null;
                    }
                    const showDivider =
                      !prev ||
                      new Date(prev.created_at).toDateString() !==
                        new Date(m.created_at).toDateString();
                    const groupedWithPrev =
                      prev &&
                      !showDivider &&
                      prev.sender === m.sender &&
                      prev.message_type !== "system" &&
                      m.message_type !== "system" &&
                      new Date(m.created_at) - new Date(prev.created_at) < 4 * 60 * 1000;

                    if (m.message_type === "system" || m.message_type === "call_event") {
                      const cleanSystemText = (m.body || "").replace(/\s*\([a-f0-9-]{8,24}\)\.?/gi, "");
                      return (
                        <React.Fragment key={m.id}>
                          {showDivider && (
                            <div className="flex items-center justify-center my-3">
                              <span className="px-3 py-0.5 rounded-full bg-slate-200/70 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                                {formatDayDivider(m.created_at)}
                              </span>
                            </div>
                          )}
                          <div className="text-center py-1">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-200/60 dark:bg-slate-800/80 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                              {m.message_type === "call_event" &&
                                (cleanSystemText.toLowerCase().includes("video") ? (
                                  <Video className="w-3 h-3 text-indigo-500" />
                                ) : (
                                  <Phone className="w-3 h-3 text-emerald-500" />
                                ))}
                              {cleanSystemText}
                            </span>
                          </div>
                        </React.Fragment>
                      );
                    }

                    const msgReactions = reactionsMap[m.id] || {};
                    const hasReactions = Object.keys(msgReactions).length > 0;

                    return (
                      <React.Fragment key={m.id}>
                        {showDivider && (
                          <div className="flex items-center justify-center my-3">
                            <span className="px-3 py-0.5 rounded-full bg-slate-200/70 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                              {formatDayDivider(m.created_at)}
                            </span>
                          </div>
                        )}
                        <div
                          className={`group flex gap-2 ${isMe ? "justify-end" : "justify-start"} ${
                            groupedWithPrev ? "mt-0.5" : "mt-2.5"
                          }`}
                        >
                          {!isMe && (
                            <div className="w-7 shrink-0">
                              {!groupedWithPrev &&
                                (m.sender_avatar_url ? (
                                  <img
                                    src={m.sender_avatar_url}
                                    alt={m.sender_name}
                                    className="w-7 h-7 rounded-lg object-cover mt-1"
                                  />
                                ) : (
                                  <div className="w-7 h-7 rounded-lg bg-indigo-100 text-brand-700 font-extrabold text-[10px] flex items-center justify-center mt-1">
                                    {(m.sender_name || "U").slice(0, 2).toUpperCase()}
                                  </div>
                                ))}
                            </div>
                          )}

                          <div
                            className={`flex flex-col ${isMe ? "items-end" : "items-start"} max-w-[88%] sm:max-w-[78%] lg:max-w-[72%]`}
                          >
                            {!groupedWithPrev && !isMe && (
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 font-bold mb-0.5 px-1 flex items-center gap-1.5">
                                <span>{m.sender_name || "Staff"}</span>
                                {m.sender_position && (
                                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                    {m.sender_position}
                                  </span>
                                )}
                              </div>
                            )}

                            <div className="relative flex items-end gap-1.5">
                              {isMe && (
                                <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition flex items-center gap-0.5 mb-1">
                                  <button
                                    type="button"
                                    onClick={() => setReactMenuMsgId(reactMenuMsgId === m.id ? null : m.id)}
                                    className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500"
                                    title="React"
                                  >
                                    <Smile className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReplyingTo(m);
                                      composerRef.current?.focus();
                                    }}
                                    className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500"
                                    title="Reply"
                                  >
                                    <Reply className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}

                              <div
                                className={`rounded-2xl px-3.5 py-2.5 shadow-sm space-y-1.5 ${
                                  isMe
                                    ? "bg-brand-600 text-white rounded-br-sm"
                                    : "bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-bl-sm"
                                }`}
                              >
                                {m.reply_preview && (
                                  <div
                                    className={`px-2.5 py-1.5 rounded-lg border-l-2 text-[11px] ${
                                      isMe
                                        ? "bg-white/15 border-white/70 text-indigo-50"
                                        : "bg-slate-100 dark:bg-slate-900/70 border-brand-500 text-slate-600 dark:text-slate-300"
                                    }`}
                                  >
                                    <div className="font-bold text-[10px]">
                                      {m.reply_preview.sender_name}
                                    </div>
                                    <div className="truncate max-w-[240px]">
                                      {m.reply_preview.body ||
                                        `📎 ${m.reply_preview.attachment_name}`}
                                    </div>
                                  </div>
                                )}

                                {m.body && (
                                  <div className="whitespace-pre-wrap break-words leading-relaxed text-[13px]">
                                    {m.body}
                                  </div>
                                )}

                                {m.attachment_name && (
                                  <InlineAttachmentPreview
                                    msg={m}
                                    token={token}
                                    isMe={isMe}
                                    onDownload={handleDownloadAttachment}
                                    onPreviewImage={setLightboxImg}
                                  />
                                )}

                                <div
                                  className={`flex items-center justify-end gap-1 text-[9px] pt-0.5 ${
                                    isMe ? "text-indigo-100/85" : "text-slate-400"
                                  }`}
                                >
                                  <span>
                                    {new Date(m.created_at).toLocaleTimeString("en-IN", {
                                      hour: "2-digit",
                                      minute: "2-digit",
                                      hour12: true,
                                    })}
                                  </span>
                                  {isMe && <CheckCheck className="w-3 h-3 text-emerald-300" />}
                                </div>
                              </div>

                              {!isMe && (
                                <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition flex items-center gap-0.5 mb-1">
                                  <button
                                    type="button"
                                    onClick={() => setReactMenuMsgId(reactMenuMsgId === m.id ? null : m.id)}
                                    className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500"
                                    title="React"
                                  >
                                    <Smile className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReplyingTo(m);
                                      composerRef.current?.focus();
                                    }}
                                    className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500"
                                    title="Reply"
                                  >
                                    <Reply className="w-3.5 h-3.5" />
                                  </button>
                                  {m.body && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard?.writeText?.(m.body);
                                        setCopiedMsgId(m.id);
                                        setTimeout(() => setCopiedMsgId(null), 1500);
                                      }}
                                      className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500"
                                      title="Copy"
                                    >
                                      {copiedMsgId === m.id ? (
                                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                                      ) : (
                                        <Copy className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>

                            {reactMenuMsgId === m.id && (
                              <div className="mt-1 px-2 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-lg flex items-center gap-1 z-20">
                                {["👍", "❤️", "😂", "🎉", "🙏", "🔥"].map((emo) => (
                                  <button
                                    key={emo}
                                    type="button"
                                    onClick={() => handleReact(m.id, emo)}
                                    className="hover:scale-125 transition text-sm px-1"
                                  >
                                    {emo}
                                  </button>
                                ))}
                              </div>
                            )}

                            {hasReactions && (
                              <div className="flex flex-wrap gap-1 mt-1 px-1">
                                {Object.entries(msgReactions).map(([emo, users]) => (
                                  <button
                                    key={emo}
                                    type="button"
                                    onClick={() => handleReact(m.id, emo)}
                                    title={users.join(", ")}
                                    className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold shadow-sm hover:border-brand-400"
                                  >
                                    {emo} {users.length}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </React.Fragment>
                    );
                  })
                )}

                {typingUser && (
                  <div className="flex items-center gap-2 text-[11px] text-emerald-600 font-bold pl-2">
                    <span className="inline-flex gap-1 items-center px-3 py-1.5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce" />
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce [animation-delay:0.15s]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce [animation-delay:0.3s]" />
                      <span className="ml-1 text-slate-600 dark:text-slate-300">
                        {typingUser} is typing...
                      </span>
                    </span>
                  </div>
                )}
                <div ref={bottomRef} />
              </div>

              {showScrollBottom && (
                <button
                  type="button"
                  onClick={() => scrollToBottom("smooth")}
                  className="absolute right-5 bottom-24 z-20 p-2.5 rounded-full bg-slate-900 text-white shadow-lg hover:bg-brand-600 transition"
                  title="Jump to latest"
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
              )}

              {/* Teams-Style Composer Bar */}
              <div className="p-2.5 sm:p-3 border-t border-slate-200/70 dark:border-slate-700/60 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md space-y-2 shrink-0 relative">
                {replyingTo && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-indigo-50/90 dark:bg-indigo-950/60 border-l-4 border-brand-600">
                    <div className="min-w-0">
                      <div className="text-[10px] font-extrabold text-brand-700 dark:text-indigo-300">
                        Replying to {replyingTo.sender_name || "Staff"}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                        {replyingTo.body || `📎 ${replyingTo.attachment_name}`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyingTo(null)}
                      className="p-1 text-slate-500 hover:text-slate-800"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {pendingFile && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {pendingPreviewUrl ? (
                        <img
                          src={pendingPreviewUrl}
                          alt="preview"
                          className="w-10 h-10 rounded-lg object-cover shrink-0"
                        />
                      ) : (
                        <FileText className="w-5 h-5 text-brand-600 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="font-bold truncate">{pendingFile.name}</div>
                        <div className="text-[10px] text-slate-500">
                          {Math.max(1, Math.round(pendingFile.size / 1024))} KB
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingFile(null);
                        if (fileInputRef.current) fileInputRef.current.value = "";
                      }}
                      className="p-1 text-slate-500 hover:text-rose-600"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {emojiOpen && (
                  <div className="p-2 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl flex flex-wrap gap-1.5 max-w-xs">
                    {QUICK_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => {
                          setBodyText((t) => `${t}${em}`);
                          composerRef.current?.focus();
                        }}
                        className="text-lg p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex items-end gap-1.5 sm:gap-2 bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-2xl px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-brand-500 focus-within:bg-white dark:focus-within:bg-slate-900 transition">
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    onChange={(e) => setPendingFile(e.target.files?.[0] || null)}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="p-2 rounded-xl text-slate-500 hover:text-brand-600 hover:bg-slate-200/70 dark:hover:bg-slate-700 shrink-0"
                    title="Attach file or image (Max 10 MB)"
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmojiOpen((v) => !v)}
                    className="p-2 rounded-xl text-slate-500 hover:text-amber-500 hover:bg-slate-200/70 dark:hover:bg-slate-700 shrink-0"
                    title="Insert emoji"
                  >
                    <Smile className="w-4 h-4" />
                  </button>
                  <textarea
                    ref={composerRef}
                    rows={1}
                    value={bodyText}
                    onChange={(e) => handleTypingChange(e.target.value)}
                    onKeyDown={handleComposerKeyDown}
                    onPaste={handlePaste}
                    placeholder="Type a message (Enter to send, Shift+Enter for new line)..."
                    className="flex-1 py-2 px-1.5 bg-transparent resize-none outline-none text-[13px] max-h-28 text-slate-900 dark:text-white placeholder:text-slate-400"
                  />
                  <button
                    type="button"
                    onClick={submitMessage}
                    disabled={sending || (!bodyText.trim() && !pendingFile)}
                    className="p-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-40 text-white font-bold shrink-0 shadow-sm transition"
                    title="Send Message"
                  >
                    {sending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Image Lightbox */}
      {lightboxImg && (
        <div
          onClick={() => setLightboxImg(null)}
          className="fixed inset-0 z-[70] bg-slate-950/90 backdrop-blur-sm p-4 flex flex-col items-center justify-center gap-3"
        >
          <img
            src={lightboxImg.url}
            alt={lightboxImg.name}
            className="max-h-[82vh] max-w-[92vw] rounded-2xl object-contain shadow-2xl"
          />
          <div className="text-white font-bold text-xs">{lightboxImg.name}</div>
        </div>
      )}

      {/* Create Group Modal */}
      {groupModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm p-4 flex items-center justify-center">
          <form
            onSubmit={handleCreateGroup}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                Create Team Group Chat
              </h3>
              <button type="button" onClick={() => setGroupModalOpen(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              required
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Group name (e.g. Ops Morning Shift)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <input
              value={groupDesc}
              onChange={(e) => setGroupDesc(e.target.value)}
              placeholder="Description (optional)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <div>
              <div className="font-bold text-[11px] mb-1.5 text-slate-500">Select Members</div>
              <div className="max-h-48 overflow-y-auto space-y-1 border border-slate-200 dark:border-slate-700 rounded-xl p-2">
                {directory.map((emp) => {
                  const checked = selectedMemberIds.includes(emp.id);
                  return (
                    <label
                      key={emp.id}
                      className="flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <span className="font-semibold">
                        {emp.full_name} ({emp.employee_code})
                      </span>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedMemberIds((prev) =>
                            checked ? prev.filter((id) => id !== emp.id) : [...prev, emp.id]
                          )
                        }
                      />
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setGroupModalOpen(false)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingGroup}
                className="px-4 py-2 rounded-xl bg-brand-600 text-white font-bold"
              >
                {creatingGroup ? "Creating..." : "Create Group"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Members Modal */}
      {addMembersOpen && selectedRoom && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm p-4 flex items-center justify-center">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm">
                Add Members to {selectedRoom.display_name}
              </h3>
              <button type="button" onClick={() => setAddMembersOpen(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-52 overflow-y-auto space-y-1 border border-slate-200 dark:border-slate-700 rounded-xl p-2">
              {directory
                .filter((d) => !(selectedRoom.members || []).some((m) => m.id === d.id))
                .map((emp) => {
                  const checked = extraMemberIds.includes(emp.id);
                  return (
                    <label
                      key={emp.id}
                      className="flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <span className="font-semibold">
                        {emp.full_name} ({emp.employee_code})
                      </span>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setExtraMemberIds((prev) =>
                            checked ? prev.filter((id) => id !== emp.id) : [...prev, emp.id]
                          )
                        }
                      />
                    </label>
                  );
                })}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddMembersOpen(false)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddMembers}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-brand-600 text-white font-bold"
              >
                <Check className="w-3.5 h-3.5" /> Add Selected
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

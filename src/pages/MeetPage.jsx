import React, { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Check,
  ChevronDown,
  Copy,
  Headphones,
  Link2,
  Loader2,
  Lock,
  Mic,
  MicOff,
  MoreVertical,
  Phone,
  Plus,
  RefreshCw,
  Shield,
  Sparkles,
  Users,
  Video,
  VideoOff,
  Volume2,
  X,
} from "lucide-react";
import {
  actOnCallSession,
  fetchActiveCalls,
  fetchChatDirectory,
} from "../services/api";
import { setCallPrewarmedStream } from "../components/CallOverlay";
import { buildMeetShareUrl } from "../utils/env";
import { testSpeakerOutput } from "../utils/sound";
import { PRESENCE_META, PresenceDot } from "./ChatPage";

export default function MeetPage({
  token,
  initialJoinCode = "",
  lastWsEvent = null,
  onStartCall,
  onJoinCall,
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [directory, setDirectory] = useState([]);
  const [calls, setCalls] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [title, setTitle] = useState("Team Sync Meeting");
  const [callType, setCallType] = useState("video");
  const [loading, setLoading] = useState(true);
  const [joinInput, setJoinInput] = useState("");
  const [err, setErr] = useState("");
  const [copiedCallId, setCopiedCallId] = useState("");

  // Google Meet "Ready to join?" Pre-Join Lobby State
  const [lobbyTarget, setLobbyTarget] = useState(null); // { mode: "create" | "join", call?: ..., payload?: ... }
  const [lobbyMicOn, setLobbyMicOn] = useState(true);
  const [lobbyCamOn, setLobbyCamOn] = useState(true);
  const [lobbyEffect, setLobbyEffect] = useState("none");
  const [lobbyDevices, setLobbyDevices] = useState({ mics: [], speakers: [], cams: [] });
  const [lobbyMicId, setLobbyMicId] = useState("");
  const [lobbySpeakerId, setLobbySpeakerId] = useState("");
  const [lobbyCamId, setLobbyCamId] = useState("");
  const [lobbyMicLevel, setLobbyMicLevel] = useState(0);
  const [showOtherWays, setShowOtherWays] = useState(false);
  const [lobbyDevMenu, setLobbyDevMenu] = useState(false);

  const lobbyVideoRef = useRef(null);
  const lobbyStreamRef = useRef(null);
  const handedOffRef = useRef(false);

  const load = async () => {
    setLoading(true);
    try {
      const [dir, activeCalls] = await Promise.all([
        fetchChatDirectory(token),
        fetchActiveCalls(token),
      ]);
      setDirectory(dir);
      setCalls(activeCalls);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [token]);

  useEffect(() => {
    const ev = lastWsEvent?.event || "";
    if (ev.startsWith("call.")) {
      fetchActiveCalls(token).then(setCalls).catch(() => {});
    }
  }, [lastWsEvent]);

  // Support both `/meet/xxx-yyyy-zzz` and `/meet?join=xxx-yyyy-zzz`
  const deepCode = (initialJoinCode || searchParams.get("join") || "").trim();
  useEffect(() => {
    if (!deepCode) return;
    actOnCallSession(token, deepCode, "inspect")
      .then((callObj) => {
        setLobbyCamOn(callObj.call_type === "video");
        setLobbyTarget({ mode: "join", call: callObj });
      })
      .catch((e) => setErr(e.message || "Meeting link is invalid or ended."));
  }, [deepCode]);

  // Pre-warm Lobby MediaStream & Audio Level detector (seamless handoff to CallOverlay = 0ms hardware lag!)
  useEffect(() => {
    if (!lobbyTarget) {
      if (lobbyStreamRef.current && !handedOffRef.current) {
        lobbyStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      lobbyStreamRef.current = null;
      handedOffRef.current = false;
      setLobbyMicLevel(0);
      return undefined;
    }

    handedOffRef.current = false;
    let cancelled = false;
    let ctx = null;
    let levelTimer = null;
    const targetType =
      lobbyTarget.mode === "join"
        ? lobbyTarget.call?.call_type
        : lobbyTarget.payload?.call_type || callType;
    const wantVideo = targetType === "video";

    (async () => {
      try {
        if (lobbyStreamRef.current) {
          lobbyStreamRef.current.getTracks().forEach((t) => t.stop());
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: lobbyMicId ? { deviceId: { exact: lobbyMicId } } : true,
          video: wantVideo
            ? lobbyCamId
              ? { deviceId: { exact: lobbyCamId }, width: { ideal: 960 }, height: { ideal: 540 } }
              : { width: { ideal: 960 }, height: { ideal: 540 } }
            : false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.getAudioTracks().forEach((t) => {
          t.enabled = lobbyMicOn;
        });
        stream.getVideoTracks().forEach((t) => {
          t.enabled = lobbyCamOn;
        });
        lobbyStreamRef.current = stream;
        if (lobbyVideoRef.current && wantVideo) {
          lobbyVideoRef.current.srcObject = stream;
        }
        const devs = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        setLobbyDevices({
          mics: devs.filter((d) => d.kind === "audioinput"),
          speakers: devs.filter((d) => d.kind === "audiooutput"),
          cams: devs.filter((d) => d.kind === "videoinput"),
        });

        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx && stream.getAudioTracks().length > 0) {
          ctx = new Ctx();
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);
          const buf = new Uint8Array(analyser.frequencyBinCount);
          levelTimer = setInterval(() => {
            analyser.getByteFrequencyData(buf);
            let sum = 0;
            for (let i = 0; i < buf.length; i += 1) sum += buf[i];
            setLobbyMicLevel(Math.min(100, Math.round((sum / buf.length) * 2.1)));
          }, 120);
        }
      } catch {
        setErr("Could not access Microphone or Camera in lobby.");
      }
    })();

    return () => {
      cancelled = true;
      if (levelTimer) clearInterval(levelTimer);
      if (ctx) ctx.close().catch(() => {});
      if (lobbyStreamRef.current && !handedOffRef.current) {
        lobbyStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [lobbyTarget, lobbyMicId, lobbyCamId]);

  useEffect(() => {
    lobbyStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = lobbyMicOn;
    });
  }, [lobbyMicOn]);

  useEffect(() => {
    lobbyStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = lobbyCamOn;
    });
  }, [lobbyCamOn]);

  const handleOpenCreateLobby = (e) => {
    e.preventDefault();
    setErr("");
    setLobbyCamOn(callType === "video");
    setLobbyTarget({
      mode: "create",
      payload: {
        participant_ids: selectedIds,
        call_type: callType,
        is_group: true,
        title: title.trim() || "Team Sync Meeting",
      },
    });
  };

  const handleJoinByCode = async (e) => {
    e.preventDefault();
    setErr("");
    let raw = joinInput.trim();
    if (!raw) return;
    if (raw.includes("/meet/")) {
      raw = raw.split("/meet/").pop().split("?")[0].replace(/\/+$/, "");
    } else if (raw.includes("join=")) {
      try {
        const u = new URL(raw.startsWith("http") ? raw : `https://x.local/${raw}`);
        raw = u.searchParams.get("join") || raw;
      } catch {
        raw = raw.split("join=").pop() || raw;
      }
    }
    try {
      const callObj = await actOnCallSession(token, raw, "inspect");
      setLobbyCamOn(callObj.call_type === "video");
      setLobbyTarget({ mode: "join", call: callObj });
    } catch (e2) {
      setErr(e2.message || "Meeting code or link not found.");
    }
  };

  const handleConfirmLobbyJoin = async () => {
    if (!lobbyTarget) return;
    if (lobbyStreamRef.current) {
      handedOffRef.current = true;
      setCallPrewarmedStream(lobbyStreamRef.current);
    }
    const opts = {
      _initialMicOn: lobbyMicOn,
      _initialCamOn: lobbyCamOn,
      _initialMicId: lobbyMicId,
      _initialCamId: lobbyCamId,
      _initialSpeakerId: lobbySpeakerId,
      _initialEffect: lobbyEffect,
    };
    const tgt = lobbyTarget;
    setLobbyTarget(null);
    if (searchParams.get("join")) {
      searchParams.delete("join");
      setSearchParams(searchParams, { replace: true });
    }

    if (tgt.mode === "create") {
      await onStartCall?.({ ...tgt.payload, ...opts });
      load();
    } else if (tgt.call) {
      try {
        const joined = await actOnCallSession(token, tgt.call.call_id, "join");
        onJoinCall?.({ ...(joined || tgt.call), ...opts });
      } catch (e2) {
        setErr(e2.message || "Could not join meeting.");
      }
    }
  };

  const getMeetLink = (callId) => buildMeetShareUrl(callId);

  const copyMeetingLink = (callId) => {
    navigator.clipboard?.writeText?.(getMeetLink(callId));
    setCopiedCallId(callId);
    setTimeout(() => setCopiedCallId(""), 1800);
  };

  const lobbyType =
    lobbyTarget?.mode === "join"
      ? lobbyTarget.call?.call_type
      : lobbyTarget?.payload?.call_type || callType;
  const lobbyActiveCount = lobbyTarget?.call?.active_participant_ids?.length || 0;

  return (
    <div className="space-y-5 text-xs">
      {err && (
        <div className="px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold flex items-center justify-between gap-2">
          <span>{err}</span>
          <button type="button" onClick={() => setErr("")}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header + Google Meet Code/Link Join */}
      <div className="glass-surface rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand-600 text-white flex items-center justify-center shadow-sm shrink-0">
            <Video className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              GramBasket Meet &amp; Voice Calls
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Employee Code links (<span className="font-mono font-bold">GBT1001-4829KMP</span>), Pre-Join Lobby, Live Voice Wave &amp; Screen Share.
            </p>
          </div>
        </div>

        <form onSubmit={handleJoinByCode} className="flex items-center gap-2 w-full lg:w-auto">
          <div className="relative flex-1 lg:w-64">
            <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={joinInput}
              onChange={(e) => setJoinInput(e.target.value)}
              placeholder="Enter code (GBT1001-4829KMP) or link..."
              className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-900/70 outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
          <div className="rounded-xl px-3 py-2 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-2">
            {callType === "video" ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                <span><strong>Video Call Link:</strong> Reusable — teammates can rejoin via the same code/link even if ended.</span>
              </>
            ) : (
              <>
                <Shield className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span><strong>Voice Call Link:</strong> Single-session — link expires permanently once Host ends call for everyone.</span>
              </>
            )}
          </div>

          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shrink-0"
          >
            Join Lobby
          </button>
        </form>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <form onSubmit={handleOpenCreateLobby} className="glass-surface rounded-2xl p-5 space-y-4">
          <h3 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Plus className="w-4 h-4 text-brand-600" /> Start Meeting or Voice Call
          </h3>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                Meeting Title
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/60"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                Call Mode
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCallType("video")}
                  className={`py-2 px-2.5 rounded-xl border font-bold flex items-center justify-center gap-1.5 transition ${
                    callType === "video"
                      ? "bg-brand-600 border-brand-600 text-white"
                      : "bg-white/70 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <Video className="w-3.5 h-3.5" /> Video
                </button>
                <button
                  type="button"
                  onClick={() => setCallType("audio")}
                  className={`py-2 px-2.5 rounded-xl border font-bold flex items-center justify-center gap-1.5 transition ${
                    callType === "audio"
                      ? "bg-emerald-600 border-emerald-600 text-white"
                      : "bg-white/70 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <Phone className="w-3.5 h-3.5" /> Voice Only
                </button>
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-bold text-slate-600 dark:text-slate-300">
                Invite Teammates ({selectedIds.length} selected)
              </span>
              <button
                type="button"
                onClick={() =>
                  setSelectedIds(
                    selectedIds.length === directory.length ? [] : directory.map((d) => d.id)
                  )
                }
                className="text-[11px] font-bold text-brand-600 hover:underline"
              >
                {selectedIds.length === directory.length ? "Clear All" : "Invite Everyone"}
              </button>
            </div>
            <div className="max-h-56 overflow-y-auto space-y-1 border border-slate-200 dark:border-slate-700 rounded-xl p-2">
              {directory.map((emp) => {
                const checked = selectedIds.includes(emp.id);
                return (
                  <label
                    key={emp.id}
                    className="flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <PresenceDot status={emp.presence_status} />
                      <span className="font-bold truncate">{emp.full_name}</span>
                      <span className="text-[10px] text-slate-400">
                        ({emp.employee_code} • {PRESENCE_META[emp.presence_status]?.label || "Available"})
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedIds((prev) =>
                          checked ? prev.filter((id) => id !== emp.id) : [...prev, emp.id]
                        )
                      }
                    />
                  </label>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl px-3 py-2 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-2">
            {callType === "video" ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                <span><strong>Video Call Link:</strong> Reusable — teammates can rejoin via the same code/link even if ended.</span>
              </>
            ) : (
              <>
                <Shield className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span><strong>Voice Call Link:</strong> Single-session — link expires permanently once Host ends call for everyone.</span>
              </>
            )}
          </div>

          <button
            type="submit"
            className={`w-full py-2.5 rounded-xl text-white font-bold flex items-center justify-center gap-2 ${
              callType === "audio"
                ? "bg-emerald-600 hover:bg-emerald-700"
                : "bg-brand-600 hover:bg-brand-700"
            }`}
          >
            {callType === "video" ? <Video className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
            Continue to {callType === "video" ? "Meet Lobby" : "Voice Lobby"}
          </button>
        </form>

        <div className="glass-surface rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-600" /> Active Meetings &amp; Calls
            </h3>
            <button type="button" onClick={load} className="text-brand-600 font-bold hover:underline">
              Refresh
            </button>
          </div>
          {loading ? (
            <div className="py-10 text-center text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin mx-auto" />
            </div>
          ) : calls.length === 0 ? (
            <div className="py-12 text-center text-slate-400">
              No active calls right now. Start one on the left or enter a Meet code above!
            </div>
          ) : (
            <div className="space-y-2.5">
              {calls.map((c) => (
                <div
                  key={c.call_id}
                  className="glass-option rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <div className="font-extrabold text-slate-900 dark:text-white truncate">
                      {c.title}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      <span className="font-mono font-bold text-brand-700 dark:text-indigo-300">
                        {c.call_id}
                      </span>{" "}
                      • Host: {c.initiator_name} • {c.call_type === "audio" ? "Voice" : "Video"} •{" "}
                      {(c.active_participant_ids || []).length} active
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => copyMeetingLink(c.call_id)}
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Copy Join Link"
                    >
                      {copiedCallId === c.call_id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLobbyCamOn(c.call_type === "video");
                        setLobbyTarget({ mode: "join", call: c });
                      }}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                    >
                      Join
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Google Meet "Ready to join?" Lobby (Matching Uploaded Reference Layout) */}
      {lobbyTarget && (
        <div className="fixed inset-0 z-[55] bg-white/95 dark:bg-slate-950/95 backdrop-blur-md p-4 sm:p-8 overflow-y-auto flex items-center justify-center">
          <div className="w-full max-w-4xl grid lg:grid-cols-[1.25fr_0.9fr] gap-8 items-center my-auto relative">
            <button
              type="button"
              onClick={() => setLobbyTarget(null)}
              className="absolute -top-2 right-0 p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
              title="Close Lobby"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Left Video / Audio Preview Card */}
            <div className="relative aspect-video rounded-2xl bg-[#202124] overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-center">
              {lobbyType === "video" ? (
                <>
                  <video
                    ref={lobbyVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`w-full h-full object-cover ${
                      lobbyCamOn ? "" : "opacity-0"
                    } ${lobbyEffect === "blur" ? "blur-[2px]" : ""}`}
                  />
                  {!lobbyCamOn && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-300 text-sm font-semibold">
                      Camera is off
                    </div>
                  )}
                </>
              ) : (
                <div className="flex flex-col items-center gap-3 text-center p-6">
                  <div className="w-20 h-20 rounded-full bg-emerald-600/20 border-2 border-emerald-400 flex items-center justify-center">
                    <Phone className="w-9 h-9 text-emerald-400" />
                  </div>
                  <div className="text-sm font-bold text-white">Voice Call Ready</div>
                  <div className="text-xs text-slate-400">Microphone &amp; Speaker check ready</div>
                </div>
              )}

              {/* Top-Right Three Dots Device Toggle */}
              <button
                type="button"
                onClick={() => setLobbyDevMenu((v) => !v)}
                className="absolute top-3 right-3 p-2 rounded-full bg-black/45 hover:bg-black/70 text-white"
                title="Audio & Video Devices"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {/* Floating Circular Bottom Controls matching Screenshot 3 */}
              <div className="absolute bottom-4 inset-x-0 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setLobbyMicOn((v) => !v)}
                  className={`w-12 h-12 rounded-full border flex items-center justify-center transition shadow-lg ${
                    lobbyMicOn
                      ? "bg-[#3c4043] border-white/20 text-white hover:bg-[#4b4f54]"
                      : "bg-[#ea4335] border-rose-400 text-white"
                  }`}
                  title={lobbyMicOn ? "Turn off microphone" : "Turn on microphone"}
                >
                  {lobbyMicOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
                </button>

                {lobbyType === "video" && (
                  <>
                    <button
                      type="button"
                      onClick={() => setLobbyCamOn((v) => !v)}
                      className={`w-12 h-12 rounded-full border flex items-center justify-center transition shadow-lg ${
                        lobbyCamOn
                          ? "bg-[#3c4043] border-white/20 text-white hover:bg-[#4b4f54]"
                          : "bg-[#ea4335] border-rose-400 text-white"
                      }`}
                      title={lobbyCamOn ? "Turn off camera" : "Turn on camera"}
                    >
                      {lobbyCamOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setLobbyEffect((e) => (e === "blur" ? "none" : "blur"))}
                      className={`w-12 h-12 rounded-full border flex items-center justify-center transition shadow-lg ${
                        lobbyEffect === "blur"
                          ? "bg-indigo-600 border-indigo-400 text-white"
                          : "bg-[#3c4043] border-white/20 text-white hover:bg-[#4b4f54]"
                      }`}
                      title="Blur background"
                    >
                      <Sparkles className="w-5 h-5" />
                    </button>
                  </>
                )}
              </div>

              {/* Mic live bar indicator in bottom-left */}
              <div className="absolute bottom-4 left-4 w-16 h-1.5 rounded-full bg-black/50 overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-all duration-100"
                  style={{ width: `${lobbyMicOn ? lobbyMicLevel : 0}%` }}
                />
              </div>
            </div>

            {/* Right Column: "Ready to join?" + "Join now" + "Other ways to join" */}
            <div className="flex flex-col items-center text-center space-y-4">
              {lobbyTarget.call?.call_id && (
                <span className="px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-brand-700 dark:text-indigo-300 font-mono font-bold text-xs">
                  {lobbyTarget.call.call_id}
                </span>
              )}
              <h2 className="text-2xl sm:text-3xl font-normal text-slate-900 dark:text-white tracking-tight">
                Ready to join?
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lobbyTarget.mode === "create"
                  ? `${lobbyTarget.payload?.title} • Starts immediately`
                  : lobbyActiveCount > 0
                  ? `${lobbyActiveCount} teammate(s) currently in this call`
                  : "No one else is here yet"}
              </p>

              {lobbyTarget.call?.is_locked && (
                <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" /> Meeting locked by host
                </div>
              )}

              <button
                type="button"
                onClick={handleConfirmLobbyJoin}
                className="w-full max-w-[230px] py-3 px-6 rounded-full bg-[#1a73e8] hover:bg-[#1557b0] text-white font-bold text-sm shadow-lg transition"
              >
                {lobbyTarget.mode === "join" ? "Join now" : "Start & Join now"}
              </button>

              <button
                type="button"
                onClick={() => setShowOtherWays((v) => !v)}
                className="px-5 py-2 rounded-full border border-slate-300 dark:border-slate-700 text-brand-600 dark:text-indigo-300 font-bold text-xs inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-900"
              >
                Other ways to join &amp; Devices
                <ChevronDown className={`w-3.5 h-3.5 transition ${showOtherWays || lobbyDevMenu ? "rotate-180" : ""}`} />
              </button>

              {(showOtherWays || lobbyDevMenu) && (
                <div className="w-full text-left p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
                  <div>
                    <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                      <Mic className="w-3 h-3 inline mr-1" /> Microphone
                    </label>
                    <select
                      value={lobbyMicId}
                      onChange={(e) => setLobbyMicId(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    >
                      <option value="">System Default Mic</option>
                      {lobbyDevices.mics.map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || `Mic ${d.deviceId.slice(0, 6)}`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                      <Headphones className="w-3 h-3 inline mr-1" /> Headphones / Speaker
                    </label>
                    <div className="flex gap-1.5">
                      <select
                        value={lobbySpeakerId}
                        onChange={(e) => setLobbySpeakerId(e.target.value)}
                        className="flex-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                      >
                        <option value="">System Default Speaker</option>
                        {lobbyDevices.speakers.map((d) => (
                          <option key={d.deviceId} value={d.deviceId}>
                            {d.label || `Speaker ${d.deviceId.slice(0, 6)}`}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => testSpeakerOutput(lobbySpeakerId)}
                        className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold"
                        title="Test Speaker"
                      >
                        <Volume2 className="w-3.5 h-3.5 text-emerald-600" />
                      </button>
                    </div>
                  </div>

                  {lobbyType === "video" && (
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                        <Video className="w-3 h-3 inline mr-1" /> Camera
                      </label>
                      <select
                        value={lobbyCamId}
                        onChange={(e) => setLobbyCamId(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                      >
                        <option value="">System Default Camera</option>
                        {lobbyDevices.cams.map((d) => (
                          <option key={d.deviceId} value={d.deviceId}>
                            {d.label || `Camera ${d.deviceId.slice(0, 6)}`}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {lobbyTarget.call?.call_id && (
                    <button
                      type="button"
                      onClick={() => copyMeetingLink(lobbyTarget.call.call_id)}
                      className="w-full py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold flex items-center justify-center gap-1.5"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedCallId === lobbyTarget.call.call_id
                        ? "Joining Info Copied!"
                        : `Copy Joining Link (${lobbyTarget.call.call_id})`}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

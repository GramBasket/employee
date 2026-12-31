import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Award,
  BellRing,
  Captions,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crown,
  ExternalLink,
  Flame,
  Hand,
  Headphones,
  Heart,
  Link2,
  Lock,
  Maximize,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  MoreVertical,
  Pause,
  Phone,
  PhoneOff,
  Pin,
  Play,
  Send,
  Settings,
  Shield,
  Smile,
  Sparkles,
  ThumbsUp,
  Unlock,
  UserMinus,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Volume2,
  X,
} from "lucide-react";
import {
  actOnCallSession,
  fetchCallIceServers,
  fetchChatDirectory,
  fetchChatMessages,
  markChatRoomRead,
  sendChatMessage,
} from "../services/api";
import { buildMeetShareUrl } from "../utils/env";
import { isNativeAndroidApp } from "../utils/platform";
import {
  startIncomingCallRingtone,
  startOutgoingRingbackTone,
  stopIncomingCallRingtone,
  stopOutgoingRingbackTone,
  testSpeakerOutput,
} from "../utils/sound";

let handoffStream = null;
export function setCallPrewarmedStream(stream) {
  handoffStream = stream || null;
}
export function consumeCallPrewarmedStream() {
  const s = handoffStream;
  handoffStream = null;
  return s;
}

const RTC_CONFIG = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" },
  ],
  iceCandidatePoolSize: 8,
  bundlePolicy: "max-bundle",
  rtcpMuxPolicy: "require",
};

const MAX_FULL_MESH_VIDEO_PEERS = 8;
const TILES_PER_PAGE = 9;
const REACTION_ITEMS = [
  { id: "thumbs_up", label: "Approve", Icon: ThumbsUp, cls: "text-sky-400" },
  { id: "heart", label: "Support", Icon: Heart, cls: "text-rose-400" },
  { id: "award", label: "Great Work", Icon: Award, cls: "text-amber-400" },
  { id: "spark", label: "Insightful", Icon: Sparkles, cls: "text-indigo-400" },
  { id: "agree", label: "Confirmed", Icon: CheckCircle2, cls: "text-emerald-400" },
  { id: "focus", label: "Highlight", Icon: Flame, cls: "text-orange-400" },
];

function ReactionGlyph({ code, className = "w-4 h-4" }) {
  const found = REACTION_ITEMS.find((r) => r.id === code || r.label === code);
  if (found) {
    const Icon = found.Icon;
    return <Icon className={`${className} ${found.cls}`} />;
  }
  return <Sparkles className={`${className} text-indigo-300`} />;
}

const BG_EFFECTS = [
  { id: "none", label: "None" },
  { id: "blur", label: "Blur background" },
  { id: "strong_blur", label: "Studio Heavy Blur" },
  { id: "indigo_studio", label: "Indigo Office Frame" },
  { id: "grambasket_frame", label: "GramBasket Backdrop" },
];

function getAdaptiveVideoConstraints(peerCount, camId = "") {
  const highRes = peerCount <= 4;
  return {
    ...(camId ? { deviceId: { exact: camId } } : {}),
    width: highRes ? { ideal: 1280, max: 1280 } : { ideal: 640, max: 854 },
    height: highRes ? { ideal: 720, max: 720 } : { ideal: 360, max: 480 },
    frameRate: { ideal: highRes ? 24 : 18, max: 30 },
  };
}

function buildAudioConstraints(micId = "") {
  return {
    ...(micId ? { deviceId: { exact: micId } } : {}),
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
    latency: { ideal: 0.01 },
    channelCount: { ideal: 1 },
  };
}

function getVideoSender(pc) {
  if (!pc) return null;
  const senders = pc.getSenders();
  const byTrack = senders.find((s) => s.track?.kind === "video");
  if (byTrack) return byTrack;
  const transceiver = (pc.getTransceivers?.() || []).find(
    (tr) => tr.receiver?.track?.kind === "video" || tr.sender?.track?.kind === "video"
  );
  return transceiver?.sender || null;
}

function useAudioLevel(stream, enabled = true) {
  const [level, setLevel] = useState(0);
  useEffect(() => {
    if (!enabled || !stream || typeof window === "undefined") {
      setLevel(0);
      return undefined;
    }
    if (stream.getAudioTracks().length === 0) {
      setLevel(0);
      return undefined;
    }
    let ctx = null;
    let timer = null;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return undefined;
      ctx = new Ctx();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      timer = setInterval(() => {
        analyser.getByteFrequencyData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i += 1) sum += buf[i];
        setLevel(Math.min(100, Math.round((sum / buf.length) * 2.1)));
      }, 110);
    } catch {
      // ignore AudioContext restriction
    }
    return () => {
      if (timer) clearInterval(timer);
      if (ctx) ctx.close().catch(() => {});
    };
  }, [stream, enabled]);
  return level;
}

function ParticipantAvatar({ avatarUrl = "", name = "GB", sizeCls = "w-20 h-20 text-2xl", speaking = false }) {
  const [imgErr, setImgErr] = useState(false);
  const initials = name.replace(/^You\s*\(/, "").trim().slice(0, 2).toUpperCase() || "GB";
  return (
    <div className="relative inline-flex items-center justify-center">
      {speaking && (
        <>
          <span className="speaking-wave-ring absolute -inset-2 rounded-full border-2 border-emerald-400/80 pointer-events-none" />
          <span className="speaking-wave-ring-delay absolute -inset-3.5 rounded-full border-2 border-teal-400/55 pointer-events-none" />
        </>
      )}
      {avatarUrl && !imgErr ? (
        <img
          src={avatarUrl}
          alt={name}
          onError={() => setImgErr(true)}
          className={`${sizeCls} rounded-full avatar-hq shadow-lg border-2 relative z-10 ${
            speaking ? "border-emerald-400 scale-[1.03]" : "border-white/25"
          } transition-transform duration-150`}
        />
      ) : (
        <div
          className={`${sizeCls} rounded-full flex items-center justify-center font-extrabold text-white shadow-lg relative z-10 transition-transform duration-150 ${
            speaking
              ? "bg-gradient-to-br from-emerald-500 to-teal-600 scale-[1.03] ring-2 ring-emerald-300"
              : "bg-gradient-to-br from-brand-600 to-indigo-700"
          }`}
        >
          {initials}
        </div>
      )}
    </div>
  );
}

function SpeakingEqualizer({ active }) {
  return (
    <span className="inline-flex items-end gap-0.5 h-3.5" aria-hidden="true">
      <span
        className={`w-1 rounded-full transition-all duration-150 ${
          active ? "h-3 bg-emerald-400 animate-pulse" : "h-1 bg-slate-500/60"
        }`}
      />
      <span
        className={`w-1 rounded-full transition-all duration-150 ${
          active ? "h-3.5 bg-emerald-300 animate-bounce" : "h-1.5 bg-slate-500/60"
        }`}
      />
      <span
        className={`w-1 rounded-full transition-all duration-150 ${
          active ? "h-2.5 bg-emerald-400 animate-pulse" : "h-1 bg-slate-500/60"
        }`}
      />
    </span>
  );
}

function RemoteAudioSink({ stream, speakerId, muted, trackVer = 0 }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !stream) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    el.muted = Boolean(muted);
    if (!muted) {
      el.play?.().catch(() => {});
    }
    if (speakerId && typeof el.setSinkId === "function") {
      el.setSinkId(speakerId).catch(() => {});
    }
  }, [stream, speakerId, muted, trackVer]);
  return <audio ref={ref} autoPlay playsInline muted={muted} className="hidden" />;
}

function VoiceParticipantCard({
  stream,
  trackVer = 0,
  label,
  employeeCode = "",
  positionLabel = "",
  avatarUrl = "",
  muted = false,
  peerMicOff = false,
  handRaised = false,
  isPresenting = false,
  isHost = false,
  compact = false,
  speakerId = "",
  holdActive = false,
  canModerate = false,
  onMutePeer,
  onLowerHand,
  onRemovePeer,
}) {
  const level = useAudioLevel(stream, !peerMicOff);
  const speaking = !peerMicOff && level > 12;

  return (
    <div
      className={`relative rounded-2xl bg-slate-900/95 border transition-all duration-200 flex flex-col justify-between overflow-hidden ${
        compact ? "p-3 min-h-[148px]" : "p-4 sm:p-5 min-h-[215px]"
      } ${
        speaking
          ? "border-emerald-400 ring-2 ring-emerald-500/40 shadow-xl shadow-emerald-950/50"
          : isPresenting
          ? "border-indigo-400 ring-2 ring-indigo-500/35"
          : "border-slate-700/80"
      }`}
    >
      {!muted && stream && (
        <RemoteAudioSink stream={stream} speakerId={speakerId} muted={holdActive} trackVer={trackVer} />
      )}

      {/* Top Row: Top-Left Host/Presenting + Top-Right Raise Hand */}
      <div className="flex items-start justify-between gap-2 z-10 min-h-[24px]">
        <div className="flex items-center gap-1.5 flex-wrap">
          {isHost && (
            <span className="px-2 py-0.5 rounded-full bg-indigo-500/25 border border-indigo-400/40 text-[10px] font-bold text-indigo-200 inline-flex items-center gap-1">
              <Crown className="w-3 h-3 text-amber-300" /> Host
            </span>
          )}
          {isPresenting && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-600/85 text-white text-[10px] font-bold inline-flex items-center gap-1">
              <MonitorUp className="w-3 h-3" /> Presenting
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {handRaised && (
            <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 font-extrabold text-[10px] inline-flex items-center gap-1 shadow">
              <Hand className="w-3 h-3" /> Hand Raised
            </span>
          )}
        </div>
      </div>

      {/* Middle: Profile Pic with Animated Speaking Wave Ring */}
      <div className="flex flex-col items-center justify-center my-2 z-10">
        <ParticipantAvatar
          avatarUrl={avatarUrl}
          name={label}
          sizeCls={compact ? "w-14 h-14 text-base" : "w-20 h-20 text-2xl"}
          speaking={speaking}
        />
        <div className="mt-2 text-[10px] font-semibold text-slate-400 flex items-center gap-1.5">
          <SpeakingEqualizer active={speaking} />
          <span className={speaking ? "text-emerald-300 font-bold" : ""}>
            {peerMicOff ? "Muted" : speaking ? "Speaking" : stream ? "Live Audio" : "Connected"}
          </span>
        </div>
      </div>

      {/* Bottom Row: Left = Name / ID / Designation, Right = Mic & Host Actions */}
      <div className="flex items-end justify-between gap-2 pt-2 border-t border-white/10 z-10">
        <div className="min-w-0 text-left">
          <div className="font-extrabold text-xs sm:text-sm text-white truncate">{label}</div>
          <div className="text-[10px] text-slate-300 font-semibold truncate">
            {employeeCode ? <span className="font-mono text-indigo-300">{employeeCode}</span> : null}
            {employeeCode && positionLabel ? " • " : ""}
            {positionLabel || "Team Member"}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {canModerate && !muted && (
            <>
              <button
                type="button"
                onClick={onMutePeer}
                className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-200"
                title="Mute participant"
              >
                Mute
              </button>
              {handRaised && onLowerHand && (
                <button
                  type="button"
                  onClick={onLowerHand}
                  className="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 text-[10px] font-bold text-amber-200"
                  title="Lower hand"
                >
                  Lower
                </button>
              )}
              <button
                type="button"
                onClick={onRemovePeer}
                className="px-2 py-1 rounded-lg bg-rose-900/70 hover:bg-rose-700 text-[10px] font-bold text-rose-100"
                title="Remove from call"
              >
                Remove
              </button>
            </>
          )}
          <span
            className={`w-7 h-7 rounded-full flex items-center justify-center border ${
              peerMicOff
                ? "bg-rose-600/90 border-rose-400/50 text-white"
                : speaking
                ? "bg-emerald-500 border-emerald-300 text-white"
                : "bg-slate-800 border-white/15 text-slate-200"
            }`}
            title={peerMicOff ? "Microphone Muted" : "Microphone Active"}
          >
            {peerMicOff ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          </span>
        </div>
      </div>
    </div>
  );
}

function VideoTile({
  stream,
  trackVer = 0,
  label,
  employeeCode = "",
  positionLabel = "",
  avatarUrl = "",
  muted = false,
  pinned = false,
  featured = false,
  isPresenting = false,
  compact = false,
  handRaised = false,
  peerMicOff = false,
  peerCamOff = false,
  isHost = false,
  speakerId = "",
  effectMode = "none",
  isLocal = false,
  onPin,
}) {
  const ref = useRef(null);
  const level = useAudioLevel(stream, !peerMicOff);
  const speaking = !peerMicOff && level > 12;

  useEffect(() => {
    const el = ref.current;
    if (!el || !stream) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    el.muted = Boolean(muted);
    el.play?.().catch(() => {});
    if (!muted && speakerId && typeof el.setSinkId === "function") {
      el.setSinkId(speakerId).catch(() => {});
    }
  }, [stream, speakerId, muted, trackVer]);

  const hasLiveVideo =
    stream &&
    stream.getVideoTracks().some((t) => t.readyState === "live" && t.enabled) &&
    (!peerCamOff || isPresenting);

  return (
    <div
      className={`relative rounded-2xl overflow-hidden bg-slate-900 border transition-all duration-200 ${
        speaking
          ? "border-emerald-400 ring-2 ring-emerald-500/40"
          : pinned || isPresenting
          ? "border-indigo-400 ring-2 ring-indigo-500/40"
          : "border-slate-700/90"
      } ${
        featured
          ? "w-full h-full min-h-[280px] sm:min-h-[420px]"
          : compact
          ? "w-full aspect-video min-h-[140px]"
          : "aspect-video min-h-[200px]"
      } flex items-center justify-center group`}
    >
      {stream && (
        <video
          ref={ref}
          autoPlay
          playsInline
          muted={muted}
          className={`w-full h-full ${isPresenting ? "object-contain bg-black" : "object-cover"} ${
            hasLiveVideo ? "" : "opacity-0 absolute"
          } ${
            !isPresenting && isLocal && effectMode === "indigo_studio"
              ? "ring-8 ring-indigo-500/40"
              : !isPresenting && isLocal && effectMode === "grambasket_frame"
              ? "ring-8 ring-emerald-500/40"
              : ""
          }`}
        />
      )}
      {!hasLiveVideo && (
        <div className="flex flex-col items-center justify-center gap-2 z-10 px-3 text-center">
          <ParticipantAvatar
            avatarUrl={avatarUrl}
            name={label}
            sizeCls={compact ? "w-12 h-12 text-sm" : "w-16 h-16 sm:w-20 sm:h-20 text-xl"}
            speaking={speaking}
          />
          <span className="text-[10px] text-slate-400 font-semibold">
            {speaking ? "Speaking" : stream ? "Camera Off" : "Waiting"}
          </span>
        </div>
      )}

      {/* Top-Left: Host / Presenting badge */}
      <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 z-10">
        {isHost && !isPresenting && (
          <span className="px-2 py-0.5 rounded-full bg-slate-950/75 border border-indigo-400/40 text-indigo-200 text-[10px] font-bold inline-flex items-center gap-1">
            <Crown className="w-3 h-3 text-amber-300" /> Host
          </span>
        )}
        {isPresenting && (
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-600/95 text-white font-extrabold text-[10px] inline-flex items-center gap-1 shadow">
            <MonitorUp className="w-3 h-3" /> Screen Share
          </span>
        )}
      </div>

      {/* Top-Right: Raise Hand + Pin */}
      <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 z-10">
        {handRaised && (
          <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 font-extrabold text-[10px] inline-flex items-center gap-1 shadow">
            <Hand className="w-3 h-3" /> Raised
          </span>
        )}
        {onPin && (
          <button
            type="button"
            onClick={onPin}
            className="p-1.5 rounded-lg bg-slate-950/75 text-white opacity-90 hover:opacity-100"
            title={pinned ? "Unpin Spotlight" : "Pin to Spotlight"}
          >
            <Pin className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Bottom Bar: Left = Name, Employee ID & Designation | Right = Mic Status */}
      <div className="absolute bottom-2 left-2 right-2 flex items-end justify-between gap-2 pointer-events-none z-10">
        <div className="px-2.5 py-1.5 rounded-xl bg-slate-950/80 backdrop-blur-sm text-white max-w-[78%] border border-white/10">
          <div className="text-[11px] font-extrabold flex items-center gap-1.5 truncate">
            {avatarUrl && hasLiveVideo && !isPresenting && (
              <img src={avatarUrl} alt="" className="w-4 h-4 rounded-full avatar-hq shrink-0" />
            )}
            <span className="truncate">{label}</span>
          </div>
          {!compact && (employeeCode || positionLabel) && (
            <div className="text-[9px] text-indigo-200/95 font-semibold truncate">
              {employeeCode ? <span className="font-mono text-emerald-300">{employeeCode}</span> : null}
              {employeeCode && positionLabel ? " • " : ""}
              {positionLabel}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!peerMicOff && (
            <span className="px-2 py-1.5 rounded-xl bg-slate-950/80 backdrop-blur-sm flex items-center border border-white/10">
              <SpeakingEqualizer active={speaking} />
            </span>
          )}
          <span
            className={`w-7 h-7 rounded-xl flex items-center justify-center border shadow ${
              peerMicOff
                ? "bg-rose-600/95 border-rose-400/50 text-white"
                : speaking
                ? "bg-emerald-600 border-emerald-300 text-white"
                : "bg-slate-950/80 border-white/15 text-white"
            }`}
          >
            {peerMicOff ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function CallOverlay({
  token,
  profile,
  activeCall,
  incomingCall,
  wsClient,
  lastWsEvent,
  standalone = false,
  onClearIncoming,
  onAcceptIncoming,
  onCallEnded,
}) {
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [onHold, setOnHold] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(false);
  const [captionText, setCaptionText] = useState("");
  const [bgEffect, setBgEffect] = useState("none");
  const [minimized, setMinimized] = useState(false);
  const [pinnedId, setPinnedId] = useState(null);
  const [pipSwapped, setPipSwapped] = useState(false);
  const [dockPopover, setDockPopover] = useState(""); // "" | "mic" | "cam" | "reactions" | "more"
  const [sidePanel, setSidePanel] = useState(""); // "" | "chat" | "people" | "effects" | "devices"
  const [inCallMsgs, setInCallMsgs] = useState([]);
  const [inCallDraft, setInCallDraft] = useState("");
  const [sendingChat, setSendingChat] = useState(false);
  const [unreadInCallChat, setUnreadInCallChat] = useState(0);
  const [floatingReactions, setFloatingReactions] = useState([]);
  const [remotePeers, setRemotePeers] = useState({});
  const [rosterMap, setRosterMap] = useState({});
  const [invitedList, setInvitedList] = useState([]);
  const [directory, setDirectory] = useState([]);
  const [inviteSearch, setInviteSearch] = useState("");
  const [invitingIds, setInvitingIds] = useState({});
  const [localStreamState, setLocalStreamState] = useState(null);
  const [callErr, setCallErr] = useState("");
  const [hostNotice, setHostNotice] = useState("");
  const [roomLocked, setRoomLocked] = useState(Boolean(activeCall?.is_locked));
  const [devices, setDevices] = useState({ mics: [], speakers: [], cams: [] });
  const [selectedMic, setSelectedMic] = useState("");
  const [selectedSpeaker, setSelectedSpeaker] = useState("");
  const [selectedCam, setSelectedCam] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);
  const [callElapsedSecs, setCallElapsedSecs] = useState(0);
  const [gridPage, setGridPage] = useState(0);
  const [peopleSearch, setPeopleSearch] = useState("");
  const [incMicOn, setIncMicOn] = useState(true);
  const [incCamOn, setIncCamOn] = useState(true);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [currentHostId, setCurrentHostId] = useState(activeCall?.initiator || null);

  const rawCamStreamRef = useRef(null);
  const localStreamRef = useRef(null);
  const canvasStopRef = useRef(null);
  const screenStreamRef = useRef(null);
  const screenSharingRef = useRef(false);
  const screenSendersRef = useRef({});
  const remoteScreenMetaRef = useRef({});
  const peersRef = useRef({});
  const pendingIceRef = useRef({});
  const makingOfferRef = useRef({});
  const localReadyRef = useRef(false);
  const iceServersRef = useRef(RTC_CONFIG.iceServers);
  const recognitionRef = useRef(null);
  const chatScrollRef = useRef(null);

  const myId = profile?.id;
  const isVoiceOnly = activeCall?.call_type === "audio";
  const isHost = Boolean(activeCall && myId && (currentHostId || activeCall.initiator) === myId);
  const localAudioLevel = useAudioLevel(localStreamState, micOn);

  useEffect(() => {
    setCurrentHostId(activeCall?.initiator || null);
  }, [activeCall?.call_id, activeCall?.initiator]);

  useEffect(() => {
    if (incomingCall) {
      setIncMicOn(true);
      setIncCamOn(incomingCall.call_type === "video");
    }
  }, [incomingCall?.call_id]);

  const refreshDevices = async () => {
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      setDevices({
        mics: list.filter((d) => d.kind === "audioinput"),
        speakers: list.filter((d) => d.kind === "audiooutput"),
        cams: list.filter((d) => d.kind === "videoinput"),
      });
    } catch {
      // ignore
    }
  };

  const stopCanvasProcessor = () => {
    if (canvasStopRef.current) {
      canvasStopRef.current();
      canvasStopRef.current = null;
    }
  };

  const cleanupMedia = () => {
    stopOutgoingRingbackTone();
    stopCanvasProcessor();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    Object.values(peersRef.current).forEach((pc) => {
      try {
        pc.close();
      } catch {}
    });
    peersRef.current = {};
    pendingIceRef.current = {};
    makingOfferRef.current = {};
    screenSendersRef.current = {};
    remoteScreenMetaRef.current = {};
    screenSharingRef.current = false;
    localReadyRef.current = false;
    setRemotePeers({});
    setRosterMap({});
    setInvitedList([]);
    setLeaveConfirmOpen(false);
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (rawCamStreamRef.current) {
      rawCamStreamRef.current.getTracks().forEach((t) => t.stop());
      rawCamStreamRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    setLocalStreamState(null);
    setScreenSharing(false);
    setHandRaised(false);
    setCaptionsOn(false);
    setCaptionText("");
    setBgEffect("none");
    setOnHold(false);
    setPinnedId(null);
    setPipSwapped(false);
    setInCallMsgs([]);
    setUnreadInCallChat(0);
    setSidePanel("");
    setDockPopover("");
    setHostNotice("");
  };

  const ingestCallRoster = (callObj) => {
    if (!callObj) return;
    if (Array.isArray(callObj.active_roster) || Array.isArray(callObj.invited_roster)) {
      setRosterMap((prev) => {
        const next = { ...prev };
        (callObj.invited_roster || []).forEach((p) => {
          if (p?.id) next[p.id] = { ...(next[p.id] || {}), ...p };
        });
        (callObj.active_roster || []).forEach((p) => {
          if (p?.id) next[p.id] = { ...(next[p.id] || {}), ...p };
        });
        return next;
      });
    }
    if (Array.isArray(callObj.invited_roster)) {
      setInvitedList(callObj.invited_roster);
    }
  };

  useEffect(() => {
    if (!activeCall) {
      setCallElapsedSecs(0);
      stopOutgoingRingbackTone();
      return undefined;
    }
    setRoomLocked(Boolean(activeCall.is_locked));
    ingestCallRoster(activeCall);
    fetchChatDirectory(token).then(setDirectory).catch(() => {});
    if (activeCall.room) {
      wsClient?.send?.({ type: "room.subscribe", room_id: activeCall.room });
      fetchChatMessages(token, activeCall.room)
        .then((list) => {
          setInCallMsgs(
            list.slice(-80).map((m) => ({
              id: m.id,
              sender: m.sender === myId ? "You" : m.sender_name || "Teammate",
              senderPosition: m.sender_position || "",
              text: m.body || (m.attachment_name ? `Attached: ${m.attachment_name}` : ""),
              ts: new Date(m.created_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
            }))
          );
        })
        .catch(() => {});
    }
    const t = setInterval(() => setCallElapsedSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [activeCall?.call_id]);

  // Pleasant caller ringback tone while waiting for the first participant to answer
  const connectedPeerCount = Object.keys(remotePeers).length;
  useEffect(() => {
    const activeRosterOthers = (activeCall?.active_participant_ids || []).filter((id) => id !== myId).length;
    if (activeCall && isHost && connectedPeerCount === 0 && activeRosterOthers === 0) {
      startOutgoingRingbackTone();
    } else {
      stopOutgoingRingbackTone();
    }
    return () => stopOutgoingRingbackTone();
  }, [activeCall?.call_id, isHost, connectedPeerCount, (activeCall?.active_participant_ids || []).length]);

  // Separate loud ringtone for Incoming Voice vs Video calls
  useEffect(() => {
    if (incomingCall && !activeCall) {
      startIncomingCallRingtone(
        incomingCall.call_type === "audio" ? "audio" : "video",
        selectedSpeaker
      );
    } else {
      stopIncomingCallRingtone();
    }
    return () => stopIncomingCallRingtone();
  }, [incomingCall?.call_id, activeCall?.call_id]);

  useEffect(() => {
    if (sidePanel === "chat") {
      setUnreadInCallChat(0);
      if (activeCall?.room) {
        markChatRoomRead(token, activeCall.room);
      }
      setTimeout(() => {
        if (chatScrollRef.current) {
          chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
        }
      }, 50);
    }
  }, [sidePanel, inCallMsgs.length]);

  // Real-time Web Speech API Live Captions (CC)
  useEffect(() => {
    if (!captionsOn || !activeCall) {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
        recognitionRef.current = null;
      }
      return undefined;
    }
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setCaptionText("Live Captions require Chromium speech support.");
      return undefined;
    }
    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-IN";
    rec.onresult = (event) => {
      const res = event.results[event.results.length - 1];
      const txt = res?.[0]?.transcript?.trim();
      if (txt) {
        setCaptionText(`${profile?.full_name || "You"}: ${txt}`);
        wsClient?.send?.({
          type: "webrtc.media_state",
          call_id: activeCall.call_id,
          media_state: { caption: txt },
        });
      }
    };
    rec.onerror = () => {};
    try {
      rec.start();
      recognitionRef.current = rec;
    } catch {}
    return () => {
      try {
        rec.stop();
      } catch {}
    };
  }, [captionsOn, activeCall?.call_id]);

  const broadcastMediaState = (extra = {}) => {
    if (!activeCall?.call_id) return;
    wsClient?.send?.({
      type: "webrtc.media_state",
      call_id: activeCall.call_id,
      media_state: { micOn, camOn: !isVoiceOnly && camOn, handRaised, screenSharing, ...extra },
    });
  };

  const replaceOutgoingVideoTrack = (newTrack) => {
    Object.values(peersRef.current).forEach((pc) => {
      const sender = getVideoSender(pc);
      if (sender) {
        sender.replaceTrack(newTrack || null).catch(() => {});
      } else if (newTrack && localStreamRef.current) {
        pc.addTrack(newTrack, localStreamRef.current);
      }
    });
  };

  const applyBackgroundEffect = async (effectId) => {
    setBgEffect(effectId);
    if (isVoiceOnly || screenSharing || !camOn) return;
    stopCanvasProcessor();

    const baseStream = rawCamStreamRef.current || localStreamRef.current;
    const rawVideoTrack = baseStream?.getVideoTracks()?.[0];
    if (!rawVideoTrack) return;

    if (effectId === "none") {
      if (localStreamRef.current) {
        const audioTracks = localStreamRef.current.getAudioTracks();
        const restored = new MediaStream([...audioTracks, rawVideoTrack]);
        localStreamRef.current = restored;
        setLocalStreamState(restored);
        replaceOutgoingVideoTrack(rawVideoTrack);
      }
      return;
    }

    const vid = document.createElement("video");
    vid.srcObject = new MediaStream([rawVideoTrack]);
    vid.muted = true;
    vid.playsInline = true;
    await vid.play().catch(() => {});

    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext("2d");
    let stopped = false;

    const renderFrame = () => {
      if (stopped) return;
      ctx.save();
      if (effectId === "blur" || effectId === "strong_blur") {
        ctx.filter = effectId === "strong_blur" ? "blur(12px)" : "blur(6px)";
        ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
        ctx.filter = "none";
        ctx.beginPath();
        ctx.ellipse(canvas.width / 2, canvas.height * 0.56, 175, 165, 0, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
      } else {
        ctx.fillStyle = effectId === "grambasket_frame" ? "#064e3b" : "#1e1b4b";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(vid, 18, 18, canvas.width - 36, canvas.height - 36);
        if (effectId === "grambasket_frame") {
          ctx.fillStyle = "rgba(255,255,255,0.85)";
          ctx.font = "bold 14px sans-serif";
          ctx.fillText("GramBasket Workplace", 28, canvas.height - 26);
        }
      }
      ctx.restore();
      requestAnimationFrame(renderFrame);
    };
    requestAnimationFrame(renderFrame);

    const processedStream = canvas.captureStream(20);
    const procTrack = processedStream.getVideoTracks()[0];
    canvasStopRef.current = () => {
      stopped = true;
      procTrack?.stop();
      vid.srcObject = null;
    };

    const audioTracks = localStreamRef.current?.getAudioTracks() || [];
    const nextStream = new MediaStream([...audioTracks, procTrack]);
    localStreamRef.current = nextStream;
    setLocalStreamState(nextStream);
    replaceOutgoingVideoTrack(procTrack);
  };

  const ensureLocalMedia = async (wantVideo, micId = "", camId = "", initialMic = true, initialCam = true) => {
    const prewarmed = consumeCallPrewarmedStream();
    if (prewarmed) {
      rawCamStreamRef.current = prewarmed;
      localStreamRef.current = prewarmed;
      prewarmed.getAudioTracks().forEach((t) => {
        t.enabled = initialMic;
      });
      if (!wantVideo || !initialCam) {
        // Release hardware camera immediately if joining with camera off
        prewarmed.getVideoTracks().forEach((t) => {
          t.stop();
          prewarmed.removeTrack(t);
        });
      }
      setLocalStreamState(prewarmed);
      setMicOn(initialMic);
      setCamOn(Boolean(wantVideo && initialCam && prewarmed.getVideoTracks().length > 0));
      refreshDevices();
      return prewarmed;
    }

    if (localStreamRef.current && !micId && !camId) return localStreamRef.current;
    const activeCount = (activeCall?.active_participant_ids || []).length || 1;
    try {
      const acquireCam = Boolean(wantVideo && initialCam);
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: buildAudioConstraints(micId),
        video: acquireCam ? getAdaptiveVideoConstraints(activeCount, camId) : false,
      });
      stream.getAudioTracks().forEach((t) => {
        t.enabled = initialMic;
      });
      rawCamStreamRef.current = stream;
      localStreamRef.current = stream;
      setLocalStreamState(stream);
      setMicOn(initialMic);
      setCamOn(Boolean(acquireCam && stream.getVideoTracks().length > 0));
      refreshDevices();
      return stream;
    } catch {
      try {
        const audioOnly = await navigator.mediaDevices.getUserMedia({
          audio: buildAudioConstraints(micId),
          video: false,
        });
        audioOnly.getAudioTracks().forEach((t) => {
          t.enabled = initialMic;
        });
        rawCamStreamRef.current = audioOnly;
        localStreamRef.current = audioOnly;
        setLocalStreamState(audioOnly);
        setMicOn(initialMic);
        setCamOn(false);
        refreshDevices();
        return audioOnly;
      } catch {
        setCallErr("Microphone/Camera access denied or unavailable.");
        return null;
      }
    }
  };

  const flushPendingIce = async (peerId, pc) => {
    const queue = pendingIceRef.current[peerId];
    if (!queue || queue.length === 0) return;
    pendingIceRef.current[peerId] = [];
    for (const cand of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {}
    }
  };

  const sendOfferToPeer = async (peerId, peerName = `Member #${peerId}`) => {
    const pc = await getOrCreatePeer(peerId, peerName);
    if (!pc || makingOfferRef.current[peerId]) return;
    if (pc.signalingState !== "stable") return;
    try {
      makingOfferRef.current[peerId] = true;
      const offer = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      });
      if (pc.signalingState !== "stable") return;
      await pc.setLocalDescription(offer);
      wsClient?.send?.({
        type: "webrtc.offer",
        call_id: activeCall?.call_id,
        target_employee_id: peerId,
        sdp: pc.localDescription,
      });
    } catch {
      // ignore transient negotiation error
    } finally {
      makingOfferRef.current[peerId] = false;
    }
  };

  const getOrCreatePeer = async (peerId, peerName = `Member #${peerId}`) => {
    if (peersRef.current[peerId]) return peersRef.current[peerId];
    if (Object.keys(peersRef.current).length >= MAX_FULL_MESH_VIDEO_PEERS) {
      return null;
    }
    const pc = new RTCPeerConnection({
      ...RTC_CONFIG,
      iceServers: iceServersRef.current || RTC_CONFIG.iceServers,
    });
    peersRef.current[peerId] = pc;

    const stream = localStreamRef.current || (await ensureLocalMedia(!isVoiceOnly));
    if (stream) {
      const audioTrack = stream.getAudioTracks()[0];
      const videoTrack = stream.getVideoTracks()[0];
      if (audioTrack) pc.addTrack(audioTrack, stream);
      if (videoTrack) pc.addTrack(videoTrack, stream);
      else if (!isVoiceOnly) {
        // Reserve bidirectional video transceiver even if local camera starts OFF
        pc.addTransceiver("video", { direction: "sendrecv" });
      }
    }
    if (screenSharingRef.current && screenStreamRef.current) {
      const scrTrack = screenStreamRef.current.getVideoTracks()[0];
      if (scrTrack) {
        screenSendersRef.current[peerId] = pc.addTrack(scrTrack, screenStreamRef.current);
      }
    }

    pc.onicecandidate = (evt) => {
      if (evt.candidate && activeCall?.call_id) {
        wsClient?.send?.({
          type: "webrtc.ice",
          call_id: activeCall.call_id,
          target_employee_id: peerId,
          candidate: evt.candidate,
        });
      }
    };

    pc.oniceconnectionstatechange = () => {
      const st = pc.iceConnectionState;
      if (st === "failed" || st === "disconnected") {
        try {
          pc.restartIce?.();
        } catch {}
      }
    };

    pc.ontrack = (evt) => {
      const incoming = evt.streams?.[0] || new MediaStream([evt.track]);
      const bumpPeer = () => {
        const sMeta = remoteScreenMetaRef.current[peerId] || {};
        const trackIsScreen =
          evt.track?.kind === "video" &&
          ((sMeta.screenTrackId && sMeta.screenTrackId === evt.track.id) ||
            (sMeta.screenStreamId && incoming.id === sMeta.screenStreamId) ||
            Boolean(pc._camVideoTrackId && pc._camVideoTrackId !== evt.track.id && sMeta.active));

        if (trackIsScreen) {
          pc._screenStreamObj = incoming;
        } else {
          if (evt.track?.kind === "video") {
            pc._camVideoTrackId = evt.track.id;
          }
          if (!pc._camStreamObj) {
            pc._camStreamObj = new MediaStream();
          }
          incoming.getTracks().forEach((tr) => {
            if (!pc._camStreamObj.getTracks().some((x) => x.id === tr.id)) {
              pc._camStreamObj.addTrack(tr);
            }
          });
        }
        const camClone = pc._camStreamObj ? new MediaStream(pc._camStreamObj.getTracks()) : null;
        const scrClone =
          pc._screenStreamObj && pc._screenStreamObj.getTracks().some((t) => t.readyState === "live")
            ? new MediaStream(pc._screenStreamObj.getTracks())
            : null;
        setRemotePeers((prev) => ({
          ...prev,
          [peerId]: {
            ...(prev[peerId] || {}),
            stream: camClone,
            screenStream: scrClone,
            trackVer: (prev[peerId]?.trackVer || 0) + 1,
            name: prev[peerId]?.name || rosterMap[peerId]?.full_name || peerName,
            micOn: prev[peerId]?.micOn ?? true,
            camOn: prev[peerId]?.camOn ?? true,
            handRaised: prev[peerId]?.handRaised ?? false,
            screenSharing: prev[peerId]?.screenSharing ?? Boolean(scrClone),
          },
        }));
      };
      bumpPeer();
      if (evt.track) {
        evt.track.onunmute = bumpPeer;
        evt.track.onended = () => {
          if (pc._screenStreamObj && evt.streams?.[0]?.id === pc._screenStreamObj.id) {
            pc._screenStreamObj = null;
          }
          bumpPeer();
        };
      }
    };

    return pc;
  };

  useEffect(() => {
    if (!activeCall) {
      cleanupMedia();
      return;
    }
    let mounted = true;
    localReadyRef.current = false;
    const initMic = activeCall._initialMicOn ?? true;
    const initCam = activeCall.call_type === "video" ? (activeCall._initialCamOn ?? true) : false;
    const initMicId = activeCall._initialMicId || "";
    const initCamId = activeCall._initialCamId || "";
    const initSpkId = activeCall._initialSpeakerId || "";
    const initEffect = activeCall._initialEffect || "none";
    if (initMicId) setSelectedMic(initMicId);
    if (initCamId) setSelectedCam(initCamId);
    if (initSpkId) setSelectedSpeaker(initSpkId);

    wsClient?.send?.({ type: "call.subscribe", call_id: activeCall.call_id });

    (async () => {
      const [servers] = await Promise.all([
        fetchCallIceServers(token).catch(() => RTC_CONFIG.iceServers),
        ensureLocalMedia(activeCall.call_type === "video", initMicId, initCamId, initMic, initCam),
      ]);
      if (!mounted) return;
      if (Array.isArray(servers) && servers.length > 0) {
        iceServersRef.current = servers;
      }
      if (initEffect !== "none" && activeCall.call_type === "video" && initCam) {
        await applyBackgroundEffect(initEffect);
      }
      localReadyRef.current = true;
      wsClient?.send?.({ type: "webrtc.ready", call_id: activeCall.call_id });

      const others = (activeCall.active_participant_ids || [])
        .filter((id) => id !== myId)
        .slice(0, MAX_FULL_MESH_VIDEO_PEERS);

      await Promise.all(
        others.map(async (peerId) => {
          if (myId < peerId) {
            await sendOfferToPeer(peerId);
          }
        })
      );
    })();
    return () => {
      mounted = false;
    };
  }, [activeCall?.call_id]);

  const wsCallHandlerRef = useRef(null);
  wsCallHandlerRef.current = (ev) => {
    if (!ev || !activeCall) return;

    if (ev.event === "ws.open") {
      wsClient?.send?.({ type: "call.subscribe", call_id: activeCall.call_id });
      if (activeCall.room) {
        wsClient?.send?.({ type: "room.subscribe", room_id: activeCall.room });
      }
      if (localReadyRef.current) {
        wsClient?.send?.({ type: "webrtc.ready", call_id: activeCall.call_id });
      }
      return;
    }

    // Live Chat Thread sync into In-Call Messages (Point #10)
    if (ev.event === "chat.message" && activeCall.room && ev.room_id === activeCall.room && ev.message) {
      const m = ev.message;
      setInCallMsgs((prev) => {
        if (prev.some((x) => x.id === m.id)) return prev;
        return [
          ...prev.slice(-80),
          {
            id: m.id,
            sender: m.sender === myId ? "You" : m.sender_name || "Teammate",
            senderPosition: m.sender_position || "",
            text: m.body || (m.attachment_name ? `Attached: ${m.attachment_name}` : ""),
            ts: new Date(m.created_at || Date.now()).toLocaleTimeString("en-IN", {
              hour: "2-digit",
              minute: "2-digit",
            }),
          },
        ];
      });
      if (sidePanel !== "chat" && m.sender !== myId) {
        setUnreadInCallChat((c) => c + 1);
      }
      return;
    }

    if (ev.call?.call_id === activeCall.call_id) {
      if (ev.call?.initiator) {
        setCurrentHostId(ev.call.initiator);
      }
      ingestCallRoster(ev.call);
      if (ev.event === "call.removed") {
        cleanupMedia();
        alert(`Removed from call by host (${ev.actor_name || "Host"}).`);
        onCallEnded?.();
        return;
      }
      if (ev.event === "call.lock" || ev.event === "call.unlock") {
        setRoomLocked(Boolean(ev.call?.is_locked));
        setHostNotice(ev.call?.is_locked ? "Meeting locked by Host" : "Meeting unlocked by Host");
        setTimeout(() => setHostNotice(""), 2800);
        return;
      }
      if (ev.event === "call.end" || ev.event === "call.decline") {
        if (!activeCall.is_group || ev.event === "call.end") {
          cleanupMedia();
          onCallEnded?.();
        }
        return;
      }
      if (ev.event === "call.invite" || ev.event === "call.ring") {
        ingestCallRoster(ev.call);
        return;
      }
      if ((ev.event === "call.join" || ev.event === "call.accept") && ev.actor_employee_id !== myId) {
        const peerId = ev.actor_employee_id;
        setRosterMap((prev) => ({
          ...prev,
          [peerId]: prev[peerId] || { id: peerId, full_name: ev.actor_name || `Member #${peerId}` },
        }));
        (async () => {
          await getOrCreatePeer(peerId, ev.actor_name);
          if (myId < peerId) {
            await sendOfferToPeer(peerId, ev.actor_name);
          }
        })();
        return;
      }
      if (ev.event === "call.leave" && ev.actor_employee_id !== myId) {
        const pc = peersRef.current[ev.actor_employee_id];
        if (pc) {
          pc.close();
          delete peersRef.current[ev.actor_employee_id];
        }
        delete pendingIceRef.current[ev.actor_employee_id];
        delete makingOfferRef.current[ev.actor_employee_id];
        setRemotePeers((prev) => {
          const copy = { ...prev };
          delete copy[ev.actor_employee_id];
          return copy;
        });
        return;
      }
    }

    if (ev.call_id !== activeCall.call_id) return;

    if (ev.event === "webrtc.host_command") {
      if (ev.command === "mute_all" || (ev.command === "mute" && ev.target_employee_id === myId)) {
        (localStreamRef.current?.getAudioTracks() || []).forEach((t) => {
          t.enabled = false;
        });
        setMicOn(false);
        broadcastMediaState({ micOn: false });
        setHostNotice(`Host (${ev.host_name || "Host"}) muted your microphone.`);
        setTimeout(() => setHostNotice(""), 3200);
      } else if (ev.command === "lower_hand" && ev.target_employee_id === myId) {
        setHandRaised(false);
        broadcastMediaState({ handRaised: false });
        setHostNotice(`Host (${ev.host_name || "Host"}) lowered your hand.`);
        setTimeout(() => setHostNotice(""), 2600);
      } else if (ev.command === "spotlight") {
        setPinnedId(ev.target_employee_id === myId ? "local" : String(ev.target_employee_id || ""));
      }
      return;
    }

    const fromId = ev.from_employee_id;
    if (!fromId || fromId === myId) return;

    (async () => {
      try {
        if (ev.event === "webrtc.ready") {
          const pc = await getOrCreatePeer(fromId, ev.from_full_name);
          if (pc && (myId < fromId || pc.iceConnectionState === "new")) {
            await sendOfferToPeer(fromId, ev.from_full_name);
          }
          broadcastMediaState({});
        } else if (ev.event === "webrtc.offer" && ev.sdp) {
          const pc = await getOrCreatePeer(fromId, ev.from_full_name);
          if (!pc) return;
          const polite = myId > fromId;
          const offerCollision =
            makingOfferRef.current[fromId] || pc.signalingState !== "stable";
          if (offerCollision) {
            if (!polite) return;
            await pc.setLocalDescription({ type: "rollback" }).catch(() => {});
          }
          await pc.setRemoteDescription(new RTCSessionDescription(ev.sdp));
          await flushPendingIce(fromId, pc);
          const ans = await pc.createAnswer();
          await pc.setLocalDescription(ans);
          wsClient?.send?.({
            type: "webrtc.answer",
            call_id: activeCall.call_id,
            target_employee_id: fromId,
            sdp: pc.localDescription,
          });
        } else if (ev.event === "webrtc.answer" && ev.sdp) {
          const pc = peersRef.current[fromId];
          if (pc && pc.signalingState === "have-local-offer") {
            await pc.setRemoteDescription(new RTCSessionDescription(ev.sdp));
            await flushPendingIce(fromId, pc);
          }
        } else if (ev.event === "webrtc.ice" && ev.candidate) {
          const pc = await getOrCreatePeer(fromId, ev.from_full_name);
          if (pc && pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(ev.candidate));
          } else {
            pendingIceRef.current[fromId] = pendingIceRef.current[fromId] || [];
            pendingIceRef.current[fromId].push(ev.candidate);
          }
        } else if (ev.event === "webrtc.media_state" && ev.media_state) {
          if (ev.media_state.chatMessage && !activeCall.room) {
            setInCallMsgs((prev) => [
              ...prev.slice(-80),
              {
                id: `${Date.now()}-${fromId}`,
                sender: ev.from_full_name || "Teammate",
                text: ev.media_state.chatMessage,
                ts: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
              },
            ]);
          } else if (ev.media_state.reaction) {
            const rid = `${Date.now()}-${Math.random()}`;
            setFloatingReactions((prev) => [
              ...prev.slice(-14),
              { id: rid, emoji: ev.media_state.reaction, sender: ev.from_full_name || "Teammate" },
            ]);
            setTimeout(() => setFloatingReactions((prev) => prev.filter((x) => x.id !== rid)), 2400);
          } else if (ev.media_state.caption && captionsOn) {
            setCaptionText(`${ev.from_full_name || "Teammate"}: ${ev.media_state.caption}`);
          } else {
            if ("screenSharing" in ev.media_state || ev.media_state.screenStreamId || ev.media_state.screenTrackId) {
              remoteScreenMetaRef.current[fromId] = {
                active: Boolean(ev.media_state.screenSharing),
                screenStreamId: ev.media_state.screenStreamId || "",
                screenTrackId: ev.media_state.screenTrackId || "",
              };
            }
            setRemotePeers((prev) => ({
              ...prev,
              [fromId]: {
                ...(prev[fromId] || { name: ev.from_full_name || `Member #${fromId}` }),
                ...ev.media_state,
                ...(ev.media_state.screenSharing === false ? { screenStream: null } : {}),
              },
            }));
          }
        }
      } catch {
        // ignore transient ICE race
      }
    })();
  };

  useEffect(() => {
    if (!activeCall) return undefined;
    if (wsClient?.subscribe) {
      return wsClient.subscribe((ev) => wsCallHandlerRef.current?.(ev));
    }
    if (lastWsEvent) {
      wsCallHandlerRef.current?.(lastWsEvent);
    }
    return undefined;
  }, [wsClient, activeCall?.call_id, lastWsEvent, sidePanel]);

  const toggleMic = () => {
    const tracks = localStreamRef.current?.getAudioTracks() || [];
    const next = !micOn;
    tracks.forEach((t) => {
      t.enabled = next;
    });
    setMicOn(next);
    broadcastMediaState({ micOn: next });
  };

  const toggleHold = () => {
    const next = !onHold;
    setOnHold(next);
    const tracks = localStreamRef.current?.getAudioTracks() || [];
    tracks.forEach((t) => {
      t.enabled = !next && micOn;
    });
    broadcastMediaState({ micOn: next ? false : micOn });
  };

  // Physically stop camera hardware when toggled OFF, and re-acquire clean video track when turned ON!
  const toggleCam = async () => {
    if (isVoiceOnly) return;
    if (camOn) {
      stopCanvasProcessor();
      if (!screenSharing) {
        replaceOutgoingVideoTrack(null);
      }
      rawCamStreamRef.current?.getVideoTracks().forEach((t) => {
        t.stop();
        rawCamStreamRef.current?.removeTrack(t);
      });
      localStreamRef.current?.getVideoTracks().forEach((t) => {
        t.stop();
        localStreamRef.current?.removeTrack(t);
      });
      const audioTracks = localStreamRef.current?.getAudioTracks() || [];
      const audioOnlyStream = new MediaStream(audioTracks);
      localStreamRef.current = audioOnlyStream;
      setLocalStreamState(audioOnlyStream);
      setCamOn(false);
      broadcastMediaState({ camOn: false });
      return;
    }

    try {
      const count = (activeCall?.active_participant_ids || []).length || 1;
      const vidOnly = await navigator.mediaDevices.getUserMedia({
        video: getAdaptiveVideoConstraints(count, selectedCam),
        audio: false,
      });
      const newVideoTrack = vidOnly.getVideoTracks()[0];
      if (!newVideoTrack) return;
      const audioTracks = localStreamRef.current?.getAudioTracks() || [];
      const combined = new MediaStream([...audioTracks, newVideoTrack]);
      rawCamStreamRef.current = combined;
      localStreamRef.current = combined;
      setLocalStreamState(combined);
      setCamOn(true);

      if (!screenSharing) {
        let needsOffer = false;
        Object.values(peersRef.current).forEach((pc) => {
          const sender = getVideoSender(pc);
          if (sender) {
            sender.replaceTrack(newVideoTrack).catch(() => {});
          } else {
            pc.addTrack(newVideoTrack, combined);
            needsOffer = true;
          }
        });
        if (needsOffer) {
          for (const pid of Object.keys(peersRef.current)) {
            sendOfferToPeer(Number(pid));
          }
        }
      }
      if (bgEffect !== "none") {
        await applyBackgroundEffect(bgEffect);
      }
      broadcastMediaState({ camOn: true });
    } catch {
      setCallErr("Could not turn camera back on.");
    }
  };

  const toggleHand = () => {
    const next = !handRaised;
    setHandRaised(next);
    broadcastMediaState({ handRaised: next });
  };

  const sendReaction = (emoji) => {
    setDockPopover("");
    const rid = `${Date.now()}-${Math.random()}`;
    setFloatingReactions((prev) => [...prev.slice(-14), { id: rid, emoji, sender: "You" }]);
    setTimeout(() => setFloatingReactions((prev) => prev.filter((x) => x.id !== rid)), 2400);
    wsClient?.send?.({
      type: "webrtc.media_state",
      call_id: activeCall?.call_id,
      media_state: { reaction: emoji },
    });
  };

  const switchDevice = async (micId, camId) => {
    setSelectedMic(micId);
    setSelectedCam(camId);
    stopCanvasProcessor();
    const count = (activeCall?.active_participant_ids || []).length || 1;
    try {
      const fresh = await navigator.mediaDevices.getUserMedia({
        audio: buildAudioConstraints(micId),
        video: !isVoiceOnly && camOn ? getAdaptiveVideoConstraints(count, camId) : false,
      });
      fresh.getAudioTracks().forEach((t) => {
        t.enabled = micOn;
      });
      if (rawCamStreamRef.current) rawCamStreamRef.current.getTracks().forEach((t) => t.stop());
      rawCamStreamRef.current = fresh;
      localStreamRef.current = fresh;
      setLocalStreamState(fresh);

      const newAudio = fresh.getAudioTracks()[0];
      const newVideo = fresh.getVideoTracks()[0];
      Object.values(peersRef.current).forEach((pc) => {
        if (newAudio) {
          const s = pc.getSenders().find((x) => x.track?.kind === "audio");
          if (s) s.replaceTrack(newAudio).catch(() => {});
        }
        if (newVideo && !screenSharing && !isVoiceOnly && camOn) {
          const s = getVideoSender(pc);
          if (s) s.replaceTrack(newVideo).catch(() => {});
        }
      });
      if (bgEffect !== "none" && !isVoiceOnly && camOn) {
        await applyBackgroundEffect(bgEffect);
      }
    } catch {
      setCallErr("Could not switch audio/video device.");
    }
  };

  const toggleScreenShare = async () => {
    const stopSharingInternal = async () => {
      screenSharingRef.current = false;
      Object.entries(screenSendersRef.current).forEach(([pid, sender]) => {
        const pc = peersRef.current[pid];
        if (pc && sender) {
          try {
            pc.removeTrack(sender);
          } catch {}
        }
      });
      screenSendersRef.current = {};
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      setScreenSharing(false);
      if (pinnedId === "local") setPinnedId(null);
      broadcastMediaState({ screenSharing: false, screenStreamId: "", screenTrackId: "", camOn });
      for (const pid of Object.keys(peersRef.current)) {
        await sendOfferToPeer(Number(pid));
      }
    };

    if (screenSharing) {
      await stopSharingInternal();
      return;
    }
    try {
      const disp = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const screenTrack = disp.getVideoTracks()[0];
      screenStreamRef.current = disp;
      screenSharingRef.current = true;
      broadcastMediaState({
        screenSharing: true,
        screenStreamId: disp.id,
        screenTrackId: screenTrack.id,
      });
      for (const [pid, pc] of Object.entries(peersRef.current)) {
        try {
          screenSendersRef.current[pid] = pc.addTrack(screenTrack, disp);
          await sendOfferToPeer(Number(pid));
        } catch {}
      }
      screenTrack.onended = () => {
        stopSharingInternal();
      };
      setScreenSharing(true);
    } catch {
      setCallErr("Screen sharing was cancelled or blocked.");
    }
  };

  const sendInCallChat = async (e) => {
    e.preventDefault();
    const txt = inCallDraft.trim();
    if (!txt || !activeCall?.call_id) return;
    if (activeCall.room) {
      setSendingChat(true);
      try {
        const sent = await sendChatMessage(token, activeCall.room, { body: txt });
        setInCallMsgs((prev) => {
          if (prev.some((x) => x.id === sent.id)) return prev;
          return [
            ...prev.slice(-80),
            {
              id: sent.id,
              sender: "You",
              senderPosition: sent.sender_position || profile?.position_label || "",
              text: sent.body || txt,
              ts: new Date(sent.created_at || Date.now()).toLocaleTimeString("en-IN", {
                hour: "2-digit",
                minute: "2-digit",
              }),
            },
          ];
        });
        setInCallDraft("");
      } catch (err) {
        setCallErr(err?.message || "Failed to send chat message.");
      } finally {
        setSendingChat(false);
      }
      return;
    }

    setInCallMsgs((prev) => [
      ...prev.slice(-80),
      {
        id: `${Date.now()}-me`,
        sender: "You",
        text: txt,
        ts: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
      },
    ]);
    wsClient?.send?.({
      type: "webrtc.media_state",
      call_id: activeCall.call_id,
      media_state: { chatMessage: txt },
    });
    setInCallDraft("");
  };

  const handleCopyInviteLink = () => {
    if (!activeCall?.call_id) return;
    navigator.clipboard?.writeText?.(buildMeetShareUrl(activeCall.call_id));
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleMuteAll = () => {
    if (!isHost || !activeCall?.call_id) return;
    wsClient?.send?.({ type: "webrtc.host_command", call_id: activeCall.call_id, command: "mute_all" });
    setHostNotice("Sent Mute All to participants.");
    setTimeout(() => setHostNotice(""), 2200);
  };

  const handleToggleLock = async () => {
    if (!isHost || !activeCall?.call_id) return;
    const nextAction = roomLocked ? "unlock" : "lock";
    const updated = await actOnCallSession(token, activeCall.call_id, nextAction).catch(() => null);
    if (updated) setRoomLocked(Boolean(updated.is_locked));
  };

  const handleInviteTeammate = async (empId, isRingAgain = false) => {
    if (!activeCall?.call_id || !empId) return;
    setInvitingIds((p) => ({ ...p, [empId]: true }));
    try {
      const updated = await actOnCallSession(
        token,
        activeCall.call_id,
        isRingAgain ? "ring" : "invite",
        { target_employee_id: empId }
      );
      if (updated) ingestCallRoster(updated);
      setHostNotice(isRingAgain ? "Ringing teammate again..." : "Invited & ringing teammate.");
      setTimeout(() => setHostNotice(""), 2500);
    } catch (e) {
      setCallErr(e?.message || "Could not ring teammate.");
    } finally {
      setInvitingIds((p) => {
        const c = { ...p };
        delete c[empId];
        return c;
      });
    }
  };

  const handleHangup = async (endForAll = false) => {
    const cid = activeCall?.call_id;
    setLeaveConfirmOpen(false);
    cleanupMedia();
    if (cid) {
      await actOnCallSession(
        token,
        cid,
        endForAll || (isHost && !activeCall?.is_group && allTiles.length <= 2) ? "end" : "leave"
      ).catch(() => {});
    }
    onCallEnded?.();
  };

  const requestLeaveCall = () => {
    if (isHost && (allTiles.length > 2 || (activeCall?.is_group && allTiles.length >= 2))) {
      setLeaveConfirmOpen(true);
      return;
    }
    handleHangup(false);
  };

  const handlePopOutWindow = () => {
    if (!activeCall?.call_id || standalone || isNativeAndroidApp()) return;
    const cid = activeCall.call_id;
    const callUrl = `${window.location.origin}/call/${encodeURIComponent(cid)}?auto=1`;
    const popup = window.open(callUrl, `gbt_call_${cid}`, "width=1260,height=800");
    if (popup) {
      cleanupMedia();
      onCallEnded?.();
    } else {
      setCallErr("Popup was blocked by browser settings. Allow popups to detach calls into a separate window.");
    }
  };

  const dirById = useMemo(() => {
    const m = {};
    directory.forEach((d) => {
      m[d.id] = d;
    });
    return m;
  }, [directory]);

  const allTiles = useMemo(() => {
    if (!activeCall) return [];
    const hostIdResolved = currentHostId || activeCall.initiator;
    const map = new Map();
    map.set("local", {
      id: "local",
      stream: localStreamState,
      screenStream: screenSharing ? screenStreamRef.current : null,
      label: `You (${profile?.full_name || "Me"})`,
      employeeCode: profile?.employee_code || "",
      positionLabel: profile?.position_label || profile?.designation || "",
      avatarUrl: profile?.avatar_url || "",
      muted: true,
      isLocal: true,
      isPresenting: Boolean(screenSharing),
      handRaised,
      peerMicOff: !micOn || onHold,
      peerCamOff: isVoiceOnly || !camOn,
      isHost: hostIdResolved === myId,
    });
    Object.entries(remotePeers).forEach(([pid, info]) => {
      const rInfo = rosterMap[Number(pid)] || dirById[Number(pid)] || {};
      const fullName = rInfo.full_name || info.name || `Member #${pid}`;
      map.set(String(pid), {
        id: String(pid),
        stream: info.stream,
        screenStream: info.screenStream || null,
        trackVer: info.trackVer || 0,
        label: fullName,
        employeeCode: rInfo.employee_code || "",
        positionLabel: rInfo.position_label || rInfo.designation || "",
        avatarUrl: rInfo.avatar_url || "",
        muted: false,
        isLocal: false,
        isPresenting: Boolean(info.screenSharing || info.screenStream),
        handRaised: Boolean(info.handRaised),
        peerMicOff: info.micOn === false,
        peerCamOff: isVoiceOnly || info.camOn === false,
        isHost: hostIdResolved === Number(pid),
      });
    });
    Object.values(rosterMap).forEach((p) => {
      const key = String(p.id);
      if (p.id !== myId && (activeCall.active_participant_ids || []).includes(p.id) && !map.has(key)) {
        const dInfo = dirById[p.id] || {};
        map.set(key, {
          id: key,
          stream: null,
          screenStream: null,
          label: p.full_name || dInfo.full_name || `Member #${p.id}`,
          employeeCode: p.employee_code || dInfo.employee_code || "",
          positionLabel: p.position_label || dInfo.position_label || p.designation || "",
          avatarUrl: p.avatar_url || dInfo.avatar_url || "",
          muted: false,
          isLocal: false,
          isPresenting: false,
          handRaised: false,
          peerMicOff: true,
          peerCamOff: true,
          isHost: hostIdResolved === p.id,
        });
      }
    });
    return Array.from(map.values());
  }, [
    activeCall,
    currentHostId,
    isVoiceOnly,
    screenSharing,
    localStreamState,
    profile?.full_name,
    profile?.employee_code,
    profile?.position_label,
    profile?.designation,
    profile?.avatar_url,
    handRaised,
    micOn,
    camOn,
    onHold,
    remotePeers,
    rosterMap,
    dirById,
    myId,
  ]);

  if (incomingCall && !activeCall) {
    const isIncVideo = incomingCall.call_type === "video";
    return (
      <div
        className="fixed inset-0 z-[75] bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
      >
        <div className="w-full max-w-md rounded-3xl bg-slate-900 text-white border border-indigo-400/40 shadow-2xl p-6 sm:p-7 space-y-5 text-center relative overflow-hidden">
          <div className="flex flex-col items-center gap-3">
            <span
              className={`px-3 py-1 rounded-full text-[11px] uppercase font-extrabold tracking-wider inline-flex items-center gap-1.5 ${
                isIncVideo
                  ? "bg-indigo-500/20 text-indigo-200 border border-indigo-400/40"
                  : "bg-emerald-500/20 text-emerald-200 border border-emerald-400/40"
              }`}
            >
              {isIncVideo ? <Video className="w-3.5 h-3.5" /> : <Phone className="w-3.5 h-3.5" />}
              {isIncVideo ? "Incoming Video Call" : "Incoming Voice Call"}
            </span>

            <div className="py-2">
              <ParticipantAvatar
                avatarUrl={incomingCall.initiator_avatar_url || ""}
                name={incomingCall.initiator_name || incomingCall.title || "GB"}
                sizeCls="w-24 h-24 text-2xl"
                speaking
              />
            </div>

            <div className="space-y-1 max-w-full">
              <h3 className="text-xl font-extrabold truncate">
                {incomingCall.initiator_name || incomingCall.title}
              </h3>
              <div className="text-xs font-semibold text-indigo-300 truncate">
                {incomingCall.initiator_code ? (
                  <span className="font-mono text-emerald-300 mr-1.5">
                    {incomingCall.initiator_code}
                  </span>
                ) : null}
                {incomingCall.initiator_position || "Team Member"}
              </div>
              <div className="text-xs text-slate-300 truncate pt-0.5">{incomingCall.title}</div>
              {incomingCall.call_id && (
                <div className="text-[11px] font-mono text-slate-400">{incomingCall.call_id}</div>
              )}
            </div>
          </div>

          {/* Pre-Answer Mic & Camera Toggles inside Middle Popup */}
          <div className="flex items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => setIncMicOn((v) => !v)}
              className={`px-3.5 py-2 rounded-2xl border text-xs font-bold inline-flex items-center gap-1.5 transition ${
                incMicOn
                  ? "bg-slate-800 border-white/15 text-white hover:bg-slate-700"
                  : "bg-rose-600/90 border-rose-400 text-white"
              }`}
            >
              {incMicOn ? <Mic className="w-4 h-4 text-emerald-400" /> : <MicOff className="w-4 h-4" />}
              {incMicOn ? "Mic On" : "Mic Muted"}
            </button>

            {isIncVideo && (
              <button
                type="button"
                onClick={() => setIncCamOn((v) => !v)}
                className={`px-3.5 py-2 rounded-2xl border text-xs font-bold inline-flex items-center gap-1.5 transition ${
                  incCamOn
                    ? "bg-slate-800 border-white/15 text-white hover:bg-slate-700"
                    : "bg-rose-600/90 border-rose-400 text-white"
                }`}
              >
                {incCamOn ? <Video className="w-4 h-4 text-indigo-300" /> : <VideoOff className="w-4 h-4" />}
                {incCamOn ? "Camera On" : "Camera Off"}
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={async () => {
                await actOnCallSession(token, incomingCall.call_id, "decline").catch(() => {});
                onClearIncoming?.();
              }}
              className="py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg transition"
            >
              <PhoneOff className="w-4 h-4" /> Decline
            </button>
            <button
              type="button"
              onClick={async () => {
                const joined = await actOnCallSession(token, incomingCall.call_id, "accept").catch(
                  () => incomingCall
                );
                onAcceptIncoming?.({
                  ...(joined || incomingCall),
                  _initialMicOn: incMicOn,
                  _initialCamOn: isIncVideo ? incCamOn : false,
                });
              }}
              className="py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg transition"
            >
              {isIncVideo ? <Video className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
              Accept
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!activeCall) return null;

  const totalPages = Math.max(1, Math.ceil(allTiles.length / TILES_PER_PAGE));
  const safePage = Math.min(gridPage, totalPages - 1);
  const pagedTiles = allTiles.slice(safePage * TILES_PER_PAGE, (safePage + 1) * TILES_PER_PAGE);

  // Auto-spotlight any presenting screen share (even during Voice Calls!) or manually pinned tile
  const activePresenterTile = allTiles.find((t) => t.isPresenting && (t.screenStream || t.stream));
  const spotlightTile = pinnedId
    ? allTiles.find((t) => t.id === pinnedId)
    : activePresenterTile || null;
  const isScreenStage = Boolean(activePresenterTile && (!pinnedId || spotlightTile?.id === activePresenterTile.id));
  // When presenting screen share, Google Meet keeps ALL participants (including presenter!) in the right vertical column
  const sideTiles = isScreenStage
    ? pagedTiles
    : spotlightTile
    ? pagedTiles.filter((t) => t.id !== spotlightTile.id)
    : pagedTiles;

  // 1-to-1 Video Call PiP mode: remote peer fills main big stage, local sits in bottom-right PiP box
  const remoteOnlyTiles = allTiles.filter((t) => !t.isLocal);
  const localTile = allTiles.find((t) => t.isLocal);
  const isOneToOnePiP = !isVoiceOnly && !spotlightTile && allTiles.length === 2 && remoteOnlyTiles.length === 1 && localTile;

  // Waiting / not yet joined teammates for "Ring Again" + Invite picker
  const connectedIds = new Set(allTiles.map((t) => Number(t.id)).filter(Boolean));
  const waitingInvitees = invitedList.filter((p) => p?.id && p.id !== myId && !connectedIds.has(p.id));
  const uninvitedDirectory = directory.filter(
    (d) =>
      d.id !== myId &&
      !invitedList.some((p) => p.id === d.id) &&
      !connectedIds.has(d.id) &&
      (!inviteSearch.trim() || `${d.full_name} ${d.employee_code} ${d.position_label || ""}`.toLowerCase().includes(inviteSearch.toLowerCase()))
  );

  const mins = String(Math.floor(callElapsedSecs / 60)).padStart(2, "0");
  const secs = String(callElapsedSecs % 60).padStart(2, "0");
  const activeMicLabel =
    devices.mics.find((d) => d.deviceId === selectedMic)?.label ||
    devices.mics[0]?.label ||
    "Default Microphone";
  const activeSpkLabel =
    devices.speakers.find((d) => d.deviceId === selectedSpeaker)?.label ||
    devices.speakers[0]?.label ||
    "Default Headphones / Speaker";
  const activeCamLabel =
    devices.cams.find((d) => d.deviceId === selectedCam)?.label ||
    devices.cams[0]?.label ||
    "Default Camera";

  if (minimized && !standalone) {
    return (
      <div className="fixed bottom-4 right-4 z-[60] bg-slate-900 text-white rounded-2xl border border-slate-700 shadow-2xl px-4 py-3 flex items-center gap-3">
        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
        <div className="text-xs font-bold truncate max-w-[170px]">
          {activeCall.title} ({mins}:{secs})
        </div>
        <button type="button" onClick={() => setMinimized(false)} className="p-1.5 rounded-lg hover:bg-white/10" title="Expand">
          <Maximize2 className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => handleHangup(false)} className="p-1.5 rounded-lg bg-rose-600 hover:bg-rose-700" title="Leave">
          <PhoneOff className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[60] bg-[#1b1c20] flex flex-col p-3 sm:p-4 text-white select-none">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/10">
        <div className="min-w-0 flex items-center gap-2.5">
          <span
            className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
              isVoiceOnly ? "bg-emerald-500/20 text-emerald-300" : "bg-indigo-500/20 text-indigo-300"
            }`}
          >
            {isVoiceOnly ? "Voice Call" : "Meet"}
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold truncate">{activeCall.title}</h3>
            <div className="text-[11px] text-slate-400 flex items-center gap-2 flex-wrap">
              <span className="font-mono text-slate-200">{activeCall.call_id}</span>
              <span>•</span>
              <span className="font-mono">{mins}:{secs}</span>
              <span>•</span>
              <span>{allTiles.length} connected</span>
              {connectedPeerCount === 0 && (
                <span className="text-emerald-300 font-semibold animate-pulse">• Ringing...</span>
              )}
              {roomLocked && (
                <span className="inline-flex items-center gap-0.5 text-amber-300 font-bold">
                  <Lock className="w-3 h-3" /> Locked
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {totalPages > 1 && (
            <div className="flex items-center gap-1 bg-white/10 rounded-full px-2 py-1 text-[11px] font-bold">
              <button
                type="button"
                disabled={safePage === 0}
                onClick={() => setGridPage((p) => Math.max(0, p - 1))}
                className="p-0.5 disabled:opacity-30"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span>
                {safePage + 1}/{totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages - 1}
                onClick={() => setGridPage((p) => Math.min(totalPages - 1, p + 1))}
                className="p-0.5 disabled:opacity-30"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={handleCopyInviteLink}
            className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold inline-flex items-center gap-1.5"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Link2 className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{copiedLink ? "Link Copied" : "Copy Link"}</span>
          </button>
          {!standalone && !isNativeAndroidApp() && (
            <button
              type="button"
              onClick={handlePopOutWindow}
              className="px-3 py-1.5 rounded-full bg-indigo-600/80 hover:bg-indigo-600 text-xs font-bold inline-flex items-center gap-1.5"
              title="Open call in a separate tab/window so you can browse chat & approvals freely"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Pop Out</span>
            </button>
          )}
          {!standalone && (
            <button
              type="button"
              onClick={() => setMinimized(true)}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20"
              title="Minimize"
            >
              <Minimize2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {(callErr || hostNotice) && (
        <div className="mt-2 px-4 py-2 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-200 text-xs font-semibold text-center flex items-center justify-center gap-2">
          <span>{hostNotice || callErr}</span>
          <button type="button" onClick={() => { setCallErr(""); setHostNotice(""); }}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Stage */}
      <div className="flex-1 min-h-0 flex gap-3 py-3 overflow-hidden relative">
        {floatingReactions.length > 0 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center gap-4 z-30">
            {floatingReactions.map((r) => (
              <div
                key={r.id}
                className="animate-bounce px-3.5 py-2 rounded-full bg-slate-950/85 border border-white/20 shadow-lg flex items-center gap-2"
              >
                <ReactionGlyph code={r.emoji} className="w-4 h-4" />
                <span className="text-[11px] font-bold text-slate-200">{r.sender}</span>
              </div>
            ))}
          </div>
        )}

        {captionsOn && captionText && (
          <div className="pointer-events-none absolute inset-x-6 bottom-3 z-20 flex justify-center">
            <div className="max-w-2xl px-4 py-2 rounded-xl bg-black/80 border border-white/15 text-xs sm:text-sm font-medium text-white shadow-xl text-center">
              {captionText}
            </div>
          </div>
        )}

        <div className="flex-1 min-w-0 overflow-y-auto flex flex-col justify-center gap-3 relative">
          {spotlightTile ? (
            <div className="flex-1 grid lg:grid-cols-[1fr_275px] gap-3 min-h-0">
              <VideoTile
                {...spotlightTile}
                stream={
                  isScreenStage
                    ? activePresenterTile.screenStream || activePresenterTile.stream
                    : spotlightTile.stream
                }
                isPresenting={isScreenStage}
                label={
                  isScreenStage
                    ? `${activePresenterTile.label} • Presenting Screen`
                    : spotlightTile.label
                }
                pinned
                featured
                speakerId={selectedSpeaker}
                effectMode={bgEffect}
                onPin={() => setPinnedId(null)}
              />
              <div className="flex lg:flex-col gap-2.5 overflow-auto pr-0.5">
                {sideTiles.map((t) =>
                  isVoiceOnly ? (
                    <VoiceParticipantCard
                      key={t.id}
                      stream={t.stream}
                      trackVer={t.trackVer || 0}
                      label={t.label}
                      employeeCode={t.employeeCode}
                      positionLabel={t.positionLabel}
                      avatarUrl={t.avatarUrl}
                      muted={t.muted}
                      peerMicOff={t.peerMicOff}
                      handRaised={t.handRaised}
                      isPresenting={t.isPresenting}
                      isHost={t.isHost}
                      compact
                      speakerId={selectedSpeaker}
                      holdActive={onHold}
                      canModerate={isHost && t.id !== "local"}
                      onMutePeer={() =>
                        wsClient?.send?.({
                          type: "webrtc.host_command",
                          call_id: activeCall.call_id,
                          command: "mute",
                          target_employee_id: Number(t.id),
                        })
                      }
                      onLowerHand={() =>
                        wsClient?.send?.({
                          type: "webrtc.host_command",
                          call_id: activeCall.call_id,
                          command: "lower_hand",
                          target_employee_id: Number(t.id),
                        })
                      }
                      onRemovePeer={() =>
                        actOnCallSession(token, activeCall.call_id, "remove", {
                          target_employee_id: Number(t.id),
                        }).catch(() => {})
                      }
                    />
                  ) : (
                    <VideoTile
                      key={t.id}
                      {...t}
                      isPresenting={false}
                      compact
                      speakerId={selectedSpeaker}
                      effectMode={bgEffect}
                      onPin={() => setPinnedId(t.id)}
                    />
                  )
                )}
              </div>
            </div>
          ) : isVoiceOnly ? (
            <div
              className={`grid gap-4 mx-auto w-full my-auto ${
                pagedTiles.length === 1
                  ? "grid-cols-1 max-w-md"
                  : pagedTiles.length === 2
                  ? "grid-cols-1 sm:grid-cols-2 max-w-3xl"
                  : pagedTiles.length <= 4
                  ? "grid-cols-1 sm:grid-cols-2 max-w-4xl"
                  : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 max-w-6xl"
              }`}
            >
              {pagedTiles.map((t) => (
                <VoiceParticipantCard
                  key={t.id}
                  stream={t.stream}
                  trackVer={t.trackVer || 0}
                  label={t.label}
                  employeeCode={t.employeeCode}
                  positionLabel={t.positionLabel}
                  avatarUrl={t.avatarUrl}
                  muted={t.muted}
                  peerMicOff={t.peerMicOff}
                  handRaised={t.handRaised}
                  isPresenting={t.isPresenting}
                  isHost={t.isHost}
                  speakerId={selectedSpeaker}
                  holdActive={onHold}
                  canModerate={isHost && t.id !== "local"}
                  onMutePeer={() =>
                    wsClient?.send?.({
                      type: "webrtc.host_command",
                      call_id: activeCall.call_id,
                      command: "mute",
                      target_employee_id: Number(t.id),
                    })
                  }
                  onLowerHand={() =>
                    wsClient?.send?.({
                      type: "webrtc.host_command",
                      call_id: activeCall.call_id,
                      command: "lower_hand",
                      target_employee_id: Number(t.id),
                    })
                  }
                  onRemovePeer={() =>
                    actOnCallSession(token, activeCall.call_id, "remove", {
                      target_employee_id: Number(t.id),
                    }).catch(() => {})
                  }
                />
              ))}
            </div>
          ) : isOneToOnePiP ? (
            <div className="flex-1 relative min-h-0 flex items-center justify-center">
              <VideoTile
                {...(pipSwapped ? localTile : remoteOnlyTiles[0])}
                featured
                speakerId={selectedSpeaker}
                effectMode={bgEffect}
                onPin={() => setPinnedId((pipSwapped ? localTile : remoteOnlyTiles[0]).id)}
              />
              <div className="absolute bottom-3 right-3 w-36 sm:w-52 z-20 shadow-2xl rounded-2xl overflow-hidden group">
                <VideoTile
                  {...(pipSwapped ? remoteOnlyTiles[0] : localTile)}
                  compact
                  speakerId={selectedSpeaker}
                  effectMode={bgEffect}
                />
                <button
                  type="button"
                  onClick={() => setPipSwapped((s) => !s)}
                  className="absolute top-1.5 left-1.5 p-1.5 rounded-lg bg-black/70 text-white opacity-90 hover:opacity-100 z-20"
                  title="Swap small & big video"
                >
                  <ArrowLeftRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          ) : (
            <div
              className={`grid gap-3 my-auto ${
                pagedTiles.length === 1
                  ? "grid-cols-1 max-w-4xl mx-auto w-full"
                  : pagedTiles.length <= 4
                  ? "grid-cols-1 sm:grid-cols-2"
                  : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
              }`}
            >
              {pagedTiles.map((t) => (
                <VideoTile
                  key={t.id}
                  {...t}
                  speakerId={selectedSpeaker}
                  effectMode={bgEffect}
                  onPin={() => setPinnedId(t.id)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Drawer: Chat / People & Invite / Effects / Devices */}
        {sidePanel && (
          <div className="fixed inset-x-3 bottom-24 top-16 lg:static lg:inset-auto lg:w-84 rounded-2xl bg-[#25272c] border border-white/15 flex flex-col overflow-hidden shrink-0 z-30 shadow-2xl">
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between text-xs font-extrabold">
              <span>
                {sidePanel === "chat"
                  ? activeCall.room
                    ? `Chat • ${activeCall.title}`
                    : "In-Call Messages"
                  : sidePanel === "people"
                  ? `People (${allTiles.length})`
                  : sidePanel === "effects"
                  ? "Backgrounds & Effects"
                  : "Audio & Video Settings"}
              </span>
              <button type="button" onClick={() => setSidePanel("")}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            {sidePanel === "chat" && (
              <>
                <div ref={chatScrollRef} className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
                  {inCallMsgs.length === 0 ? (
                    <div className="text-slate-400 text-center py-8">
                      No messages yet. Messages sent here stay synced with Teams Chat.
                    </div>
                  ) : (
                    inCallMsgs.map((m) => (
                      <div key={m.id} className="bg-white/5 rounded-xl p-2.5">
                        <div className="text-[10px] text-slate-400 font-bold flex items-center justify-between gap-2">
                          <span className="truncate">
                            {m.sender}
                            {m.senderPosition ? ` • ${m.senderPosition}` : ""}
                          </span>
                          <span className="shrink-0">{m.ts}</span>
                        </div>
                        <div className="mt-1 text-slate-100 whitespace-pre-wrap">{m.text}</div>
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={sendInCallChat} className="p-2.5 border-t border-white/10 flex gap-1.5">
                  <input
                    value={inCallDraft}
                    onChange={(e) => setInCallDraft(e.target.value)}
                    placeholder="Message everyone in this chat..."
                    className="flex-1 px-3 py-2 rounded-xl bg-black/30 text-xs outline-none border border-white/10"
                  />
                  <button type="submit" disabled={sendingChat} className="p-2 rounded-xl bg-brand-600 disabled:opacity-50">
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </>
            )}

            {sidePanel === "people" && (
              <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
                {isHost && (
                  <div className="p-3 rounded-xl bg-indigo-950/60 border border-indigo-400/30 space-y-2">
                    <div className="text-[10px] font-extrabold uppercase text-indigo-300 flex items-center gap-1">
                      <Shield className="w-3.5 h-3.5" /> Host Controls
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={handleMuteAll}
                        className="px-2.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 font-bold text-[11px]"
                      >
                        Mute All
                      </button>
                      <button
                        type="button"
                        onClick={handleToggleLock}
                        className="px-2.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 font-bold text-[11px] inline-flex items-center justify-center gap-1"
                      >
                        {roomLocked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                        {roomLocked ? "Unlock" : "Lock"}
                      </button>
                    </div>
                  </div>
                )}

                <input
                  value={peopleSearch}
                  onChange={(e) => setPeopleSearch(e.target.value)}
                  placeholder="Search connected participants..."
                  className="w-full px-3 py-1.5 rounded-xl bg-black/30 border border-white/10 text-xs outline-none"
                />

                <div className="space-y-1.5">
                  <div className="text-[10px] font-extrabold uppercase text-slate-400">In Call ({allTiles.length})</div>
                  {allTiles
                    .filter(
                      (t) =>
                        !peopleSearch.trim() ||
                        `${t.label} ${t.positionLabel}`.toLowerCase().includes(peopleSearch.toLowerCase())
                    )
                    .map((t) => (
                      <div
                        key={t.id}
                        className="px-3 py-2 rounded-xl bg-white/5 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <ParticipantAvatar avatarUrl={t.avatarUrl} name={t.label} sizeCls="w-8 h-8 text-[10px] shrink-0" />
                          <div className="min-w-0">
                            <div className="font-bold truncate">{t.label}</div>
                            <div className="text-[9px] text-slate-400 truncate">
                              {t.positionLabel || (t.isHost ? "Meeting Host" : "Participant")}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {t.handRaised && <Hand className="w-3.5 h-3.5 text-amber-400" />}
                          {t.peerMicOff ? (
                            <MicOff className="w-3.5 h-3.5 text-rose-400" />
                          ) : (
                            <Mic className="w-3.5 h-3.5 text-emerald-400" />
                          )}
                          {isHost && t.id !== "local" && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  wsClient?.send?.({
                                    type: "webrtc.host_command",
                                    call_id: activeCall.call_id,
                                    command: "mute",
                                    target_employee_id: Number(t.id),
                                  })
                                }
                                className="p-1 rounded bg-white/10 hover:bg-white/20"
                                title="Mute Participant"
                              >
                                <MicOff className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  actOnCallSession(token, activeCall.call_id, "remove", {
                                    target_employee_id: Number(t.id),
                                  }).catch(() => {})
                                }
                                className="p-1 rounded bg-rose-600/80 hover:bg-rose-600"
                                title="Remove Participant"
                              >
                                <UserMinus className="w-3 h-3" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                </div>

                {waitingInvitees.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-white/10">
                    <div className="text-[10px] font-extrabold uppercase text-amber-300">
                      Invited / Not Joined ({waitingInvitees.length})
                    </div>
                    {waitingInvitees.map((p) => (
                      <div key={p.id} className="px-3 py-2 rounded-xl bg-white/5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <ParticipantAvatar avatarUrl={p.avatar_url} name={p.full_name} sizeCls="w-7 h-7 text-[10px] shrink-0" />
                          <div className="min-w-0">
                            <div className="font-bold truncate">{p.full_name}</div>
                            <div className="text-[9px] text-slate-400 truncate">{p.position_label || p.designation}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={Boolean(invitingIds[p.id])}
                          onClick={() => handleInviteTeammate(p.id, true)}
                          className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-[10px] font-bold inline-flex items-center gap-1 shrink-0 disabled:opacity-50"
                        >
                          <BellRing className="w-3 h-3" /> Ring Again
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-1.5 pt-2 border-t border-white/10">
                  <div className="text-[10px] font-extrabold uppercase text-slate-400 flex items-center gap-1">
                    <UserPlus className="w-3 h-3" /> Invite &amp; Ring Teammates
                  </div>
                  <input
                    value={inviteSearch}
                    onChange={(e) => setInviteSearch(e.target.value)}
                    placeholder="Search teammate name or code..."
                    className="w-full px-3 py-1.5 rounded-xl bg-black/30 border border-white/10 text-xs outline-none"
                  />
                  <div className="space-y-1 max-h-48 overflow-y-auto">
                    {uninvitedDirectory.slice(0, 12).map((d) => (
                      <div key={d.id} className="px-2.5 py-1.5 rounded-xl bg-white/5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <ParticipantAvatar avatarUrl={d.avatar_url} name={d.full_name} sizeCls="w-7 h-7 text-[10px] shrink-0" />
                          <div className="min-w-0">
                            <div className="font-bold truncate">{d.full_name}</div>
                            <div className="text-[9px] text-slate-400 truncate">{d.position_label || d.designation}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={Boolean(invitingIds[d.id])}
                          onClick={() => handleInviteTeammate(d.id, false)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[10px] font-bold shrink-0 disabled:opacity-50"
                        >
                          Invite
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {sidePanel === "effects" && !isVoiceOnly && (
              <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 text-xs">
                <p className="text-[11px] text-slate-400">
                  Apply real-time canvas background blur or office framing to your camera stream:
                </p>
                {BG_EFFECTS.map((ef) => (
                  <button
                    key={ef.id}
                    type="button"
                    onClick={() => applyBackgroundEffect(ef.id)}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl border font-bold flex items-center justify-between ${
                      bgEffect === ef.id
                        ? "bg-indigo-600 border-indigo-400 text-white"
                        : "bg-white/5 border-white/10 hover:bg-white/10"
                    }`}
                  >
                    <span>{ef.label}</span>
                    {bgEffect === ef.id && <Check className="w-4 h-4" />}
                  </button>
                ))}
              </div>
            )}

            {sidePanel === "devices" && (
              <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                    Microphone
                  </label>
                  <select
                    value={selectedMic}
                    onChange={(e) => switchDevice(e.target.value, selectedCam)}
                    className="w-full px-2.5 py-2 rounded-xl bg-black/40 border border-white/15"
                  >
                    <option value="">System Default Mic</option>
                    {devices.mics.map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label || `Mic ${d.deviceId.slice(0, 6)}`}
                      </option>
                    ))}
                  </select>
                  <div className="mt-2 h-2 rounded-full bg-black/40 overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-100"
                      style={{ width: `${micOn ? localAudioLevel : 0}%` }}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                    Headphones / Speaker
                  </label>
                  <select
                    value={selectedSpeaker}
                    onChange={(e) => setSelectedSpeaker(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-black/40 border border-white/15"
                  >
                    <option value="">System Default Speaker</option>
                    {devices.speakers.map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label || `Speaker ${d.deviceId.slice(0, 6)}`}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => testSpeakerOutput(selectedSpeaker)}
                    className="mt-2 w-full py-2 rounded-xl bg-white/10 hover:bg-white/20 font-bold text-[11px] inline-flex items-center justify-center gap-1.5"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> Test Audio Output
                  </button>
                </div>

                {!isVoiceOnly && (
                  <div>
                    <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                      Camera
                    </label>
                    <select
                      value={selectedCam}
                      onChange={(e) => switchDevice(selectedMic, e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl bg-black/40 border border-white/15"
                    >
                      <option value="">System Default Camera</option>
                      {devices.cams.map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || `Camera ${d.deviceId.slice(0, 6)}`}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Control Dock */}
      <div className="pt-2 flex flex-col items-center relative">
        {dockPopover === "mic" && (
          <div className="mb-2.5 px-3 py-2 rounded-2xl bg-[#27292e] border border-white/15 shadow-2xl flex flex-wrap items-center gap-2 max-w-[95vw]">
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-black/35 border border-white/15 text-xs">
              <Mic className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <select
                value={selectedMic}
                onChange={(e) => switchDevice(e.target.value, selectedCam)}
                className="bg-transparent outline-none max-w-[165px] truncate text-xs"
              >
                <option value="" className="bg-slate-900">
                  {activeMicLabel}
                </option>
                {devices.mics.map((d) => (
                  <option key={d.deviceId} value={d.deviceId} className="bg-slate-900">
                    {d.label || `Mic ${d.deviceId.slice(0, 6)}`}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-black/35 border border-white/15 text-xs">
              <Headphones className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
              <select
                value={selectedSpeaker}
                onChange={(e) => setSelectedSpeaker(e.target.value)}
                className="bg-transparent outline-none max-w-[165px] truncate text-xs"
              >
                <option value="" className="bg-slate-900">
                  {activeSpkLabel}
                </option>
                {devices.speakers.map((d) => (
                  <option key={d.deviceId} value={d.deviceId} className="bg-slate-900">
                    {d.label || `Speaker ${d.deviceId.slice(0, 6)}`}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => testSpeakerOutput(selectedSpeaker)}
              className="px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-bold"
            >
              Test
            </button>
            <button
              type="button"
              onClick={() => {
                setDockPopover("");
                refreshDevices();
                setSidePanel("devices");
              }}
              className="p-1.5 rounded-full hover:bg-white/15"
              title="Audio settings"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        )}

        {dockPopover === "cam" && !isVoiceOnly && (
          <div className="mb-2.5 px-3 py-2 rounded-2xl bg-[#27292e] border border-white/15 shadow-2xl flex flex-wrap items-center gap-2 max-w-[95vw]">
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-black/35 border border-white/15 text-xs">
              <Video className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
              <select
                value={selectedCam}
                onChange={(e) => switchDevice(selectedMic, e.target.value)}
                className="bg-transparent outline-none max-w-[175px] truncate text-xs"
              >
                <option value="" className="bg-slate-900">
                  {activeCamLabel}
                </option>
                {devices.cams.map((d) => (
                  <option key={d.deviceId} value={d.deviceId} className="bg-slate-900">
                    {d.label || `Camera ${d.deviceId.slice(0, 6)}`}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => applyBackgroundEffect(bgEffect === "blur" ? "none" : "blur")}
              className={`px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 ${
                bgEffect === "blur" || bgEffect === "strong_blur"
                  ? "bg-indigo-600 text-white"
                  : "bg-white/10 hover:bg-white/20 text-slate-200"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" /> Blur background
            </button>

            <button
              type="button"
              onClick={() => {
                setDockPopover("");
                setSidePanel("effects");
              }}
              className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold"
            >
              Backgrounds and effects
            </button>
          </div>
        )}

        {dockPopover === "reactions" && (
          <div className="mb-2.5 px-3 py-2 rounded-full bg-[#27292e] border border-white/15 shadow-2xl flex items-center gap-1.5">
            {REACTION_ITEMS.map((item) => {
              const Icon = item.Icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => sendReaction(item.id)}
                  className="px-2.5 py-1.5 rounded-full hover:bg-white/15 hover:scale-110 transition inline-flex items-center gap-1 text-[11px] font-bold text-slate-200"
                  title={item.label}
                >
                  <Icon className={`w-4 h-4 ${item.cls}`} />
                  <span className="hidden sm:inline">{item.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {dockPopover === "more" && (
          <div className="mb-2.5 w-64 rounded-2xl bg-[#27292e] border border-white/15 shadow-2xl p-2 space-y-1 text-xs">
            <button
              type="button"
              onClick={() => {
                setDockPopover("");
                setSidePanel((p) => (p === "chat" ? "" : "chat"));
              }}
              className="w-full text-left px-3 py-2 rounded-xl hover:bg-white/10 font-bold flex items-center gap-2.5"
            >
              <MessageSquare className="w-4 h-4" /> Chat &amp; In-call messages
            </button>
            <button
              type="button"
              onClick={() => {
                setDockPopover("");
                setSidePanel((p) => (p === "people" ? "" : "people"));
              }}
              className="w-full text-left px-3 py-2 rounded-xl hover:bg-white/10 font-bold flex items-center gap-2.5"
            >
              <Users className="w-4 h-4" /> People, Invite &amp; Ring ({allTiles.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setDockPopover("");
                refreshDevices();
                setSidePanel("devices");
              }}
              className="w-full text-left px-3 py-2 rounded-xl hover:bg-white/10 font-bold flex items-center gap-2.5"
            >
              <Settings className="w-4 h-4" /> Device settings
            </button>
            {document.fullscreenEnabled && (
              <button
                type="button"
                onClick={() => {
                  setDockPopover("");
                  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
                  else document.exitFullscreen?.().catch(() => {});
                }}
                className="w-full text-left px-3 py-2 rounded-xl hover:bg-white/10 font-bold flex items-center gap-2.5"
              >
                <Maximize className="w-4 h-4" /> Toggle Fullscreen
              </button>
            )}
            {isHost && activeCall.is_group && (
              <button
                type="button"
                onClick={() => {
                  setDockPopover("");
                  handleHangup(true);
                }}
                className="w-full text-left px-3 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600 text-rose-200 hover:text-white font-bold flex items-center gap-2.5"
              >
                <PhoneOff className="w-4 h-4" /> End call for everyone
              </button>
            )}
          </div>
        )}

        {/* Main Control Pill */}
        <div className="px-3 py-2 rounded-3xl bg-[#27292e] border border-white/10 shadow-2xl flex flex-wrap items-center justify-center gap-2">
          <div
            className={`inline-flex items-center rounded-2xl overflow-hidden border transition ${
              micOn ? "bg-[#34373e] border-white/10" : "bg-[#601410] border-rose-400/50"
            }`}
          >
            <button
              type="button"
              onClick={() => {
                refreshDevices();
                setDockPopover((p) => (p === "mic" ? "" : "mic"));
              }}
              className="px-2 py-2.5 hover:bg-white/10"
              title="Select Microphone & Headphones"
            >
              <ChevronUp className={`w-3.5 h-3.5 transition ${dockPopover === "mic" ? "rotate-180" : ""}`} />
            </button>
            <button
              type="button"
              onClick={toggleMic}
              className={`px-3 py-2.5 ${micOn ? "hover:bg-white/10" : "bg-[#f9dedc] text-[#410e0b]"}`}
              title={micOn ? "Turn off microphone" : "Turn on microphone"}
            >
              {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
            </button>
          </div>

          {isVoiceOnly ? (
            <>
              <button
                type="button"
                onClick={toggleHold}
                className={`p-3 rounded-full ${
                  onHold ? "bg-amber-400 text-slate-950" : "bg-[#34373e] hover:bg-white/15"
                }`}
                title={onHold ? "Resume Call" : "Hold Call"}
              >
                {onHold ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={toggleScreenShare}
                className={`p-3 rounded-full transition ${
                  screenSharing ? "bg-emerald-600 text-white" : "bg-[#34373e] hover:bg-white/15"
                }`}
                title={screenSharing ? "Stop presenting" : "Present screen"}
              >
                <MonitorUp className="w-4 h-4" />
              </button>
            </>
          ) : (
            <>
              <div
                className={`inline-flex items-center rounded-2xl overflow-hidden border transition ${
                  camOn ? "bg-[#34373e] border-white/10" : "bg-[#601410] border-rose-400/50"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    refreshDevices();
                    setDockPopover((p) => (p === "cam" ? "" : "cam"));
                  }}
                  className="px-2 py-2.5 hover:bg-white/10"
                  title="Camera & Background Blur"
                >
                  <ChevronUp className={`w-3.5 h-3.5 transition ${dockPopover === "cam" ? "rotate-180" : ""}`} />
                </button>
                <button
                  type="button"
                  onClick={toggleCam}
                  className={`px-3 py-2.5 ${camOn ? "hover:bg-white/10" : "bg-[#f9dedc] text-[#410e0b]"}`}
                  title={camOn ? "Turn off camera (stops hardware)" : "Turn on camera"}
                >
                  {camOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                </button>
              </div>

              <button
                type="button"
                onClick={toggleScreenShare}
                className={`p-3 rounded-full transition ${
                  screenSharing ? "bg-emerald-600 text-white" : "bg-[#34373e] hover:bg-white/15"
                }`}
                title={screenSharing ? "Stop presenting" : "Present screen"}
              >
                <MonitorUp className="w-4 h-4" />
              </button>
            </>
          )}

          {/* Direct Chat button right on the dock so chat is 1-click like Teams */}
          <button
            type="button"
            onClick={() => {
              setDockPopover("");
              setSidePanel((p) => (p === "chat" ? "" : "chat"));
            }}
            className={`relative p-3 rounded-full transition ${
              sidePanel === "chat" ? "bg-indigo-600 text-white" : "bg-[#34373e] hover:bg-white/15"
            }`}
            title="Call Chat"
          >
            <MessageSquare className="w-4 h-4" />
            {unreadInCallChat > 0 && sidePanel !== "chat" && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-[9px] font-extrabold flex items-center justify-center">
                {unreadInCallChat}
              </span>
            )}
          </button>

          {/* Direct People / Invite / Ring button right on the dock */}
          <button
            type="button"
            onClick={() => {
              setDockPopover("");
              setSidePanel((p) => (p === "people" ? "" : "people"));
            }}
            className={`p-3 rounded-full transition ${
              sidePanel === "people" ? "bg-indigo-600 text-white" : "bg-[#34373e] hover:bg-white/15"
            }`}
            title="People, Invite & Ring"
          >
            <Users className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setDockPopover((p) => (p === "reactions" ? "" : "reactions"))}
            className={`p-3 rounded-full transition ${
              dockPopover === "reactions" ? "bg-indigo-600" : "bg-[#34373e] hover:bg-white/15"
            }`}
            title="Send a reaction"
          >
            <Smile className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setCaptionsOn((v) => !v)}
            className={`p-3 rounded-full transition ${
              captionsOn ? "bg-indigo-600 text-white" : "bg-[#34373e] hover:bg-white/15"
            }`}
            title="Turn on captions (CC)"
          >
            <Captions className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={toggleHand}
            className={`p-3 rounded-full transition ${
              handRaised ? "bg-amber-400 text-slate-950" : "bg-[#34373e] hover:bg-white/15"
            }`}
            title={handRaised ? "Lower hand" : "Raise hand"}
          >
            <Hand className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setDockPopover((p) => (p === "more" ? "" : "more"))}
            className={`p-3 rounded-full transition ${
              dockPopover === "more" ? "bg-indigo-600" : "bg-[#34373e] hover:bg-white/15"
            }`}
            title="More options"
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={requestLeaveCall}
            className="px-5 py-3 rounded-full bg-[#ea4335] hover:bg-rose-600 text-white font-bold inline-flex items-center justify-center shadow-lg"
            title="Leave or end call"
          >
            <PhoneOff className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Host Leave Choice Modal when >2 members (or hosted group call) */}
      {leaveConfirmOpen && (
        <div
          className="fixed inset-0 z-[80] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-white/15 p-6 shadow-2xl space-y-4 text-left">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-base font-extrabold text-white">Host Leave Options</h4>
                <p className="text-xs text-slate-300 mt-1">
                  There are {allTiles.length} members currently in this call. Choose whether to leave the call running or end it for everyone.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-[11px] text-slate-300">
              {isVoiceOnly ? (
                <span>
                  <strong>Voice Call Link Rule:</strong> Ending for everyone closes this call permanently and disables the join link.
                </span>
              ) : (
                <span>
                  <strong>Video Meeting Link Rule:</strong> Even if ended for everyone, teammates can rejoin again later using this same video call link (<span className="font-mono text-indigo-300">{activeCall.call_id}</span>).
                </span>
              )}
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => handleHangup(false)}
                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center justify-center gap-2"
              >
                Just Leave Call (Keep Active for Others)
              </button>
              <button
                type="button"
                onClick={() => handleHangup(true)}
                className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center justify-center gap-2"
              >
                <PhoneOff className="w-4 h-4" /> End Call for Everyone
              </button>
              <button
                type="button"
                onClick={() => setLeaveConfirmOpen(false)}
                className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 font-bold text-xs"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

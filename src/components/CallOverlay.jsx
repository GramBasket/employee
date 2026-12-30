import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Captions,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Hand,
  Headphones,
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
  Unlock,
  UserMinus,
  Users,
  Video,
  VideoOff,
  Volume2,
  X,
} from "lucide-react";
import { actOnCallSession, fetchCallIceServers } from "../services/api";
import {
  startIncomingCallRingtone,
  stopIncomingCallRingtone,
  testSpeakerOutput,
} from "../utils/sound";

// Clean singleton handoff so the pre-warmed MediaStream from Call Lobby transfers into CallOverlay in 0ms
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
const REACTION_EMOJIS = ["💖", "👍", "🎉", "👏", "😂", "😮", "🔥"];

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
    width: highRes ? { ideal: 960, max: 1280 } : { ideal: 480, max: 640 },
    height: highRes ? { ideal: 540, max: 720 } : { ideal: 270, max: 360 },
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
  muted = false,
  peerMicOff = false,
  isHost = false,
  speakerId = "",
  holdActive = false,
  canModerate = false,
  onMutePeer,
  onRemovePeer,
}) {
  const level = useAudioLevel(stream, !peerMicOff);
  const speaking = !peerMicOff && level > 12;

  return (
    <div
      className={`relative rounded-3xl p-5 sm:p-6 bg-slate-900/90 border transition-all duration-200 flex flex-col items-center justify-center gap-3 text-center ${
        speaking
          ? "border-emerald-400 ring-4 ring-emerald-500/35 shadow-xl shadow-emerald-950/50 scale-[1.01]"
          : "border-slate-700/80"
      }`}
    >
      {!muted && stream && (
        <RemoteAudioSink stream={stream} speakerId={speakerId} muted={holdActive} trackVer={trackVer} />
      )}
      <div className="relative">
        {speaking && (
          <span className="absolute -inset-2 rounded-full border-2 border-emerald-400/70 animate-ping pointer-events-none" />
        )}
        <div
          className={`w-20 h-20 rounded-full flex items-center justify-center text-2xl font-extrabold text-white shadow-lg transition-transform ${
            speaking
              ? "bg-gradient-to-br from-emerald-500 to-teal-600 scale-105"
              : "bg-gradient-to-br from-brand-600 to-indigo-700"
          }`}
        >
          {label.replace(/^You\s*\(/, "").slice(0, 2).toUpperCase()}
        </div>
        <span
          className={`absolute -bottom-1 -right-1 w-7 h-7 rounded-full border-2 border-slate-900 flex items-center justify-center ${
            peerMicOff ? "bg-rose-600 text-white" : "bg-emerald-600 text-white"
          }`}
        >
          {peerMicOff ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
        </span>
      </div>

      <div className="space-y-1">
        <div className="font-extrabold text-sm text-white flex items-center justify-center gap-2">
          <span>{label}</span>
          {isHost && (
            <span className="px-1.5 py-0.5 rounded bg-indigo-500/30 border border-indigo-400/50 text-[9px] text-indigo-200 uppercase">
              Host
            </span>
          )}
        </div>
        <div className="text-[11px] text-slate-400 flex items-center justify-center gap-1.5">
          <SpeakingEqualizer active={speaking} />
          <span>{peerMicOff ? "Muted" : speaking ? "Speaking..." : stream ? "Connected" : "In Call"}</span>
        </div>
      </div>

      {canModerate && !muted && (
        <div className="flex items-center gap-1.5 pt-1">
          <button
            type="button"
            onClick={onMutePeer}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-200"
          >
            Mute
          </button>
          <button
            type="button"
            onClick={onRemovePeer}
            className="px-2.5 py-1 rounded-lg bg-rose-900/60 hover:bg-rose-700 text-[10px] font-bold text-rose-100"
          >
            Remove
          </button>
        </div>
      )}
    </div>
  );
}

function VideoTile({
  stream,
  trackVer = 0,
  label,
  muted = false,
  pinned = false,
  handRaised = false,
  peerMicOff = false,
  peerCamOff = false,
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
    stream && stream.getVideoTracks().some((t) => t.readyState === "live" && t.enabled) && !peerCamOff;

  return (
    <div
      className={`relative rounded-2xl overflow-hidden bg-slate-900 border transition-all duration-200 ${
        speaking
          ? "border-emerald-400 ring-4 ring-emerald-500/35"
          : pinned
          ? "border-indigo-400 ring-2 ring-indigo-500/40"
          : "border-slate-700"
      } ${pinned ? "h-full min-h-[260px] sm:min-h-[340px]" : "aspect-video"} flex items-center justify-center group`}
    >
      {stream && (
        <video
          ref={ref}
          autoPlay
          playsInline
          muted={muted}
          className={`w-full h-full object-cover ${hasLiveVideo ? "" : "opacity-0 absolute"} ${
            isLocal && effectMode === "indigo_studio"
              ? "ring-8 ring-indigo-500/40"
              : isLocal && effectMode === "grambasket_frame"
              ? "ring-8 ring-emerald-500/40"
              : ""
          }`}
        />
      )}
      {!hasLiveVideo && (
        <div className="flex flex-col items-center gap-2 z-10">
          <div
            className={`w-16 h-16 rounded-full flex items-center justify-center text-xl font-extrabold text-white ${
              speaking
                ? "bg-emerald-600 ring-4 ring-emerald-400/50 animate-pulse"
                : "bg-indigo-700"
            }`}
          >
            {label.replace(/^You\s*\(/, "").slice(0, 2).toUpperCase()}
          </div>
          <span className="text-[11px] text-slate-400 font-semibold">
            {stream ? "Camera Off" : "Listener / Stage"}
          </span>
        </div>
      )}

      <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 z-10">
        {handRaised && (
          <span className="px-2 py-1 rounded-lg bg-amber-400 text-slate-950 font-extrabold text-[10px] inline-flex items-center gap-1 shadow">
            <Hand className="w-3 h-3" /> Raised
          </span>
        )}
        {peerMicOff ? (
          <span className="p-1.5 rounded-lg bg-rose-600/90 text-white" title="Muted">
            <MicOff className="w-3 h-3" />
          </span>
        ) : (
          <span className="px-2 py-1 rounded-lg bg-slate-950/75 flex items-center">
            <SpeakingEqualizer active={speaking} />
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
      <div className="absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-slate-950/80 text-white text-[11px] font-bold flex items-center gap-1.5 z-10">
        <span>{label}</span>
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
  const [dockPopover, setDockPopover] = useState(""); // "" | "mic" | "cam" | "reactions" | "more"
  const [sidePanel, setSidePanel] = useState(""); // "" | "chat" | "people" | "effects" | "devices"
  const [inCallMsgs, setInCallMsgs] = useState([]);
  const [inCallDraft, setInCallDraft] = useState("");
  const [floatingReactions, setFloatingReactions] = useState([]);
  const [remotePeers, setRemotePeers] = useState({});
  const [rosterMap, setRosterMap] = useState({});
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

  const rawCamStreamRef = useRef(null);
  const localStreamRef = useRef(null);
  const canvasStopRef = useRef(null);
  const screenStreamRef = useRef(null);
  const peersRef = useRef({});
  const pendingIceRef = useRef({});
  const makingOfferRef = useRef({});
  const localReadyRef = useRef(false);
  const iceServersRef = useRef(RTC_CONFIG.iceServers);
  const recognitionRef = useRef(null);

  const myId = profile?.id;
  const isVoiceOnly = activeCall?.call_type === "audio";
  const isHost = Boolean(activeCall && activeCall.initiator === myId);
  const localAudioLevel = useAudioLevel(localStreamState, micOn);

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
    localReadyRef.current = false;
    setRemotePeers({});
    setRosterMap({});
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
    setInCallMsgs([]);
    setSidePanel("");
    setDockPopover("");
    setHostNotice("");
  };

  useEffect(() => {
    if (!activeCall) {
      setCallElapsedSecs(0);
      return undefined;
    }
    setRoomLocked(Boolean(activeCall.is_locked));
    if (Array.isArray(activeCall.active_roster)) {
      const next = {};
      activeCall.active_roster.forEach((p) => {
        if (p?.id) next[p.id] = p;
      });
      setRosterMap(next);
    }
    const t = setInterval(() => setCallElapsedSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [activeCall?.call_id]);

  // Loud Teams-style separate ringtone for Voice vs Video calls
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
      const s = pc.getSenders().find((x) => x.track?.kind === "video");
      if (s && newTrack) s.replaceTrack(newTrack);
    });
  };

  // Apply background blur / visual studio framing via Canvas MediaStream
  const applyBackgroundEffect = async (effectId) => {
    setBgEffect(effectId);
    if (isVoiceOnly || screenSharing) return;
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
        // Soft edge blur surrounding center subject focus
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
      prewarmed.getVideoTracks().forEach((t) => {
        t.enabled = Boolean(wantVideo && initialCam);
      });
      setLocalStreamState(prewarmed);
      setMicOn(initialMic);
      setCamOn(Boolean(wantVideo && initialCam && prewarmed.getVideoTracks().length > 0));
      refreshDevices();
      return prewarmed;
    }

    if (localStreamRef.current && !micId && !camId) return localStreamRef.current;
    const activeCount = (activeCall?.active_participant_ids || []).length || 1;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: buildAudioConstraints(micId),
        video: wantVideo ? getAdaptiveVideoConstraints(activeCount, camId) : false,
      });
      stream.getAudioTracks().forEach((t) => {
        t.enabled = initialMic;
      });
      stream.getVideoTracks().forEach((t) => {
        t.enabled = initialCam;
      });
      rawCamStreamRef.current = stream;
      localStreamRef.current = stream;
      setLocalStreamState(stream);
      setMicOn(initialMic);
      setCamOn(Boolean(wantVideo && initialCam && stream.getVideoTracks().length > 0));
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
        offerToReceiveVideo: !isVoiceOnly,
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
    // Large-meeting safeguard: cap simultaneous WebRTC full-mesh video connections at MAX_FULL_MESH_VIDEO_PEERS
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
      stream.getTracks().forEach((track) => {
        const already = pc.getSenders().some((s) => s.track === track);
        if (!already) pc.addTrack(track, stream);
      });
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
        const cloned = new MediaStream(incoming.getTracks());
        setRemotePeers((prev) => ({
          ...prev,
          [peerId]: {
            stream: cloned,
            trackVer: (prev[peerId]?.trackVer || 0) + 1,
            name: prev[peerId]?.name || rosterMap[peerId]?.full_name || peerName,
            micOn: prev[peerId]?.micOn ?? true,
            camOn: prev[peerId]?.camOn ?? true,
            handRaised: prev[peerId]?.handRaised ?? false,
          },
        }));
      };
      bumpPeer();
      if (evt.track) {
        evt.track.onunmute = bumpPeer;
        evt.track.onended = bumpPeer;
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
      if (initEffect !== "none" && activeCall.call_type === "video") {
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

    if (ev.call?.call_id === activeCall.call_id) {
      if (Array.isArray(ev.call.active_roster)) {
        const next = {};
        ev.call.active_roster.forEach((p) => {
          if (p?.id) next[p.id] = p;
        });
        setRosterMap(next);
      }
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
        setRosterMap((prev) => {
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
          if (ev.media_state.chatMessage) {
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
            setRemotePeers((prev) => ({
              ...prev,
              [fromId]: {
                ...(prev[fromId] || { name: ev.from_full_name || `Member #${fromId}` }),
                ...ev.media_state,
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
  }, [wsClient, activeCall?.call_id, lastWsEvent]);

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

  const toggleCam = () => {
    if (isVoiceOnly) return;
    const tracks = localStreamRef.current?.getVideoTracks() || [];
    const next = !camOn;
    tracks.forEach((t) => {
      t.enabled = next;
    });
    setCamOn(next);
    broadcastMediaState({ camOn: next });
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
        video: !isVoiceOnly ? getAdaptiveVideoConstraints(count, camId) : false,
      });
      fresh.getAudioTracks().forEach((t) => {
        t.enabled = micOn;
      });
      fresh.getVideoTracks().forEach((t) => {
        t.enabled = camOn;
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
          if (s) s.replaceTrack(newAudio);
        }
        if (newVideo && !screenSharing && !isVoiceOnly) {
          const s = pc.getSenders().find((x) => x.track?.kind === "video");
          if (s) s.replaceTrack(newVideo);
        }
      });
      if (bgEffect !== "none" && !isVoiceOnly) {
        await applyBackgroundEffect(bgEffect);
      }
    } catch {
      setCallErr("Could not switch audio/video device.");
    }
  };

  const toggleScreenShare = async () => {
    if (isVoiceOnly) return;
    if (screenSharing) {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      const camTrack = localStreamRef.current?.getVideoTracks()?.[0] || null;
      if (camTrack) replaceOutgoingVideoTrack(camTrack);
      setScreenSharing(false);
      if (pinnedId === "local") setPinnedId(null);
      broadcastMediaState({ screenSharing: false });
      return;
    }
    try {
      const disp = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const screenTrack = disp.getVideoTracks()[0];
      screenStreamRef.current = disp;
      Object.values(peersRef.current).forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === "video");
        if (sender) sender.replaceTrack(screenTrack);
        else pc.addTrack(screenTrack, disp);
      });
      screenTrack.onended = () => {
        setScreenSharing(false);
        const camTrack = localStreamRef.current?.getVideoTracks()?.[0] || null;
        if (camTrack) replaceOutgoingVideoTrack(camTrack);
        broadcastMediaState({ screenSharing: false });
      };
      setScreenSharing(true);
      setPinnedId("local");
      broadcastMediaState({ screenSharing: true });
    } catch {
      setCallErr("Screen sharing was cancelled or blocked.");
    }
  };

  const sendInCallChat = (e) => {
    e.preventDefault();
    const txt = inCallDraft.trim();
    if (!txt || !activeCall?.call_id) return;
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
    const base =
      window.location.protocol === "file:"
        ? activeCall.call_id
        : `${window.location.origin}/meet/${encodeURIComponent(activeCall.call_id)}`;
    navigator.clipboard?.writeText?.(base);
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

  const handleHangup = async (endForAll = false) => {
    const cid = activeCall?.call_id;
    cleanupMedia();
    if (cid) {
      await actOnCallSession(
        token,
        cid,
        endForAll || (isHost && !activeCall?.is_group) ? "end" : "leave"
      ).catch(() => {});
    }
    onCallEnded?.();
  };

  // Combine WebRTC remote streams + large-room roster members ABOVE conditional returns (React Hooks rule!)
  const allTiles = useMemo(() => {
    if (!activeCall) return [];
    const map = new Map();
    map.set("local", {
      id: "local",
      stream:
        !isVoiceOnly && screenSharing && screenStreamRef.current
          ? screenStreamRef.current
          : localStreamState,
      label: `You (${profile?.full_name || "Me"})${screenSharing ? " • Presenting" : ""}`,
      muted: true,
      isLocal: true,
      handRaised,
      peerMicOff: !micOn || onHold,
      peerCamOff: isVoiceOnly || (!camOn && !screenSharing),
      isHost,
    });
    Object.entries(remotePeers).forEach(([pid, info]) => {
      map.set(String(pid), {
        id: String(pid),
        stream: info.stream,
        trackVer: info.trackVer || 0,
        label: `${info.name}${info.screenSharing ? " • Presenting" : ""}`,
        muted: false,
        isLocal: false,
        handRaised: Boolean(info.handRaised),
        peerMicOff: info.micOn === false,
        peerCamOff: isVoiceOnly || info.camOn === false,
        isHost: activeCall.initiator === Number(pid),
      });
    });
    Object.values(rosterMap).forEach((p) => {
      const key = String(p.id);
      if (p.id !== myId && !map.has(key)) {
        map.set(key, {
          id: key,
          stream: null,
          label: p.full_name || `Member #${p.id}`,
          muted: false,
          isLocal: false,
          handRaised: false,
          peerMicOff: true,
          peerCamOff: true,
          isHost: activeCall.initiator === p.id,
        });
      }
    });
    return Array.from(map.values());
  }, [
    activeCall,
    isVoiceOnly,
    screenSharing,
    localStreamState,
    profile?.full_name,
    handRaised,
    micOn,
    camOn,
    onHold,
    isHost,
    remotePeers,
    rosterMap,
    myId,
  ]);

  if (incomingCall && !activeCall) {
    const isIncVideo = incomingCall.call_type === "video";
    return (
      <div className="fixed bottom-4 left-3 right-3 sm:left-auto sm:right-5 sm:w-80 z-[60] bg-slate-900 text-white rounded-2xl border border-indigo-500/60 shadow-2xl p-4 space-y-3">
        <div className="flex items-center gap-3">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center animate-pulse shrink-0 ${
              isIncVideo ? "bg-brand-600" : "bg-emerald-600"
            }`}
          >
            {isIncVideo ? <Video className="w-5 h-5" /> : <Phone className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <div
              className={`text-[10px] uppercase font-extrabold tracking-wider ${
                isIncVideo ? "text-indigo-300" : "text-emerald-400"
              }`}
            >
              {isIncVideo ? "Incoming Video Meeting" : "Incoming Voice Call"}
            </div>
            <div className="font-extrabold text-sm truncate">
              {incomingCall.initiator_name || incomingCall.title}
            </div>
            <div className="text-[11px] text-slate-300 truncate">{incomingCall.title}</div>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={async () => {
              await actOnCallSession(token, incomingCall.call_id, "decline").catch(() => {});
              onClearIncoming?.();
            }}
            className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 font-bold text-xs flex items-center justify-center gap-1"
          >
            <PhoneOff className="w-3.5 h-3.5" /> Decline
          </button>
          <button
            type="button"
            onClick={async () => {
              const joined = await actOnCallSession(token, incomingCall.call_id, "accept").catch(() => incomingCall);
              onAcceptIncoming?.(joined || incomingCall);
            }}
            className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 font-bold text-xs flex items-center justify-center gap-1"
          >
            {isIncVideo ? <Video className="w-3.5 h-3.5" /> : <Phone className="w-3.5 h-3.5" />}
            Accept
          </button>
        </div>
      </div>
    );
  }

  if (!activeCall) return null;

  const totalPages = Math.max(1, Math.ceil(allTiles.length / TILES_PER_PAGE));
  const safePage = Math.min(gridPage, totalPages - 1);
  const pagedTiles = allTiles.slice(safePage * TILES_PER_PAGE, (safePage + 1) * TILES_PER_PAGE);
  const spotlightTile = !isVoiceOnly && pinnedId ? allTiles.find((t) => t.id === pinnedId) : null;
  const sideTiles = spotlightTile ? pagedTiles.filter((t) => t.id !== spotlightTile.id) : pagedTiles;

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

  if (minimized) {
    return (
      <div className="fixed bottom-4 right-4 z-[60] bg-slate-900 text-white rounded-2xl border border-slate-700 shadow-2xl px-4 py-3 flex items-center gap-3">
        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
        <div className="text-xs font-bold truncate max-w-[160px]">
          {activeCall.title} ({mins}:{secs})
        </div>
        <button type="button" onClick={() => setMinimized(false)} className="p-1.5 rounded-lg hover:bg-white/10">
          <Maximize2 className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => handleHangup(false)} className="p-1.5 rounded-lg bg-rose-600 hover:bg-rose-700">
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
            <div className="text-[11px] text-slate-400 flex items-center gap-2">
              <span className="font-mono text-slate-200">{activeCall.call_id}</span>
              <span>•</span>
              <span className="font-mono">{mins}:{secs}</span>
              <span>•</span>
              <span>{allTiles.length} connected</span>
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
          <button
            type="button"
            onClick={() => setMinimized(true)}
            className="p-2 rounded-full bg-white/10 hover:bg-white/20"
            title="Minimize"
          >
            <Minimize2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {(callErr || hostNotice) && (
        <div className="mt-2 px-4 py-2 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-200 text-xs font-semibold text-center">
          {hostNotice || callErr}
        </div>
      )}

      {/* Stage */}
      <div className="flex-1 min-h-0 flex gap-3 py-3 overflow-hidden relative">
        {/* Floating Emoji Reactions Layer */}
        {floatingReactions.length > 0 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center gap-4 z-30">
            {floatingReactions.map((r) => (
              <div
                key={r.id}
                className="animate-bounce px-3 py-1.5 rounded-full bg-black/70 border border-white/15 text-base shadow-lg flex items-center gap-1.5"
              >
                <span>{r.emoji}</span>
                <span className="text-[10px] font-bold text-slate-300">{r.sender}</span>
              </div>
            ))}
          </div>
        )}

        {/* Live Captions Banner */}
        {captionsOn && captionText && (
          <div className="pointer-events-none absolute inset-x-6 bottom-3 z-20 flex justify-center">
            <div className="max-w-2xl px-4 py-2 rounded-xl bg-black/80 border border-white/15 text-xs sm:text-sm font-medium text-white shadow-xl text-center">
              {captionText}
            </div>
          </div>
        )}

        <div className="flex-1 min-w-0 overflow-y-auto flex flex-col justify-center gap-3">
          {isVoiceOnly ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 max-w-4xl mx-auto w-full my-auto">
              {pagedTiles.map((t) => (
                <VoiceParticipantCard
                  key={t.id}
                  stream={t.stream}
                  trackVer={t.trackVer || 0}
                  label={t.label}
                  muted={t.muted}
                  peerMicOff={t.peerMicOff}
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
                  onRemovePeer={() =>
                    actOnCallSession(token, activeCall.call_id, "remove", {
                      target_employee_id: Number(t.id),
                    }).catch(() => {})
                  }
                />
              ))}
            </div>
          ) : spotlightTile ? (
            <div className="flex-1 grid lg:grid-cols-[1fr_240px] gap-3 min-h-0">
              <VideoTile
                {...spotlightTile}
                pinned
                speakerId={selectedSpeaker}
                effectMode={bgEffect}
                onPin={() => setPinnedId(null)}
              />
              <div className="flex lg:flex-col gap-2 overflow-auto">
                {sideTiles.map((t) => (
                  <VideoTile
                    key={t.id}
                    {...t}
                    speakerId={selectedSpeaker}
                    effectMode={bgEffect}
                    onPin={() => setPinnedId(t.id)}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 my-auto">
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

        {/* Drawer: Chat / People / Effects / Devices */}
        {sidePanel && (
          <div className="fixed inset-x-3 bottom-24 top-16 lg:static lg:inset-auto lg:w-80 rounded-2xl bg-[#25272c] border border-white/15 flex flex-col overflow-hidden shrink-0 z-30 shadow-2xl">
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between text-xs font-extrabold">
              <span>
                {sidePanel === "chat"
                  ? "In-Call Messages"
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
                <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
                  {inCallMsgs.length === 0 ? (
                    <div className="text-slate-400 text-center py-8">No messages yet.</div>
                  ) : (
                    inCallMsgs.map((m) => (
                      <div key={m.id} className="bg-white/5 rounded-xl p-2.5">
                        <div className="text-[10px] text-slate-400 font-bold">
                          {m.sender} • {m.ts}
                        </div>
                        <div className="mt-0.5 text-slate-100">{m.text}</div>
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={sendInCallChat} className="p-2.5 border-t border-white/10 flex gap-1.5">
                  <input
                    value={inCallDraft}
                    onChange={(e) => setInCallDraft(e.target.value)}
                    placeholder="Send message to everyone..."
                    className="flex-1 px-3 py-2 rounded-xl bg-black/30 text-xs outline-none border border-white/10"
                  />
                  <button type="submit" className="p-2 rounded-xl bg-brand-600">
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
                  placeholder="Search participants..."
                  className="w-full px-3 py-1.5 rounded-xl bg-black/30 border border-white/10 text-xs outline-none"
                />

                <div className="space-y-1.5">
                  {allTiles
                    .filter(
                      (t) =>
                        !peopleSearch.trim() ||
                        t.label.toLowerCase().includes(peopleSearch.toLowerCase())
                    )
                    .map((t) => (
                      <div
                        key={t.id}
                        className="px-3 py-2 rounded-xl bg-white/5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-bold truncate">{t.label}</div>
                          {t.isHost && <div className="text-[9px] text-indigo-300">Meeting Host</div>}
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

      {/* Google Meet Dock & Floating Split-Pill Quick Menus */}
      <div className="pt-2 flex flex-col items-center relative">
        {/* Popover Above Dock (Exact Screenshot 1 & 2 UX!) */}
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
              title="Test Speaker"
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

            <button
              type="button"
              onClick={() => {
                setDockPopover("");
                refreshDevices();
                setSidePanel("devices");
              }}
              className="p-1.5 rounded-full hover:bg-white/15"
              title="Video settings"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        )}

        {dockPopover === "reactions" && (
          <div className="mb-2.5 px-3 py-2 rounded-full bg-[#27292e] border border-white/15 shadow-2xl flex items-center gap-2">
            {REACTION_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => sendReaction(em)}
                className="text-xl hover:scale-125 transition px-1"
              >
                {em}
              </button>
            ))}
          </div>
        )}

        {dockPopover === "more" && (
          <div className="mb-2.5 w-60 rounded-2xl bg-[#27292e] border border-white/15 shadow-2xl p-2 space-y-1 text-xs">
            <button
              type="button"
              onClick={() => {
                setDockPopover("");
                setSidePanel((p) => (p === "chat" ? "" : "chat"));
              }}
              className="w-full text-left px-3 py-2 rounded-xl hover:bg-white/10 font-bold flex items-center gap-2.5"
            >
              <MessageSquare className="w-4 h-4" /> In-call messages
            </button>
            <button
              type="button"
              onClick={() => {
                setDockPopover("");
                setSidePanel((p) => (p === "people" ? "" : "people"));
              }}
              className="w-full text-left px-3 py-2 rounded-xl hover:bg-white/10 font-bold flex items-center gap-2.5"
            >
              <Users className="w-4 h-4" /> People &amp; Host controls ({allTiles.length})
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

        {/* Main Floating Google Meet Control Pill */}
        <div className="px-3 py-2 rounded-3xl bg-[#27292e] border border-white/10 shadow-2xl flex flex-wrap items-center justify-center gap-2">
          {/* Mic Split Pill [ ^ | Mic ] */}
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
          ) : (
            <>
              {/* Camera Split Pill [ ^ | Cam ] */}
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
                  title={camOn ? "Turn off camera" : "Turn on camera"}
                >
                  {camOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                </button>
              </div>

              {/* Screen Share */}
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

          {/* Emoji Reactions */}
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

          {/* Live Captions */}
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

          {/* Raise Hand */}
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

          {/* More Menu (Chat, People & Host Controls, Devices) */}
          <button
            type="button"
            onClick={() => setDockPopover((p) => (p === "more" ? "" : "more"))}
            className={`p-3 rounded-full transition ${
              dockPopover === "more" || sidePanel ? "bg-indigo-600" : "bg-[#34373e] hover:bg-white/15"
            }`}
            title="More options (Chat, People, Host Controls)"
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          {/* End / Leave Call Pill */}
          <button
            type="button"
            onClick={() => handleHangup(false)}
            className="px-5 py-3 rounded-full bg-[#ea4335] hover:bg-rose-600 text-white font-bold inline-flex items-center justify-center shadow-lg"
            title="Leave call"
          >
            <PhoneOff className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

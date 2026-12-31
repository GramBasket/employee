/**
 * Distinct original synthesized sound suite for GramBasket Employee Hub:
 * 1. Notification chime (`/sounds/gbt_employee_chime.wav`)
 * 2. Incoming Voice Call ringtone (`/sounds/gbt_voice_ring.wav`)
 * 3. Incoming Video Call / Meeting ringtone (`/sounds/gbt_video_ring.wav`)
 */
const SOUND_KEY = "gbt_emp_sound_enabled_v1";

let audioCtx = null;
let ringInterval = null;
let activeRingAudio = null;
let ringbackInterval = null;

function getAudioContext() {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

if (typeof window !== "undefined") {
  const unlockAudio = () => {
    try {
      const ctx = getAudioContext();
      if (ctx && ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
    } catch {
      // ignore
    }
  };
  window.addEventListener("pointerdown", unlockAudio, { once: true, passive: true });
  window.addEventListener("keydown", unlockAudio, { once: true, passive: true });
}

export function isSoundEnabled() {
  try {
    const val = localStorage.getItem(SOUND_KEY);
    return val === null ? true : val === "true";
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled) {
  try {
    localStorage.setItem(SOUND_KEY, enabled ? "true" : "false");
  } catch {
    // ignore
  }
}

function playTone(freq, duration = 0.18, type = "sine", volume = 0.055, delay = 0) {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  } catch {
    // ignore autoplay restriction
  }
}

function resolveSoundPath(fileName) {
  if (typeof window !== "undefined" && window.location?.protocol === "file:") {
    return `./sounds/${fileName}`;
  }
  return `/sounds/${fileName}`;
}

export function playEmployeeNotificationChime(force = false) {
  if (!force && !isSoundEnabled()) return;
  try {
    if (typeof Audio !== "undefined") {
      const audio = new Audio(resolveSoundPath("gbt_employee_chime.wav"));
      audio.volume = 1.0;
      const p = audio.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {
          playTone(659.25, 0.18, "sine", 0.045, 0);
          playTone(987.77, 0.28, "sine", 0.05, 0.11);
        });
      }
      return;
    }
  } catch {
    // fallback below
  }
  playTone(659.25, 0.18, "sine", 0.045, 0);
  playTone(987.77, 0.28, "sine", 0.05, 0.11);
}

/**
 * Tests any selected audio output sink (`HTMLMediaElement.setSinkId`) cleanly.
 */
export async function testSpeakerOutput(sinkId = "") {
  try {
    const audio = new Audio(resolveSoundPath("gbt_employee_chime.wav"));
    audio.volume = 1.0;
    if (sinkId && typeof audio.setSinkId === "function") {
      await audio.setSinkId(sinkId).catch(() => {});
    }
    await audio.play();
    return true;
  } catch {
    playEmployeeNotificationChime(true);
    return false;
  }
}

export function startIncomingCallRingtone(callType = "video", sinkId = "") {
  stopIncomingCallRingtone();
  if (!isSoundEnabled()) return;
  const isVideo = callType === "video";
  const file = isVideo ? "gbt_video_ring.wav" : "gbt_voice_ring.wav";
  const repeatMs = isVideo ? 1900 : 1800;

  const playLoudSynthFallback = () => {
    // Rich, loud multi-tone caller tune so incoming calls are unmistakable even if WAV is blocked
    if (isVideo) {
      playTone(587.33, 0.24, "triangle", 0.24, 0.0);
      playTone(783.99, 0.24, "triangle", 0.24, 0.14);
      playTone(987.77, 0.28, "triangle", 0.26, 0.28);
      playTone(1174.66, 0.42, "triangle", 0.28, 0.44);
    } else {
      playTone(440.0, 0.26, "triangle", 0.25, 0.0);
      playTone(554.37, 0.26, "triangle", 0.25, 0.18);
      playTone(659.25, 0.36, "triangle", 0.26, 0.38);
    }
  };

  const playOnce = () => {
    try {
      const audio = new Audio(resolveSoundPath(file));
      activeRingAudio = audio;
      audio.volume = 1.0;
      if (sinkId && typeof audio.setSinkId === "function") {
        audio.setSinkId(sinkId).catch(() => {});
      }
      const p = audio.play();
      if (p && typeof p.catch === "function") {
        p.catch(playLoudSynthFallback);
      }
    } catch {
      playLoudSynthFallback();
    }
  };
  playOnce();
  ringInterval = setInterval(playOnce, repeatMs);
}

export function stopIncomingCallRingtone() {
  if (ringInterval) {
    clearInterval(ringInterval);
    ringInterval = null;
  }
  if (activeRingAudio) {
    try {
      activeRingAudio.pause();
      activeRingAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeRingAudio = null;
  }
}

/**
 * Warm, soft Teams-style outgoing ringback tone while waiting for recipients to answer.
 */
export function startOutgoingRingbackTone() {
  stopOutgoingRingbackTone();
  if (!isSoundEnabled()) return;
  const playPulse = () => {
    // Gentle warm two-note chord progression (E4 -> G#4 -> B4) so caller hears pleasant calling music
    playTone(329.63, 0.34, "sine", 0.032, 0.0);
    playTone(415.3, 0.36, "sine", 0.03, 0.14);
    playTone(493.88, 0.55, "sine", 0.028, 0.28);
  };
  playPulse();
  ringbackInterval = setInterval(playPulse, 2600);
}

export function stopOutgoingRingbackTone() {
  if (ringbackInterval) {
    clearInterval(ringbackInterval);
    ringbackInterval = null;
  }
}

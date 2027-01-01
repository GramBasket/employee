/**
 * Notification chime utility for GramBasket Employee Hub (`/sounds/gbt_employee_chime.wav`).
 */
const SOUND_KEY = "gbt_emp_sound_enabled_v1";

let audioCtx = null;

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

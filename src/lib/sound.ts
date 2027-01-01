// Pure Web Audio API ambient guqin background music + pentatonic SFX (zero external files, offline-safe).

const MUTE_KEY = "dust_and_tribulation_muted_v1";

// Chinese pentatonic D-mode (商羽宫角徵 — serene xianxia mood) in Hz
const PENTA = [293.66, 329.63, 392.0, 440.0, 493.88, 587.33, 659.25, 783.99];
const BASS = [146.83, 196.0, 220.0];

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let delayNode: DelayNode | null = null;
let delayFeedback: GainNode | null = null;
let droneGain: GainNode | null = null;
let droneOscA: OscillatorNode | null = null;
let droneOscB: OscillatorNode | null = null;
let melodyTimer: number | null = null;
let bgmRunning = false;
let stepIdx = 0;

const MOTIF = [0, 2, 3, 2, 4, 3, 1, 0, 3, 5, 4, 2, 3, 1, 2, 0];

export function isSoundMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean) {
  try {
    localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    // ignore
  }
  if (muted) {
    stopAmbientBgm();
  } else {
    startAmbientBgm();
  }
}

function ensureCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!audioCtx) {
    try {
      audioCtx = new AC();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.85;
      masterGain.connect(audioCtx.destination);

      // Gentle pavilion echo for guqin resonance
      delayNode = audioCtx.createDelay(1.0);
      delayNode.delayTime.value = 0.42;
      delayFeedback = audioCtx.createGain();
      delayFeedback.gain.value = 0.34;
      const delayFilter = audioCtx.createBiquadFilter();
      delayFilter.type = "lowpass";
      delayFilter.frequency.value = 1200;

      delayNode.connect(delayFilter);
      delayFilter.connect(delayFeedback);
      delayFeedback.connect(delayNode);
      delayFilter.connect(masterGain);
    } catch {
      return null;
    }
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function pluck(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  gainPeak: number,
  type: OscillatorType = "triangle",
  withEcho = false
) {
  if (!masterGain) return;
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const harmonic = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  harmonic.type = "sine";
  harmonic.frequency.setValueAtTime(freq * 2, now);

  filter.type = "lowpass";
  filter.frequency.setValueAtTime(freq * 3.8, now);
  filter.frequency.exponentialRampToValueAtTime(Math.max(180, freq * 1.1), now + duration);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(filter);
  harmonic.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain);
  if (withEcho && delayNode) {
    gain.connect(delayNode);
  }

  osc.start(now);
  harmonic.start(now);
  osc.stop(now + duration + 0.03);
  harmonic.stop(now + duration + 0.03);
}

function scheduleNextMelodyNote() {
  if (!bgmRunning || isSoundMuted()) return;
  const ctx = ensureCtx();
  if (!ctx) return;

  const noteIdx = MOTIF[stepIdx % MOTIF.length];
  const freq = PENTA[noteIdx];
  pluck(ctx, freq, 0, 2.6, 0.055, "triangle", true);

  // Occasional soft low fifth or high harmonic grace note
  if (stepIdx % 4 === 0) {
    const bassFreq = BASS[Math.floor(stepIdx / 4) % BASS.length];
    pluck(ctx, bassFreq, 0.05, 3.8, 0.04, "sine", true);
  } else if (Math.random() < 0.35) {
    const graceFreq = PENTA[Math.min(PENTA.length - 1, noteIdx + 2)];
    pluck(ctx, graceFreq, 0.65, 2.1, 0.028, "sine", true);
  }

  stepIdx += 1;
  const nextDelayMs = 1750 + Math.floor(Math.random() * 1400);
  melodyTimer = window.setTimeout(scheduleNextMelodyNote, nextDelayMs);
}

export function startAmbientBgm() {
  if (isSoundMuted() || bgmRunning) return;
  const ctx = ensureCtx();
  if (!ctx || !masterGain) return;

  bgmRunning = true;

  // Soft misty mountain drone pad (D3 + A3)
  try {
    droneGain = ctx.createGain();
    droneGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    droneGain.gain.linearRampToValueAtTime(0.018, ctx.currentTime + 2.2);

    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = "lowpass";
    droneFilter.frequency.value = 340;

    droneOscA = ctx.createOscillator();
    droneOscA.type = "sine";
    droneOscA.frequency.value = 146.83;

    droneOscB = ctx.createOscillator();
    droneOscB.type = "sine";
    droneOscB.frequency.value = 220.0;

    droneOscA.connect(droneFilter);
    droneOscB.connect(droneFilter);
    droneFilter.connect(droneGain);
    droneGain.connect(masterGain);

    droneOscA.start();
    droneOscB.start();
  } catch {
    // ignore duplicate start
  }

  scheduleNextMelodyNote();
}

export function stopAmbientBgm() {
  bgmRunning = false;
  if (melodyTimer !== null) {
    window.clearTimeout(melodyTimer);
    melodyTimer = null;
  }
  if (droneGain && audioCtx) {
    try {
      const now = audioCtx.currentTime;
      droneGain.gain.cancelScheduledValues(now);
      droneGain.gain.setTargetAtTime(0.0001, now, 0.2);
    } catch {
      // ignore
    }
  }
  const oldA = droneOscA;
  const oldB = droneOscB;
  droneOscA = null;
  droneOscB = null;
  droneGain = null;
  if (oldA || oldB) {
    window.setTimeout(() => {
      try {
        oldA?.stop();
        oldB?.stop();
      } catch {
        // ignore
      }
    }, 600);
  }
}

export function isAmbientPlaying(): boolean {
  return bgmRunning && !isSoundMuted();
}

/** Delicate wood/paper tick for tab switches */
export function playTap() {
  if (isSoundMuted()) return;
  const ctx = ensureCtx();
  if (!ctx) return;
  pluck(ctx, 392.0, 0, 0.09, 0.032, "sine");
}

/** Single warm guqin pluck for narrative choices */
export function playChoice(seed = 0) {
  if (isSoundMuted()) return;
  const ctx = ensureCtx();
  if (!ctx) return;
  const f = PENTA[Math.abs(seed) % 5];
  pluck(ctx, f, 0, 0.65, 0.06, "triangle", true);
}

/** Rising pentatonic arpeggio for realm breakthrough or supreme pill */
export function playBreakthrough() {
  if (isSoundMuted()) return;
  const ctx = ensureCtx();
  if (!ctx) return;
  [0, 2, 4, 5].forEach((idx, i) => {
    pluck(ctx, PENTA[idx], i * 0.1, 0.95, 0.065, "triangle", true);
  });
}

/** Crisp resonant bell chime for alchemy refining */
export function playPillChime(supreme = false) {
  if (isSoundMuted()) return;
  const ctx = ensureCtx();
  if (!ctx) return;
  if (supreme) {
    playBreakthrough();
    return;
  }
  pluck(ctx, 587.33, 0, 0.72, 0.055, "sine", true);
  pluck(ctx, 659.25, 0.09, 0.78, 0.04, "sine", true);
}

/** Soft metallic brush slash for duel rounds */
export function playSword() {
  if (isSoundMuted()) return;
  const ctx = ensureCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const bufferSize = Math.floor(ctx.sampleRate * 0.14);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 2.2);
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(1600, now);
  filter.frequency.exponentialRampToValueAtTime(420, now + 0.14);
  filter.Q.setValueAtTime(1.8, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.065, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain || ctx.destination);
  src.start(now);
}

/** Muted deep drum/gong pulse for major omens, betrayals, or deaths */
export function playOmen() {
  if (isSoundMuted()) return;
  const ctx = ensureCtx();
  if (!ctx) return;
  pluck(ctx, 146.83, 0, 1.1, 0.07, "sine", true);
}

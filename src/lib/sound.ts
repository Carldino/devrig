'use client';

/**
 * Zero-dependency 8-bit / 16-bit Web Audio API hardware & BIOS sound synthesizer.
 * Includes localStorage-backed mute state compatible with React useSyncExternalStore.
 */

const SFX_MUTED_STORAGE_KEY = 'devrig_sfx_muted_v1';
const SFX_MUTED_EVENT = 'devrig-sfx-muted-change';

let cachedMutedRaw: string | null = null;
let cachedMutedBool = false;

export function getSoundMutedSnapshot(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    const raw = window.localStorage.getItem(SFX_MUTED_STORAGE_KEY);
    if (raw === cachedMutedRaw) {
      return cachedMutedBool;
    }
    cachedMutedRaw = raw;
    cachedMutedBool = raw === 'true';
    return cachedMutedBool;
  } catch {
    return false;
  }
}

export function getSoundMutedServerSnapshot(): boolean {
  return false;
}

export function subscribeSoundMuted(callback: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === SFX_MUTED_STORAGE_KEY) {
      callback();
    }
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(SFX_MUTED_EVENT, callback);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(SFX_MUTED_EVENT, callback);
  };
}

export function setSoundMuted(muted: boolean): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    const serialized = muted ? 'true' : 'false';
    window.localStorage.setItem(SFX_MUTED_STORAGE_KEY, serialized);
    cachedMutedRaw = serialized;
    cachedMutedBool = muted;
    window.dispatchEvent(new Event(SFX_MUTED_EVENT));
  } catch {
    // Ignore storage errors
  }
}

export function toggleSoundMuted(): boolean {
  const next = !getSoundMutedSnapshot();
  setSoundMuted(next);
  return next;
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }
  if (getSoundMutedSnapshot()) {
    return null;
  }
  try {
    if (!sharedAudioCtx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) {
        return null;
      }
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function scheduleTone(
  ctx: AudioContext,
  options: {
    type: OscillatorType;
    freqStart: number;
    freqEnd?: number;
    startTime: number;
    duration: number;
    gain: number;
  },
): void {
  const osc = ctx.createOscillator();
  const gainNode = ctx.createGain();

  osc.type = options.type;
  osc.frequency.setValueAtTime(options.freqStart, options.startTime);
  if (options.freqEnd !== undefined && options.freqEnd !== options.freqStart) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, options.freqEnd),
      options.startTime + options.duration,
    );
  }

  gainNode.gain.setValueAtTime(0.0001, options.startTime);
  gainNode.gain.linearRampToValueAtTime(
    options.gain,
    options.startTime + 0.008,
  );
  gainNode.gain.exponentialRampToValueAtTime(
    0.0001,
    options.startTime + options.duration,
  );

  osc.connect(gainNode);
  gainNode.connect(ctx.destination);

  osc.start(options.startTime);
  osc.stop(options.startTime + options.duration + 0.01);
}

/**
 * Crisp mechanical click + latch snap when installing a part onto the rig.
 */
export function playInstallSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  // Initial mechanical contact click
  scheduleTone(ctx, {
    type: 'square',
    freqStart: 240,
    freqEnd: 480,
    startTime: now,
    duration: 0.04,
    gain: 0.09,
  });
  // Positive lock-in snap
  scheduleTone(ctx, {
    type: 'square',
    freqStart: 587.33, // D5
    freqEnd: 880, // A5
    startTime: now + 0.042,
    duration: 0.065,
    gain: 0.1,
  });
}

/**
 * Soft retro unlatch blip when removing a part from a slot.
 */
export function playRemoveSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  scheduleTone(ctx, {
    type: 'triangle',
    freqStart: 520,
    freqEnd: 310,
    startTime: now,
    duration: 0.055,
    gain: 0.11,
  });
  scheduleTone(ctx, {
    type: 'square',
    freqStart: 280,
    freqEnd: 170,
    startTime: now + 0.05,
    duration: 0.06,
    gain: 0.06,
  });
}

/**
 * Startup chime + subtle fan spin-up sweep when pressing POWER ON.
 */
export function playPowerOnSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  // Low fan / capacitor spin-up hum
  scheduleTone(ctx, {
    type: 'sawtooth',
    freqStart: 75,
    freqEnd: 185,
    startTime: now,
    duration: 0.34,
    gain: 0.045,
  });

  // 16-bit rising triad power chime (C5 -> E5 -> G5 -> C6)
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, index) => {
    scheduleTone(ctx, {
      type: 'square',
      freqStart: freq,
      startTime: now + 0.04 + index * 0.055,
      duration: 0.08,
      gain: 0.075,
    });
  });
}

/**
 * Authentic motherboard piezo speaker BIOS POST beep:
 * - Pass: 1 short crisp 1000Hz beep ("System Nominal")
 * - Fail: 1 long + 2 short lower-pitched error beeps
 */
export function playBiosBeep(passed: boolean): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  if (passed) {
    scheduleTone(ctx, {
      type: 'square',
      freqStart: 1020,
      startTime: now,
      duration: 0.13,
      gain: 0.095,
    });
    return;
  }

  // Error beep pattern: 1 long (300ms) + 2 short (120ms each)
  scheduleTone(ctx, {
    type: 'square',
    freqStart: 440,
    freqEnd: 415,
    startTime: now,
    duration: 0.28,
    gain: 0.1,
  });
  scheduleTone(ctx, {
    type: 'square',
    freqStart: 370,
    startTime: now + 0.36,
    duration: 0.12,
    gain: 0.095,
  });
  scheduleTone(ctx, {
    type: 'square',
    freqStart: 370,
    startTime: now + 0.54,
    duration: 0.14,
    gain: 0.095,
  });
}

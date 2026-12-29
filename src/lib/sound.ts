import { useGameStore } from '@/store/useGameStore';

/**
 * Zero-dependency Web Audio API hardware & BIOS sound synthesizer.
 * Reads `sfxEnabled` directly from `useGameStore.getState()`.
 */

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }
  if (!useGameStore.getState().sfxEnabled) {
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
  scheduleTone(ctx, {
    type: 'square',
    freqStart: 240,
    freqEnd: 480,
    startTime: now,
    duration: 0.04,
    gain: 0.09,
  });
  scheduleTone(ctx, {
    type: 'square',
    freqStart: 587.33,
    freqEnd: 880,
    startTime: now + 0.042,
    duration: 0.065,
    gain: 0.1,
  });
}

/**
 * Soft unlatch blip when removing a part from a slot.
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
  scheduleTone(ctx, {
    type: 'sawtooth',
    freqStart: 75,
    freqEnd: 185,
    startTime: now,
    duration: 0.34,
    gain: 0.045,
  });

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

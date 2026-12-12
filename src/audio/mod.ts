/**
 * Synthesized Web Audio cues scheduled on the effect's clock.
 *
 * Most effects pass cues through `defineCanvasEffect({ sound })` from
 * `@yrrrrrf/xolo/canvas`. Use {@linkcode createSound} directly in custom
 * `WelcomeEffect` implementations.
 *
 * @example
 * ```ts
 * import { createSound, type SoundCue } from "@yrrrrrf/xolo/audio";
 *
 * const whoosh: SoundCue = {
 *   at: 0.2, span: 1.2, gain: 0.12, attack: 0.3,
 *   voice: "noise", sweep: [400, 2400],
 * };
 * const player = createSound(true, 7, [whoosh]);
 * player.start(0); // from the first animation frame
 * player.dispose(); // when playback ends
 * ```
 *
 * @module
 */
import { randomFrom } from "../math/mod.ts";

/** One synthesized sound event, timed in seconds on the effect clock. */
export interface SoundCue {
  /** Start time in seconds since playback began. */
  at: number;
  /** Duration in seconds. */
  span: number;
  /** Peak volume, from 0 to 1. Kept low (around 0.1–0.2) because cues overlap. */
  gain: number;
  /** Seconds to reach peak volume. Capped at 70% of `span`. */
  attack: number;
  /** Oscillator wave, or filtered seeded noise. */
  voice: "triangle" | "sine" | "noise";
  /** Frequency in Hz, swept exponentially from start to end. For noise, the filter frequency. */
  sweep: readonly [from: number, to: number];
  /** Filter type for `"noise"` voices. Defaults to `"bandpass"`. */
  filter?: BiquadFilterType;
}

/** Plays a score of cues for one playback. */
export interface SoundPlayer {
  /** Schedule the cues, aligned to `elapsed` seconds. Only the first call has an effect. */
  start(elapsed: number): void;
  /** Fade out and stop any scheduled sound. */
  dispose(): void;
}

let audio: AudioContext | undefined;

function unlock(): AudioContext | undefined {
  try {
    const Audio = globalThis.AudioContext ??
      (globalThis as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Audio) return undefined;
    audio ??= new Audio();
    if (audio.state !== "running") void audio.resume().catch(() => {});
    return audio;
  } catch {
    return undefined;
  }
}

function noiseBuffer(context: AudioContext, seed: number): AudioBuffer {
  const buffer = context.createBuffer(
    1,
    context.sampleRate * 2,
    context.sampleRate,
  );
  const samples = buffer.getChannelData(0);
  const random = randomFrom(seed);
  for (let i = 0; i < samples.length; i++) samples[i] = random() * 2 - 1;
  return buffer;
}

function voice(
  context: AudioContext,
  cue: SoundCue,
  from: number,
  to: number,
  noise: AudioBuffer,
  output: AudioNode,
): AudioScheduledSourceNode {
  const gain = context.createGain();
  const silent = .0001;
  gain.gain.setValueAtTime(silent, from);
  gain.gain.exponentialRampToValueAtTime(
    cue.gain,
    from + Math.min(cue.attack, (to - from) * .7),
  );
  gain.gain.exponentialRampToValueAtTime(silent, to);
  gain.connect(output);

  const [start, end] = cue.sweep;
  if (cue.voice === "noise") {
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    source.buffer = noise;
    source.loop = true;
    filter.type = cue.filter ?? "bandpass";
    filter.Q.value = .72;
    filter.frequency.setValueAtTime(start, from);
    filter.frequency.exponentialRampToValueAtTime(end, to);
    source.connect(filter).connect(gain);
    return source;
  }

  const source = context.createOscillator();
  source.type = cue.voice;
  source.frequency.setValueAtTime(start, from);
  source.frequency.exponentialRampToValueAtTime(end, to);
  source.connect(gain);
  return source;
}

/**
 * Unlock on the initiating click and schedule cues from the first animation frame.
 *
 * Returns a silent player when `enabled` is `false` or Web Audio is unavailable.
 * `seed` makes noise voices deterministic.
 */
export function createSound(
  enabled: boolean,
  seed: number,
  score: readonly SoundCue[],
): SoundPlayer {
  const context = enabled ? unlock() : undefined;
  let cancel: (() => void) | undefined;

  return {
    start(elapsed: number): void {
      if (cancel || context?.state !== "running") return;
      const output = context.createGain();
      output.gain.value = .52;
      output.connect(context.destination);
      const noise = noiseBuffer(context, seed);
      const voices = new Set<AudioScheduledSourceNode>();
      const nextFrame = context.currentTime + .018;
      const start = nextFrame - elapsed;
      for (const cue of score) {
        const from = Math.max(nextFrame, start + cue.at);
        const end = start + cue.at + cue.span;
        if (end - from < .015) continue;
        const source = voice(context, cue, from, end, noise, output);
        voices.add(source);
        source.addEventListener("ended", () => {
          voices.delete(source);
          if (!voices.size) output.disconnect();
        }, { once: true });
        source.start(from);
        source.stop(end + .012);
      }
      if (!voices.size) output.disconnect();

      cancel = () => {
        const now = context.currentTime;
        output.gain.setValueAtTime(output.gain.value, now);
        output.gain.linearRampToValueAtTime(0, now + .035);
        for (const source of voices) source.stop(now + .04);
      };
    },
    dispose(): void {
      cancel?.();
      cancel = undefined;
    },
  };
}

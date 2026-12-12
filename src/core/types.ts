import type { Trigger } from "./trigger.ts";

/** Per-playback options for {@linkcode WelcomeController.play}. */
export interface PlayOptions {
  /** Seed passed to the effect for deterministic randomness. Random when omitted. */
  seed?: number;
  /** Allow the effect to play sound. Defaults to `false`; enable it from a user gesture. */
  sound?: boolean;
}

/** Everything an effect receives when it is prepared for one playback. */
export interface EffectContext {
  /** Full-viewport overlay element the effect mounts its visuals into. */
  stage: HTMLElement;
  /** Logo or artwork URL from {@linkcode WelcomeOptions.logo}, if any. */
  logo?: string | URL;
  /** Seed for deterministic randomness during this playback. */
  seed: number;
  /** Whether the effect may play sound. */
  sound: boolean;
  /** Aborted when the playback ends; cancel pending setup work with it. */
  signal: AbortSignal;
}

/** A prepared effect instance, driven once per animation frame. */
export interface EffectSession {
  /** Render the frame at `elapsed` seconds since playback started. */
  draw(elapsed: number): void;
  /** Release resources when playback ends, for any reason. */
  dispose?(): void;
}

/** A single clock in seconds controls visuals, reveal and optional sound. */
export interface WelcomeEffect {
  /** Total playback length in seconds. Must be greater than `revealAt`. */
  duration: number;
  /** Second at which the overlay opens and the target screen is revealed. */
  revealAt: number;
  /** Build the visuals for one playback. Must settle within `prepareTimeoutMs`. */
  prepare(context: EffectContext): EffectSession | Promise<EffectSession>;
}

/** An alternate screen revealed instead of the main content when its trigger fires. */
export interface HiddenScreen {
  /** The screen element, or a CSS selector for it. Start it with the `hidden` attribute. */
  content: HTMLElement | string;
  /** Input that selects this screen during playback. Omit to select it only programmatically. */
  trigger?: Trigger;
}

/** Configuration for {@linkcode createWelcome}. */
export interface WelcomeOptions {
  /** The main screen element, or a CSS selector for it. */
  content: HTMLElement | string;
  /** Logo or artwork URL handed to the effect. */
  logo?: string | URL;
  /** The effect to play. */
  effect: WelcomeEffect;
  /** Named alternate screens, each with an optional trigger. */
  hiddenScreens?: Readonly<Record<string, HiddenScreen>>;
  /** Document to mount into. Defaults to the content's document or the global one. */
  document?: Document;
  /** CSS background of the overlay until the reveal. Defaults to `"#000"`. */
  background?: string;
  /** Maximum time for `effect.prepare` before playback fails. Defaults to 4000 ms. */
  prepareTimeoutMs?: number;
  /** Skip playback when the user clicks or taps the stage. */
  skipOnClick?: boolean;
  /** Called once on the frame the cover opens and the target screen commits. */
  onReveal?: (screen: string) => void;
}

/**
 * Why a playback ended.
 *
 * - `"complete"`: the effect ran to its full duration.
 * - `"skipped"`: skipped by Escape, a stage click, `skip()`, or `playOnce`.
 * - `"reduced-motion"`: the user prefers reduced motion, so nothing played.
 * - `"interrupted"`: the page was hidden before or during playback.
 * - `"failed"`: the effect threw or took too long to prepare.
 * - `"replaced"`: a new `play()` call superseded this one.
 * - `"destroyed"`: the controller was destroyed.
 */
export type EndReason =
  | "complete"
  | "skipped"
  | "reduced-motion"
  | "interrupted"
  | "failed"
  | "replaced"
  | "destroyed";

/** Outcome of one playback. */
export interface PlayResult {
  /** The screen that is shown after playback: `"main"` or a hidden screen name. */
  screen: string;
  /** Why the playback ended. */
  reason: EndReason;
  /** The error behind a `"failed"` playback, when there is one. */
  error?: unknown;
}

/** Controls the welcome overlay created by {@linkcode createWelcome}. */
export interface WelcomeController {
  /** Play the effect. Resolves when playback ends, for any reason. */
  play(options?: PlayOptions): Promise<PlayResult>;
  /** End the current playback immediately with reason `"skipped"`. */
  skip(): void;
  /** Choose the screen to reveal. Returns `false` if unknown or already revealed. */
  selectScreen(screen: string): boolean;
  /** Return to the main screen after playback has ended. */
  showMain(): void;
  /** Feed an event to the hidden-screen triggers. Returns `true` if it selected a screen. */
  handleInput(event: Event): boolean;
  /** End any playback, remove listeners, and restore the screens' original state. */
  destroy(): void;
}

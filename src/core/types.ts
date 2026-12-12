import type { Trigger } from "./trigger.ts";

export interface PlayOptions {
  seed?: number;
  sound?: boolean;
}

export interface EffectContext {
  stage: HTMLElement;
  logo?: string | URL;
  seed: number;
  sound: boolean;
  signal: AbortSignal;
}

export interface EffectSession {
  draw(elapsed: number): void;
  dispose?(): void;
}

/** A single clock in seconds controls visuals, reveal and optional sound. */
export interface WelcomeEffect {
  duration: number;
  revealAt: number;
  prepare(context: EffectContext): EffectSession | Promise<EffectSession>;
}

export interface HiddenScreen {
  content: HTMLElement | string;
  trigger?: Trigger;
}

export interface WelcomeOptions {
  content: HTMLElement | string;
  logo?: string | URL;
  effect: WelcomeEffect;
  hiddenScreens?: Readonly<Record<string, HiddenScreen>>;
  document?: Document;
  background?: string;
  prepareTimeoutMs?: number;
  /** Skip playback when the user clicks or taps the stage. */
  skipOnClick?: boolean;
  /** Called once on the frame the cover opens and the target screen commits. */
  onReveal?: (screen: string) => void;
}

export type EndReason =
  | "complete"
  | "skipped"
  | "reduced-motion"
  | "interrupted"
  | "failed"
  | "replaced"
  | "destroyed";

export interface PlayResult {
  screen: string;
  reason: EndReason;
  error?: unknown;
}

export interface WelcomeController {
  play(options?: PlayOptions): Promise<PlayResult>;
  skip(): void;
  selectScreen(screen: string): boolean;
  showMain(): void;
  handleInput(event: Event): boolean;
  destroy(): void;
}

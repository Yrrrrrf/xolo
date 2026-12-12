import type { EffectContext, WelcomeEffect } from "../core/types.ts";
import { createSound, type SoundCue } from "../audio/mod.ts";
import { type CanvasStage, canvasStage, placeMark } from "./stage.ts";

/** State for drawing one frame. The canvas is already cleared and scaled. */
export interface CanvasFrame {
  /** Seconds since playback started. */
  elapsed: number;
  /** Stage width in CSS pixels. */
  width: number;
  /** Stage height in CSS pixels. */
  height: number;
  /** 2D context, scaled so drawing uses CSS pixels. */
  context: CanvasRenderingContext2D;
  /** The centered logo element. Position it with `placeMark`. */
  mark: HTMLImageElement;
}

/** What `setup` receives: the effect context plus the prepared canvas scene. */
export interface CanvasEffectContext extends EffectContext {
  /** The canvas scene created for this playback. */
  scene: CanvasStage;
  /** Shortcut for `scene.context`. */
  context: CanvasRenderingContext2D;
  /** Shortcut for `scene.mark`. */
  mark: HTMLImageElement;
}

/** Draws one frame. Called on every animation frame with a non-empty stage. */
export type CanvasDraw = (frame: CanvasFrame) => void;

/** A draw function plus optional cleanup, returned from `setup`. */
export interface CanvasEffectHandlers {
  /** Draws one frame. */
  draw: CanvasDraw;
  /** Called once when playback ends. */
  dispose?: () => void;
}

/** Definition passed to {@linkcode defineCanvasEffect}. */
export interface CanvasEffectDefinition {
  /** Total playback length in seconds. */
  duration: number;
  /** Second at which the target screen is revealed. */
  revealAt: number;
  /** CSS color of the drop-shadow glow around the mark, e.g. `"#65ff9b80"`. */
  glow: string;
  /** Sound cues, or a function building them from the context (e.g. from its seed). */
  sound?:
    | readonly SoundCue[]
    | ((context: EffectContext) => readonly SoundCue[]);
  /** Prepare per-playback state and return a draw function or handlers. */
  setup(
    context: CanvasEffectContext,
  ):
    | CanvasDraw
    | CanvasEffectHandlers
    | Promise<CanvasDraw | CanvasEffectHandlers>;
}

/** Build a canvas-based `WelcomeEffect` with managed DPR sizing, mark element, and sound lifecycle. */
export function defineCanvasEffect(
  definition: CanvasEffectDefinition,
): WelcomeEffect {
  const { duration, revealAt, glow, sound: score, setup } = definition;
  return {
    duration,
    revealAt,
    async prepare(options) {
      const cues = typeof score === "function" ? score(options) : score;
      const audio = cues
        ? createSound(options.sound, options.seed, cues)
        : undefined;
      try {
        const scene = await canvasStage(options, glow);
        placeMark(scene.mark, 0, 1);
        const result = await setup({
          ...options,
          scene,
          context: scene.context,
          mark: scene.mark,
        });
        options.signal.throwIfAborted();
        const drawFrame = typeof result === "function" ? result : result.draw;
        const customDispose = typeof result === "function"
          ? undefined
          : result.dispose;

        return {
          draw(elapsed) {
            audio?.start(elapsed);
            const { width, height } = scene.size();
            if (!width || !height) return;
            drawFrame({
              elapsed,
              width,
              height,
              context: scene.context,
              mark: scene.mark,
            });
          },
          dispose() {
            audio?.dispose();
            customDispose?.();
          },
        };
      } catch (error) {
        audio?.dispose();
        throw error;
      }
    },
  };
}

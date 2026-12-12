import type { EffectContext, WelcomeEffect } from "../core/types.ts";
import { createSound, type SoundCue } from "../audio/mod.ts";
import { type CanvasStage, canvasStage, placeMark } from "./stage.ts";

export interface CanvasFrame {
  elapsed: number;
  width: number;
  height: number;
  context: CanvasRenderingContext2D;
  mark: HTMLImageElement;
}

export interface CanvasEffectContext extends EffectContext {
  scene: CanvasStage;
  context: CanvasRenderingContext2D;
  mark: HTMLImageElement;
}

export type CanvasDraw = (frame: CanvasFrame) => void;

export interface CanvasEffectHandlers {
  draw: CanvasDraw;
  dispose?: () => void;
}

export interface CanvasEffectDefinition {
  duration: number;
  revealAt: number;
  glow: string;
  sound?:
    | readonly SoundCue[]
    | ((context: EffectContext) => readonly SoundCue[]);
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

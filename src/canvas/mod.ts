/**
 * Canvas 2D toolkit for writing welcome effects.
 *
 * {@linkcode defineCanvasEffect} turns a setup function into a `WelcomeEffect`
 * with a DPR-aware canvas, a centered logo element ("mark"), optional sound
 * cues, and cleanup handled for you.
 *
 * @example
 * ```ts
 * import { defineCanvasEffect, placeMark } from "@yrrrrrf/xolo/canvas";
 * import { ease } from "@yrrrrrf/xolo/math";
 *
 * export const fadeIn = defineCanvasEffect({
 *   duration: 2,
 *   revealAt: 1.2,
 *   glow: "#ffffff60",
 *   setup: () => ({ elapsed, mark }) => {
 *     placeMark(mark, ease(elapsed / 0.8), 0.9 + 0.1 * ease(elapsed));
 *   },
 * });
 * ```
 *
 * @module
 */
export {
  type CanvasDraw,
  type CanvasEffectContext,
  type CanvasEffectDefinition,
  type CanvasEffectHandlers,
  type CanvasFrame,
  defineCanvasEffect,
} from "./effect.ts";
export { markResolution, markReveal } from "./reveal.ts";
export { type CanvasStage, canvasStage, placeMark } from "./stage.ts";

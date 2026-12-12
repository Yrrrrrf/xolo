/**
 * Small, dependency-free math helpers for writing effects.
 *
 * @example
 * ```ts
 * import { clamp, color, ease, randomFrom } from "@yrrrrrf/xolo/math";
 *
 * const random = randomFrom(42);
 * const alpha = ease(clamp(random() * 2));
 * const fill = color([255, 120, 40], alpha); // "rgba(255,120,40,…)"
 * ```
 *
 * @module
 */

/** A 2D point as `[x, y]`. */
export type Point = readonly [number, number];

/** Limit `v` to the range `[min, max]`, which defaults to `[0, 1]`. */
export const clamp = (v: number, min = 0, max = 1): number =>
  Math.min(max, Math.max(min, v));

/** Smoothstep easing: maps `[0, 1]` to `[0, 1]` with a gentle start and end. Input is clamped. */
export const ease = (v: number): number => {
  const u = clamp(v);
  return u * u * (3 - 2 * u);
};

/** Create a fast seeded random generator returning numbers in `[0, 1)`. The same seed gives the same sequence. */
export function randomFrom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** Format an `[r, g, b]` triple and an opacity (clamped to `[0, 1]`) as a CSS `rgba()` string. */
export const color = (
  rgb: readonly [number, number, number],
  opacity: number,
): string => "rgba(" + rgb.join(",") + "," + clamp(opacity) + ")";

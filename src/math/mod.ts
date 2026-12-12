export type Point = readonly [number, number];

export const clamp = (v: number, min = 0, max = 1): number =>
  Math.min(max, Math.max(min, v));

export const ease = (v: number): number => {
  const u = clamp(v);
  return u * u * (3 - 2 * u);
};

export function randomFrom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export const color = (
  rgb: readonly [number, number, number],
  opacity: number,
): string => "rgba(" + rgb.join(",") + "," + clamp(opacity) + ")";

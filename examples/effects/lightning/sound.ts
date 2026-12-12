import type { SoundCue } from "../../../src/audio/mod.ts";
import { markBeats } from "./logo-reveal.ts";

function thunder(at: number, power: number, distance: number): SoundCue[] {
  const snap = at + distance;
  const roll = snap + .07;
  return [
    {
      at: snap,
      span: .19,
      gain: .83 * power,
      attack: .009,
      voice: "noise",
      sweep: [4500, 640],
    },
    {
      at: snap + .014,
      span: .36,
      gain: .61 * power,
      attack: .021,
      voice: "noise",
      filter: "lowpass",
      sweep: [2200, 340],
    },
    {
      at: roll,
      span: .95,
      gain: .83 * power,
      attack: .073,
      voice: "noise",
      filter: "lowpass",
      sweep: [470, 87],
    },
    {
      at: roll + .14,
      span: 1.12,
      gain: .46 * power,
      attack: .22,
      voice: "noise",
      sweep: [285, 120],
    },
    {
      at: roll + .34,
      span: 1.32,
      gain: .52 * power,
      attack: .35,
      voice: "noise",
      filter: "lowpass",
      sweep: [240, 70],
    },
    {
      at: roll + .68,
      span: .96,
      gain: .25 * power,
      attack: .19,
      voice: "noise",
      sweep: [475, 140],
    },
  ];
}

export function lightningSound(
  chargedAt: number,
  revealAt: number,
  forkBeats: readonly number[],
): SoundCue[] {
  return [
    ...markBeats.map((at, i): SoundCue => ({
      at: at - .055,
      span: .14,
      gain: .11 + i * .044,
      attack: .010,
      voice: "noise",
      sweep: [5400 - i * 360, 2350 - i * 380],
    })),
    {
      at: chargedAt - .077,
      span: .26,
      gain: .085,
      attack: .077,
      voice: "triangle",
      sweep: [310, 1260],
    },
    ...thunder(revealAt, 1, .035),
    {
      at: revealAt,
      span: .082,
      gain: .56,
      attack: .004,
      voice: "noise",
      sweep: [6800, 1350],
    },
    ...forkBeats.map((at, i): SoundCue => ({
      at: revealAt + at,
      span: .18,
      gain: .27 - i * .078,
      attack: .009,
      voice: "noise",
      sweep: [3900, 510],
    })),
  ];
}

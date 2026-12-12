import type { SoundCue } from "../../../src/audio/mod.ts";
import { orbitTimes } from "./logo-reveal.ts";

export function gravitySound(revealAt: number): SoundCue[] {
  return [
    {
      at: .15,
      span: 2.59,
      gain: .27,
      attack: 1.13,
      voice: "sine",
      sweep: [49, 82],
    },
    ...orbitTimes.map((at, i): SoundCue => ({
      at,
      span: .73,
      gain: .11 + .02 * i,
      attack: .23,
      voice: "triangle",
      sweep: [232 + 83 * i, 115 + 48 * i],
    })),
    {
      at: 1.17,
      span: 1.81,
      gain: .18,
      attack: .87,
      voice: "noise",
      sweep: [149, 1150],
    },
    {
      at: revealAt,
      span: 1.77,
      gain: .54,
      attack: .41,
      voice: "noise",
      sweep: [2380, 268],
    },
    {
      at: revealAt + .43,
      span: 1.45,
      gain: .40,
      attack: .39,
      voice: "sine",
      sweep: [114, 42],
    },
    {
      at: revealAt + 1.87,
      span: .29,
      gain: .36,
      attack: .015,
      voice: "triangle",
      sweep: [119, 32],
    },
  ];
}

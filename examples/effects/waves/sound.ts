import type { SoundCue } from "../../../src/audio/mod.ts";
import { waveBeats } from "./logo-reveal.ts";

export function wavesSound(feedAt: number, revealAt: number): SoundCue[] {
  return [
    ...waveBeats.map((at, i): SoundCue => ({
      at,
      span: 1.08,
      gain: .13 - .025 * i,
      attack: .31,
      voice: "noise",
      sweep: [440 + 220 * i, 1720 + 320 * i],
    })),
    {
      at: .31,
      span: 1.68,
      gain: .09,
      attack: .49,
      voice: "sine",
      sweep: [243, 392],
    },
    {
      at: feedAt,
      span: .68,
      gain: .15,
      attack: .38,
      voice: "noise",
      sweep: [540, 2380],
    },
    {
      at: revealAt,
      span: 1.72,
      gain: .46,
      attack: .23,
      voice: "noise",
      filter: "lowpass",
      sweep: [2210, 144],
    },
    {
      at: revealAt + .23,
      span: 1.15,
      gain: .13,
      attack: .15,
      voice: "noise",
      sweep: [3700, 840],
    },
  ];
}

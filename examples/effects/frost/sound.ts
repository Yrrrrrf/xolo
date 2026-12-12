import type { SoundCue } from "../../../src/audio/mod.ts";

export function frostSound(revealAt: number): SoundCue[] {
  return [
    {
      at: .22,
      span: 1.63,
      gain: .13,
      attack: .58,
      voice: "noise",
      sweep: [3300, 660],
    },
    {
      at: .39,
      span: .73,
      gain: .115,
      attack: .025,
      voice: "sine",
      sweep: [1975, 1740],
    },
    {
      at: .93,
      span: 1.27,
      gain: .096,
      attack: .033,
      voice: "sine",
      sweep: [2640, 2286],
    },
    {
      at: revealAt - .16,
      span: .22,
      gain: .14,
      attack: .05,
      voice: "noise",
      sweep: [3620, 1700],
    },
    {
      at: revealAt,
      span: .28,
      gain: .47,
      attack: .012,
      voice: "noise",
      sweep: [6080, 790],
    },
    {
      at: revealAt + .21,
      span: .63,
      gain: .37,
      attack: .029,
      voice: "noise",
      sweep: [2690, 196],
    },
    {
      at: revealAt + .38,
      span: .70,
      gain: .15,
      attack: .025,
      voice: "sine",
      sweep: [2250, 1320],
    },
  ];
}

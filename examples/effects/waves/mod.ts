import type { WelcomeEffect } from "../../../src/mod.ts";
import { defineCanvasEffect } from "../../../src/canvas/mod.ts";
import { clamp, ease, randomFrom } from "../../../src/math/mod.ts";
import { filament, formWave, waveOutlet } from "./logo-reveal.ts";
import { wavesSound } from "./sound.ts";

const revealAt = 2.66;
const duration = 4.96;
const feedAt = 2.12;
const tau = Math.PI * 2;

function crest(
  x: number,
  width: number,
  time: number,
  phase: number,
  amplitude: number,
) {
  const u = x / width * tau;
  return amplitude * (
    .65 * Math.sin(u * 1.15 + phase - time * 2.2) +
    .28 * Math.sin(u * 2.4 - phase + time * 1.45) +
    .07 * Math.sin(u * 5.4 + phase * 1.5 - time * 3)
  );
}

function contour(width: number, surface: (x: number) => number) {
  const path = new Path2D();
  for (let i = 0; i <= 88; i++) {
    const x = width * i / 88;
    if (i === 0) path.moveTo(x, surface(x));
    else path.lineTo(x, surface(x));
  }
  return path;
}

function lightPool(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  light: number,
) {
  if (light <= 0 || radius <= 0) return;
  const spark = g.createRadialGradient(x, y, 0, x, y, radius);
  spark.addColorStop(0, "#e9ffbf");
  spark.addColorStop(.24, "#79ffae9c");
  spark.addColorStop(.57, "#22d98743");
  spark.addColorStop(1, "#00d39300");
  g.save();
  g.globalCompositeOperation = "lighter";
  g.globalAlpha = light;
  g.fillStyle = spark;
  g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  g.restore();
}

export const waves: WelcomeEffect = defineCanvasEffect({
  duration,
  revealAt,
  glow: "#65ff9b",
  sound: wavesSound(feedAt, revealAt),
  setup({ seed, mark, context: g }) {
    const random = randomFrom(seed);
    const phase = random() * tau;
    const drift = (random() - .5) * .26;
    const currents = Array.from({ length: 11 }, (_, i) => ({
      offset: (i + random() * .57) / 11,
      speed: .15 + random() * .095,
      phase: random() * 1.6,
      width: .65 + random() * 1.4,
    }));
    const spray = Array.from({ length: 45 }, (_, i) => ({
      u: (i + random()) / 45,
      height: .19 + random() ** 1.7 * 1.48,
      radius: .8 + random() ** 2 * 5.2,
      phase: random() * tau,
    }));
    const form = formWave(mark, seed);
    return ({ elapsed: time, width, height }) => {
        const bounds = mark.getBoundingClientRect();
        const min = Math.min(width, height);
        const startX = bounds.width
          ? bounds.left + waveOutlet[0] * bounds.width
          : width * .53;
        const startY = bounds.height
          ? bounds.top + waveOutlet[1] * bounds.height
          : height * .56;
        const landX = startX + drift * min;
        const age = time - revealAt;
        const progress = ease(age / (duration - revealAt - .10));
        const swell = ease(age / .38);
        const amplitude = Math.min(86, height * .116);
        const floor = height + amplitude -
          (height + amplitude * 2.32) * progress;
        const local = 1 - ease(age / .43);
        const surface = (x: number) => {
          const offset = (x - landX) / (width * (.11 + .35 * swell));
          return floor + crest(x, width, time, phase, amplitude * swell) -
            (amplitude + 2) * local / (1 + offset ** 4);
        };

        const rim = contour(width, surface);
        const cover = new Path2D(rim);
        cover.lineTo(width, 0);
        cover.lineTo(0, 0);
        cover.closePath();

        g.save();
        g.clip(cover);
        g.fillStyle = "#010806";
        g.fillRect(0, 0, width, height);
        const charged = ease((time - .25) / 1.43);
        const water = g.createRadialGradient(
          width * .5,
          height * .53,
          min * .035,
          width * .5,
          height * .53,
          Math.hypot(width, height) * .54,
        );
        water.addColorStop(0, "#075941c9");
        water.addColorStop(.39, "#064234a3");
        water.addColorStop(1, "#0227191a");
        g.globalAlpha = charged;
        g.fillStyle = water;
        g.fillRect(0, 0, width, height);

        for (const current of currents) {
          const rising = (1 + current.offset - (time * current.speed) % 1) % 1;
          const y = rising * (height + 2 * amplitude) - amplitude;
          const path = contour(
            width,
            (x) =>
              y +
              crest(
                x,
                width,
                time * .92,
                phase + current.phase,
                amplitude * (.28 + .59 * rising),
              ),
          );
          g.globalAlpha = charged * (.12 + .16 * swell) *
            Math.sin(Math.PI * rising);
          g.strokeStyle = "#34ba81";
          g.lineWidth = current.width;
          g.stroke(path);
        }
        g.globalAlpha = 1;
        form(g, time, bounds);
        g.restore();

        const feeding = (time - feedAt) / (revealAt - feedAt);
        if (feeding > 0 && age < .29) {
          const pointY = Math.min(height, surface(landX));
          const guide = (t: number): readonly [number, number] => [
            startX + (landX - startX) * t +
            Math.sin(t * Math.PI * 2.4 + phase) * Math.sin(t * Math.PI) * min *
              .091,
            startY + (pointY - startY) * t,
          ];
          const lead = ease(feeding);
          const light = (1 - ease(age / .29)) * ease(feeding * 2.8);
          filament(g, guide, 0, lead, time, min * .46, light * .29);
          filament(
            g,
            guide,
            clamp(feeding - .58),
            lead,
            time,
            min * .46,
            light,
          );
          const [x, y] = guide(lead);
          lightPool(g, x, y, min * (.018 + ease(age / .17) * .031), light);
          lightPool(g, startX, startY, min * .025, light * .73);
        }

        if (age < 0) return;
        const energy = ease(age / .102) * (1 - ease((progress - .85) / .15));
        const foam = Math.sin(Math.PI * progress) ** .64;
        const bubbles = new Path2D();
        const spindrift = new Path2D();
        for (const drop of spray) {
          const localAge = .5 + .5 * Math.sin(time * 5.4 + drop.phase);
          const x = drop.u * width + Math.sin(time * 3.3 + drop.phase) * 8;
          const y = surface(x);
          const size = Math.max(.10, (drop.radius + localAge * .8) * energy);
          const bank = y - amplitude * drop.height * foam * localAge * .52;
          bubbles.moveTo(x + size, bank);
          bubbles.ellipse(x, bank, size, size * .82, 0, 0, tau);
          const mist = y + amplitude * drop.height * localAge * foam * .66;
          spindrift.moveTo(x + size * .57, mist);
          spindrift.arc(x, mist, size * .57, 0, tau);
        }

        g.save();
        g.globalCompositeOperation = "destination-out";
        g.globalAlpha = energy * .66;
        g.fill(bubbles);
        g.globalCompositeOperation = "lighter";
        const lip = g.createLinearGradient(0, 0, width, 0);
        lip.addColorStop(0, "#4fffb47c");
        lip.addColorStop(.24, "#abffc9");
        lip.addColorStop(.6, "#dbffc8");
        lip.addColorStop(.86, "#65efa5");
        lip.addColorStop(1, "#62e2be75");
        g.globalAlpha = .37 * energy;
        g.lineWidth = 13;
        g.strokeStyle = "#27ef8b";
        g.stroke(rim);
        g.globalAlpha = .91 * energy;
        g.lineWidth = 2.65;
        g.strokeStyle = lip;
        g.stroke(rim);

        for (let lane = 0; lane < 3; lane++) {
          const weave = contour(width, (x) => {
            const turn = x / width * (15 + lane * 2) -
              time * (6.4 - lane * .7) + phase + lane * 2.09;
            return surface(x) - (4 + lane * 4) * foam +
              Math.sin(turn) * (3.5 + amplitude * .077) * foam;
          });
          g.globalAlpha = energy * (.60 - lane * .12) * (.3 + .7 * foam);
          g.lineWidth = lane === 0 ? 1.75 : 1.05;
          g.strokeStyle = lane === 0
            ? "#ccffd1"
            : lane === 1
            ? "#6affae"
            : "#42dbbd";
          g.stroke(weave);
        }
        g.globalAlpha = energy * foam * .50;
        g.lineWidth = 1.15;
        g.strokeStyle = "#b4ffd6";
        g.stroke(bubbles);
        g.globalAlpha = energy * foam * .71;
        g.fillStyle = "#b3ffbb";
        g.fill(spindrift);
        g.restore();

        const run = ease(age / .81);
        const pulse = .87 * energy * (1 - ease((age - .42) / .49));
        for (const edge of [0, width]) {
          const lip = (t: number): readonly [number, number] => {
            const x = landX + (edge - landX) * t;
            return [x, surface(x) - foam * (1 + 7 * Math.sin(t * 14 - phase))];
          };
          filament(g, lip, clamp(run - .20), run, time, min * .31, pulse);
        }
    };
  },
});

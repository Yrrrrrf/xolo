import type { WelcomeEffect } from "../../../src/mod.ts";
import { defineCanvasEffect } from "../../../src/canvas/mod.ts";
import { clamp, ease, type Point, randomFrom } from "../../../src/math/mod.ts";
import {
  branchingStrike,
  paintFilament,
  paintStrike,
} from "./channel.ts";
import { electricReveal } from "./cover-reveal.ts";
import { chargeMark } from "./logo-reveal.ts";
import { lightningSound } from "./sound.ts";

const duration = 5.15;
const revealAt = 2.63;
const revealDuration = duration - revealAt - .15;
const chargedAt = revealAt - .18;
const forkBeats = [.33, .65] as const;
const seamTravel = .245;

function makeImpact(tip: Point, random: () => number) {
  const fragments = Array.from({ length: 27 }, (_, i) => {
    const angle = (i + random()) / 27 * Math.PI * 2;
    const speed = .12 + random() * .49;
    return {
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: .10 + random() * .22,
      width: .7 + random() * 1.5,
    };
  });

  return (
    g: CanvasRenderingContext2D,
    age: number,
    width: number,
    height: number,
  ) => {
    if (age < 0 || age > .34) return;
    const x = tip[0] * width;
    const y = tip[1] * height;
    const span = Math.min(width, height);
    g.save();
    g.globalCompositeOperation = "lighter";
    if (age < .12) {
      const power = (1 - age / .12) ** 1.45;
      const radius = span * (.073 + .66 * age);
      const flare = g.createRadialGradient(x, y, 0, x, y, radius);
      flare.addColorStop(0, "#f8fcff");
      flare.addColorStop(.15, "#e0f1ffdc");
      flare.addColorStop(.38, "#a4b9ff76");
      flare.addColorStop(1, "#616aff00");
      g.globalAlpha = power;
      g.fillStyle = flare;
      g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }

    for (const bit of fragments) {
      const phase = age / bit.life;
      if (phase >= 1) continue;
      const travel = ease(phase * .67) * bit.life * span;
      const endX = x + bit.vx * travel;
      const endY = y + bit.vy * travel + age * age * span * .33;
      const trail = span * .023 * (1 - phase);
      g.beginPath();
      g.moveTo(endX - bit.vx * trail, endY - bit.vy * trail);
      g.lineTo(endX, endY);
      g.globalAlpha = (1 - phase) ** 2 * .85;
      g.lineWidth = bit.width;
      g.strokeStyle = "#deebff";
      g.stroke();
    }
    g.restore();
  };
}

function paintRemainingMark(
  g: CanvasRenderingContext2D,
  logo: HTMLImageElement,
  layer: HTMLCanvasElement,
  mask: HTMLCanvasElement,
  bounds: DOMRect,
  width: number,
  height: number,
) {
  if (logo.hidden) return;
  const w = Math.max(1, Math.ceil(bounds.width));
  const h = Math.max(1, Math.ceil(bounds.height));
  if (layer.width !== w || layer.height !== h) {
    layer.width = w;
    layer.height = h;
  }
  const paint = layer.getContext("2d")!;
  paint.clearRect(0, 0, w, h);
  paint.drawImage(logo, 0, 0, w, h);
  paint.globalCompositeOperation = "destination-in";
  paint.drawImage(mask, -bounds.left, -bounds.top, width, height);
  paint.globalCompositeOperation = "source-over";
  g.drawImage(layer, bounds.left, bounds.top, bounds.width, bounds.height);
}

function strikeSequence(
  doc: Document,
  width: number,
  height: number,
  bounds: DOMRect,
  point: Point,
  seed: number,
) {
  const [u, v] = point;
  const contact: Point = [
    (bounds.left + u * bounds.width) / width,
    (bounds.top + v * bounds.height) / height,
  ];
  const random = randomFrom(seed);
  const side = random() < .5 ? -1 : 1;
  const primary = branchingStrike(
    [.5 + side * (.32 + random() * .13), .05 + random() * .12],
    contact,
    random,
  );
  const main = primary.branches[0]!;
  const seam = {
    ...main,
    points: main.points.toReversed(),
    travel: main.travel.toReversed().map((travel) => 1 - travel),
  };
  const forks = [
    branchingStrike(primary.trunk[19]!, [
      .5 - side * (.38 + random() * .08),
      .25 + random() * .16,
    ], random),
    branchingStrike(primary.trunk[27]!, [
      .5 + side * (.40 + random() * .07),
      .84 + random() * .11,
    ], random),
  ];
  const streamer = branchingStrike(contact, primary.trunk[28]!, random);
  const impact = makeImpact(contact, random);
  const reveal = electricReveal(
    doc,
    width,
    height,
    [
      { points: seam.points, at: 0, travel: seamTravel },
      ...forks.map((fork, i) => ({
        points: fork.trunk,
        at: forkBeats[i]!,
        travel: .20,
      })),
    ],
    revealDuration,
    seed,
  );
  return { primary, seam, forks, streamer, impact, reveal };
}

export const lightning: WelcomeEffect = defineCanvasEffect({
  duration,
  revealAt,
  glow: "#645bc0",
  sound: lightningSound(chargedAt, revealAt, forkBeats),
  setup({ stage, seed, mark, context: g }) {
    const awaken = chargeMark(mark, seed, chargedAt);
    const doc = stage.ownerDocument;
    const markLayer = doc.createElement("canvas");
    let lastWidth = 0;
    let lastHeight = 0;
    let sequence: ReturnType<typeof strikeSequence> | undefined;
    return ({ elapsed, width, height }) => {
        const bounds = awaken.boundsOf(width, height);
        if (!sequence || width !== lastWidth || height !== lastHeight) {
          sequence = strikeSequence(
            doc,
            width,
            height,
            bounds,
            awaken.point,
            seed,
          );
          lastWidth = width;
          lastHeight = height;
        }
        const { primary, seam, forks, streamer, impact, reveal } = sequence;
        const age = elapsed - revealAt;
        if (age < 0) {
          awaken.draw(g, elapsed, bounds);
          paintStrike(g, primary.branches, age, width, height, .76);
          if (age > -.095) {
            paintStrike(
              g,
              streamer.branches.slice(0, 3),
              age * 4,
              width,
              height,
              .52,
            );
          }
          return;
        }

        if (age >= revealDuration) return;
        reveal.drawCover(g, age);
        paintRemainingMark(
          g,
          mark,
          markLayer,
          reveal.remaining,
          bounds,
          width,
          height,
        );
        reveal.drawRim(g);
        paintStrike(g, primary.branches.slice(0, 1), age, width, height, 1.05);
        paintStrike(g, primary.branches.slice(1), age, width, height, .55);
        if (age > 0 && age < seamTravel) {
          paintFilament(
            g,
            seam,
            clamp(age / seamTravel),
            .19,
            width,
            height,
            .92,
          );
        }
        for (const [i, fork] of forks.entries()) {
          const t = (age - forkBeats[i]!) * 1.8 - .38;
          paintStrike(
            g,
            fork.branches.slice(0, 3),
            t,
            width,
            height,
            .70 - i * .12,
          );
        }
        impact(g, age, width, height);
    };
  },
});

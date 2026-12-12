import { markResolution, markReveal } from "../../../src/canvas/mod.ts";
import { clamp, ease, type Point, randomFrom } from "../../../src/math/mod.ts";

export const orbitTimes = [.36, .56, .79] as const;
const settleTime = 1.12;

export function spiralPoint(
  angle: number,
  direction: number,
  inner: number,
  outer: number,
  t: number,
): Point {
  const radius = inner + (outer - inner) * t ** 1.45;
  const a = angle - direction * (2.66 * t - .36 * t * t);
  return [Math.cos(a) * radius, Math.sin(a) * radius];
}

export function weaveGravity(
  logo: HTMLImageElement,
  seed: number,
  direction: number,
) {
  const random = randomFrom(seed ^ 873113);
  const lanes = [1.03, 3.13, 5.34].map((angle, i) => ({
    angle: angle + (random() - .5) * .18,
    at: orbitTimes[i]!,
  }));
  const segments = lanes.flatMap(({ angle, at }) =>
    Array.from({ length: 26 }, (_, i) => {
      const a = spiralPoint(angle, direction, .143, .647, (i + 1) / 26);
      const b = spiralPoint(angle, direction, .143, .647, i / 26);
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      return {
        a,
        dx,
        dy,
        at: at + (1 - (i + 1) / 26) * settleTime,
        inverse: 1 / (dx * dx + dy * dy),
      };
    })
  );
  const size = markResolution;
  const arrivals = new Float32Array(size * size);
  for (let row = 0; row < size; row++) {
    const y = (row + .5) / size - .5;
    for (let col = 0; col < size; col++) {
      const x = (col + .5) / size - .5;
      let first = Infinity;
      for (const { a, dx, dy, at, inverse } of segments) {
        if (at >= first) continue;
        const px = x - a[0];
        const py = y - a[1];
        const along = clamp((px * dx + py * dy) * inverse);
        const distance = Math.hypot(px - dx * along, py - dy * along);
        first = Math.min(first, at + along * settleTime / 26 + 2.31 * distance);
      }
      arrivals[row * size + col] = first;
    }
  }
  const mark = markReveal(logo, arrivals, [255, 173, 247], .125);

  function drawStreams(
    g: CanvasRenderingContext2D,
    time: number,
    size: number,
    turn: number,
  ) {
    g.save();
    g.globalCompositeOperation = "lighter";
    g.lineCap = "round";
    lanes.forEach(({ angle, at }, i) => {
      const gather = (time - at) / settleTime;
      if (gather <= 0 || gather > 1.19) return;
      const front = 1 - clamp(gather);
      const end = Math.min(1, front + .36);
      const light = ease(gather / .14) * (1 - ease((gather - .95) / .24));
      g.beginPath();
      for (let j = 0; j <= 32; j++) {
        const t = end + (front - end) * j / 32;
        const [x, y] = spiralPoint(
          angle + turn,
          direction,
          size * .143,
          size * .647,
          t,
        );
        if (j === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.globalAlpha = .25 * light;
      g.lineWidth = size * .022;
      g.strokeStyle = i === 0 ? "#f046ec" : "#7448ff";
      g.stroke();
      g.globalAlpha = .81 * light;
      g.strokeStyle = i === 0 ? "#ffd9fa" : "#c9b1ff";
      g.lineWidth = 1.6 + (i === 0 ? .8 : 0);
      g.stroke();
      const [x, y] = spiralPoint(
        angle + turn,
        direction,
        size * .143,
        size * .647,
        front,
      );
      g.globalAlpha = light;
      g.fillStyle = "#ffe2ff";
      g.beginPath();
      g.arc(x, y, 1.5 + size * .0026, 0, Math.PI * 2);
      g.fill();
    });
    g.restore();
  }

  return { lanes, mark, drawStreams };
}

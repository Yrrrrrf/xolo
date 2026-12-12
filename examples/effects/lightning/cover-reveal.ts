import { clamp, ease, type Point, randomFrom } from "../../../src/math/mod.ts";

export interface Cut {
  points: Point[];
  at: number;
  travel: number;
}

const resolution = 480;

function ridge(t: number) {
  return Math.abs(t - Math.floor(t) - .5) - .25;
}

function segmentField(
  cuts: Cut[],
  width: number,
  height: number,
  seed: number,
) {
  const diagonal = Math.hypot(width, height);
  const scaleX = width / diagonal;
  const scaleY = height / diagonal;
  const fronts = cuts.flatMap(({ points, at, travel }) =>
    points.flatMap(([x, y], i) => {
      if (i % 2 || i === points.length - 1) return [];
      const end = Math.min(i + 2, points.length - 1);
      const [bx, by] = points[end]!;
      const dx = (bx - x) * scaleX;
      const dy = (by - y) * scaleY;
      return [{
        x: x * scaleX,
        y: y * scaleY,
        dx,
        dy,
        inverse: 1 / Math.max(dx * dx + dy * dy, 1e-9),
        at: at + travel * i / (points.length - 1),
        span: travel * (end - i) / (points.length - 1),
      }];
    })
  );
  const arrivals = new Float32Array(width * height);
  const phase = new Float32Array(arrivals.length);
  const random = randomFrom(seed);
  const offset = random() * Math.PI * 2;
  const angle = (random() - .5) * .66;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  for (let row = 0; row < height; row++) {
    const y = (row + .5) / diagonal;
    for (let col = 0; col < width; col++) {
      const x = (col + .5) / diagonal;
      const warp = .021 * ridge(24 * x + 12 * y + offset) +
        .016 * ridge(35 * x - 27 * y - offset);
      let first = Infinity;
      for (const front of fronts) {
        if (front.at >= first) continue;
        const px = x - front.x;
        const py = y - front.y;
        const along = clamp((px * front.dx + py * front.dy) * front.inverse);
        const rx = px - along * front.dx;
        const ry = py - along * front.dy;
        const u = Math.abs(rx * cos + ry * sin);
        const v = Math.abs(ry * cos - rx * sin);
        const distance = Math.max(u, v, .74 * (u + v));
        const d = Math.max(0, distance + warp * clamp(distance * 32));
        // Open a narrow seam first, then clear the cover from its edges.
        const delay = .30 * d / (d + .018) + 2.38 * d;
        first = Math.min(first, front.at + along * front.span + delay);
      }
      const i = row * width + col;
      arrivals[i] = first;
      phase[i] = 54 * x - 30 * y + 1.8 * Math.sin(29 * x + 21 * y) + offset;
    }
  }
  return { arrivals, phase };
}

export function electricReveal(
  doc: Document,
  width: number,
  height: number,
  cuts: Cut[],
  duration: number,
  seed: number,
) {
  const scale = resolution / Math.max(width, height);
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const remaining = doc.createElement("canvas");
  const rim = doc.createElement("canvas");
  remaining.width = rim.width = w;
  remaining.height = rim.height = h;
  const matte = remaining.getContext("2d")!;
  const light = rim.getContext("2d")!;
  const mask = matte.createImageData(w, h);
  const beam = light.createImageData(w, h);
  const { arrivals, phase } = segmentField(cuts, w, h, seed);
  // Keep the seeded order, including on very wide and narrow displays.
  let last = 0;
  for (const at of arrivals) last = Math.max(last, at);
  const branchAt = cuts[cuts.length - 1]!.at;
  const rate = Math.max(1, (last - branchAt) / (duration - branchAt - .16));

  return {
    remaining,
    drawCover(g: CanvasRenderingContext2D, age: number) {
      const envelope = ease(age / .048) * (1 - ease((age - 1.45) / .73));
      const front = age + Math.max(0, age - branchAt) * (rate - 1);
      for (let i = 0; i < arrivals.length; i++) {
        const delta = arrivals[i]! - front;
        const pixel = i * 4;
        mask.data[pixel + 3] = 255 * ease((delta + .004) / .013);
        if (delta < -.035 || delta > .045) {
          beam.data[pixel + 3] = 0;
          continue;
        }
        const pulse = ease((Math.sin(phase[i]! - age * 30) - .06) / .74);
        const core = 1 - ease(Math.abs(delta) / .0095);
        const glow = 1 - ease(Math.abs(delta) / .028);
        beam.data[pixel] = 55 + core * 161;
        beam.data[pixel + 1] = 125 + core * 109;
        beam.data[pixel + 2] = 255;
        beam.data[pixel + 3] = envelope * (
          glow * (3 + pulse * 37) + core * (19 + pulse * 192)
        );
      }
      matte.putImageData(mask, 0, 0);
      light.putImageData(beam, 0, 0);
      g.drawImage(remaining, 0, 0, width, height);
    },
    drawRim(g: CanvasRenderingContext2D) {
      g.save();
      g.globalCompositeOperation = "lighter";
      g.drawImage(rim, 0, 0, width, height);
      g.restore();
    },
  };
}

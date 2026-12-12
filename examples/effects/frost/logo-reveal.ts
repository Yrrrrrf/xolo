import { markResolution, markReveal } from "../../../src/canvas/mod.ts";
import { clamp, ease, type Point, randomFrom } from "../../../src/math/mod.ts";

export const frostOrigin: Point = [.48, .365];
export const crystalTips: Point[] = [
  [.69, .068],
  [.951, .431],
  [.797, .795],
  [.302, .916],
  [.073, .592],
  [.177, .206],
];

function stems(seed: number) {
  const random = randomFrom(seed);
  const [cx, cy] = frostOrigin;
  return crystalTips.flatMap(([x, y], i) => {
    const start = .26 + ((i * 5) % 6) * .066 + random() * .11;
    const dx = x - cx;
    const dy = y - cy;
    const lines = [{
      from: frostOrigin,
      to: [x, y] as Point,
      at: start,
      span: .88,
      weight: 1,
    }];
    for (let j = 1; j <= 3; j++) {
      const along = .19 + j * .17;
      const from: Point = [cx + dx * along, cy + dy * along];
      for (const side of [-1, 1]) {
        const curl = side * (.12 + random() * .18);
        const reach = .20 - j * .026;
        lines.push({
          from,
          to: [
            from[0] + dx * reach - dy * curl,
            from[1] + dy * reach + dx * curl,
          ],
          at: start + .88 * along + .023,
          span: .20 + random() * .12,
          weight: .54,
        });
      }
    }
    return lines;
  });
}

function frostField(lines: ReturnType<typeof stems>) {
  const size = markResolution;
  const data = new Float32Array(size * size);
  const channels = lines.map(({ from, to, at, span }) => {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    return { from, dx, dy, scale: 1 / (dx * dx + dy * dy), at, span };
  });
  for (let row = 0; row < size; row++) {
    const y = (row + .5) / size;
    for (let column = 0; column < size; column++) {
      const x = (column + .5) / size;
      let first = Infinity;
      for (const { from, dx, dy, scale, at, span } of channels) {
        const px = x - from[0];
        const py = y - from[1];
        const p = clamp((px * dx + py * dy) * scale);
        const u = px - dx * p;
        const v = py - dy * p;
        const hex = Math.max(
          Math.abs(u),
          Math.abs(.5 * u + .866 * v),
          Math.abs(.5 * u - .866 * v),
        );
        first = Math.min(first, at + p * span + 2.58 * hex);
      }
      data[row * size + column] = first;
    }
  }
  return data;
}

export function growFrost(
  logo: HTMLImageElement,
  seed: number,
  crackAt: number,
) {
  const lines = stems(seed);
  const drawMark = markReveal(logo, frostField(lines), [220, 247, 255], .085);
  return (g: CanvasRenderingContext2D, time: number, rect: DOMRect) => {
    if (logo.hidden) return;
    const { left, top, width, height } = rect;
    g.save();
    g.translate(left, top);
    drawMark(g, time, width, height);
    g.globalCompositeOperation = "lighter";
    const crown = 1 - ease((time - 1.34) / .70);
    if (crown > 0) {
      for (const { from, to, at, span, weight } of lines) {
        const progress = clamp((time - at) / span);
        if (!progress) continue;
        const x = (from[0] + (to[0] - from[0]) * progress) * width;
        const y = (from[1] + (to[1] - from[1]) * progress) * height;
        g.beginPath();
        g.moveTo(from[0] * width, from[1] * height);
        g.lineTo(x, y);
        g.globalAlpha = crown * (.30 + .42 * (1 - progress));
        g.lineWidth = 1.8 * weight;
        const stem = g.createLinearGradient(
          from[0] * width,
          from[1] * height,
          x,
          y,
        );
        stem.addColorStop(0, "#3f81d8");
        stem.addColorStop(.58, "#7bc8fb");
        stem.addColorStop(1, "#e8faff");
        g.strokeStyle = stem;
        g.stroke();
        if (progress < 1) {
          const s = 1.3 + 2 * weight * Math.sin(progress * Math.PI);
          g.globalAlpha = crown * .84;
          g.fillStyle = "#f1fbff";
          g.beginPath();
          g.moveTo(x, y - s);
          g.lineTo(x + s * .72, y);
          g.lineTo(x, y + s);
          g.lineTo(x - s * .72, y);
          g.fill();
        }
      }
    }
    const pressure = ease((time - crackAt + .37) / .37);
    const seedLight = ease((time - .14) / .18) * (1 - ease((time - .44) / .35));
    const intensity = Math.max(pressure, seedLight);
    if (intensity > 0) {
      const x = frostOrigin[0] * width;
      const y = frostOrigin[1] * height;
      const radius = Math.min(width, height) * (.037 + pressure * .045);
      const light = g.createRadialGradient(x, y, 0, x, y, radius);
      light.addColorStop(0, "#f1fbff");
      light.addColorStop(.27, "#9cd8ffc7");
      light.addColorStop(1, "#4898ff00");
      g.globalAlpha = intensity;
      g.fillStyle = light;
      g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    g.restore();
  };
}

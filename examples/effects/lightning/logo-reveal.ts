import { clamp, ease, type Point, randomFrom } from "../../../src/math/mod.ts";
import {
  branchingStrike,
  leaderArrival,
  leaderProgress,
  paintFilament,
  paintStrike,
} from "./channel.ts";

type Strike = ReturnType<typeof branchingStrike>;

interface MarkStrike {
  strike: Strike;
  at: number;
  strength: number;
  reach: number;
}

const size = 192;
const settle = .041;
const preferredContact: Point = [.342, .934];
export const markBeats = [.64, 1.20, 1.82] as const;

function readInk(logo: HTMLImageElement) {
  if (logo.hidden) return undefined;
  const canvas = logo.ownerDocument.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d")!;
  g.drawImage(logo, 0, 0, size, size);
  try {
    return g.getImageData(0, 0, size, size).data;
  } catch {
    // Cross-origin artwork can still be painted using the default point.
    return undefined;
  }
}

function contactPoint(ink: Uint8ClampedArray | undefined): Point {
  let nearest = Infinity;
  let point = preferredContact;
  for (let i = 0; ink && i < ink.length; i += 4) {
    if (ink[i + 3]! < 224) continue;
    const x = ((i / 4) % size + .5) / size;
    const y = (Math.floor(i / 4 / size) + .5) / size;
    const distance = (x - preferredContact[0]) ** 2 +
      (y - preferredContact[1]) ** 2;
    if (distance < nearest) {
      nearest = distance;
      point = [x, y];
    }
  }
  return point;
}

function markStrikes(seed: number, contact: Point): MarkStrike[] {
  const random = randomFrom(seed);
  const mirror = random() < .5;
  const route = ([x, y]: Point): Point => [mirror ? 1 - x : x, y];
  const strike = (from: Point, to: Point) =>
    branchingStrike(route(from), route(to), random);
  return [
    {
      strike: strike([-.30, .02 + random() * .11], [.87, .22 + random() * .08]),
      at: markBeats[0],
      strength: .60,
      reach: .123,
    },
    {
      strike: strike([1.18, .23 + random() * .10], [.16, .69 + random() * .11]),
      at: markBeats[1],
      strength: .69,
      reach: .182,
    },
    {
      strike: branchingStrike(route([.76, .19]), contact, random),
      at: markBeats[2],
      strength: .78,
      reach: Infinity,
    },
  ];
}

function channelSegments({ strike, at, reach }: MarkStrike) {
  const branches = Number.isFinite(reach)
    ? strike.branches.slice(0, 1)
    : strike.branches;
  return branches.flatMap(({ points, travel }) =>
    points.flatMap(([x, y], i) => {
      if (i % 2 || i === points.length - 1) return [];
      const to = Math.min(i + 2, points.length - 1);
      const [endX, endY] = points[to]!;
      const dx = endX - x;
      const dy = endY - y;
      const start = leaderArrival(travel[i]!);
      return [{
        x,
        y,
        dx,
        dy,
        slope: 1 / Math.max(dx * dx + dy * dy, 1e-8),
        at: at + start,
        span: leaderArrival(travel[to]!) - start,
        reach,
      }];
    })
  );
}

function chargeMap(
  strikes: MarkStrike[],
  seed: number,
  ink: Uint8ClampedArray | undefined,
) {
  const arrivals = new Float32Array(size * size);
  const segments = strikes.flatMap(channelSegments);
  const offset = randomFrom(seed)() * Math.PI * 2;
  let readyAt = 0;
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const x = (column + .5) / size;
      const y = (row + .5) / size;
      // Uneven conductivity gives the lit edge forks and narrow gaps.
      const grain = .004 * Math.sin(x * 128 + y * 45 + offset) +
        .004 * Math.sin(x * 53 - y * 96 + offset) +
        .009 * Math.sin(x * 27 + y * 25 - offset);
      let first = Infinity;
      for (const segment of segments) {
        if (segment.at >= first) continue;
        const x0 = x - segment.x;
        const y0 = y - segment.y;
        const t = clamp((x0 * segment.dx + y0 * segment.dy) * segment.slope);
        const dx = x0 - t * segment.dx;
        const dy = y0 - t * segment.dy;
        const distance = Math.max(0, Math.sqrt(dx * dx + dy * dy) + grain);
        if (distance > segment.reach) continue;
        const delay = .014 + .54 * (1 - Math.exp(-distance * 3.1));
        first = Math.min(first, segment.at + t * segment.span + delay);
      }
      const i = row * size + column;
      arrivals[i] = first;
      if (!ink || ink[i * 4 + 3]! > 0) {
        readyAt = Math.max(readyAt, first + .115);
      }
    }
  }
  return { arrivals, readyAt };
}

function sparks(
  strikes: MarkStrike[],
  seed: number,
  ink: Uint8ClampedArray | undefined,
) {
  const random = randomFrom(seed ^ 0x7a0f);
  return strikes.flatMap(({ strike, at }) => {
    const trunk = strike.branches[0]!;
    return trunk.points.flatMap(([x, y], i) => {
      if (i % 2 || x < 0 || x >= 1 || y < 0 || y >= 1) return [];
      const index = Math.floor(y * size) * size + Math.floor(x * size);
      if (ink && ink[index * 4 + 3]! < 32) return [];
      return Array.from({ length: 2 }, () => {
        const angle = random() * Math.PI * 2;
        const velocity = .17 + random() * .53;
        return {
          x,
          y,
          at: at + leaderArrival(trunk.travel[i]!) + random() * .07,
          vx: Math.cos(angle) * velocity,
          vy: Math.sin(angle) * velocity,
          life: .09 + random() * .19,
          width: .65 + random() * 1.05,
        };
      });
    });
  });
}

export function chargeMark(
  logo: HTMLImageElement,
  seed: number,
  chargedAt: number,
) {
  const ink = readInk(logo);
  const point = contactPoint(ink);
  const strikes = markStrikes(seed ^ 0x88c5, point);
  const doc = logo.ownerDocument;
  const layer = doc.createElement("canvas");
  const mask = doc.createElement("canvas");
  const glow = doc.createElement("canvas");
  mask.width =
    mask.height =
    glow.width =
    glow.height =
      size;
  const paint = layer.getContext("2d")!;
  const matte = mask.getContext("2d")!;
  const light = glow.getContext("2d")!;
  const coverage = matte.createImageData(size, size);
  const emission = light.createImageData(size, size);
  for (let i = 0; i < emission.data.length; i += 4) {
    emission.data[i] = 184;
    emission.data[i + 1] = 227;
    emission.data[i + 2] = 255;
  }
  const field = logo.hidden ? undefined : chargeMap(strikes, seed, ink);
  const particles = sparks(strikes, seed, ink);
  const lastChannel = strikes[strikes.length - 1]!.strike.branches[0]!;

  function boundsOf(w: number, h: number) {
    const fallback = Math.min(390, w * .66, h * .55);
    const bounds = logo.getBoundingClientRect();
    return bounds.width && bounds.height
      ? bounds
      : new DOMRect((w - fallback) / 2, (h - fallback) / 2, fallback, fallback);
  }

  function draw(
    g: CanvasRenderingContext2D,
    time: number,
    bounds: DOMRect,
  ) {
    const { left, top, width, height } = bounds;
    g.save();
    g.translate(left, top);
    if (field && time >= field.readyAt) {
      g.drawImage(logo, 0, 0, width, height);
    } else if (field) {
      for (let i = 0; i < field.arrivals.length; i++) {
        const age = time - field.arrivals[i]!;
        const fill = ease(age / settle);
        coverage.data[i * 4 + 3] = 255 * fill;
        const edge = ease(age / .016) * (1 - ease((age - .018) / .040));
        const afterglow = fill * (1 - ease((age - .039) / .071));
        emission.data[i * 4 + 3] = 205 * edge + 33 * afterglow;
      }
      const pw = Math.ceil(width);
      const ph = Math.ceil(height);
      if (layer.width !== pw || layer.height !== ph) {
        layer.width = pw;
        layer.height = ph;
      }
      matte.putImageData(coverage, 0, 0);
      light.putImageData(emission, 0, 0);
      paint.clearRect(0, 0, pw, ph);
      paint.drawImage(logo, 0, 0, pw, ph);
      paint.globalCompositeOperation = "destination-in";
      paint.drawImage(mask, 0, 0, pw, ph);
      paint.globalCompositeOperation = "source-atop";
      paint.drawImage(glow, 0, 0, pw, ph);
      paint.globalCompositeOperation = "source-over";
      g.drawImage(layer, 0, 0, width, height);
    }

    for (const { strike, at, strength } of strikes) {
      paintStrike(g, strike.branches, time - at, width, height, strength);
      const head = leaderProgress(time - at);
      if (head > 0 && head < 1) {
        paintFilament(g, strike.branches[0]!, head, .13, width, height, .85);
      }
    }
    const closing = (time - chargedAt + .19) / .19;
    if (closing > 0 && closing < 1) {
      const head = .27 + .73 * ease(closing);
      paintFilament(g, lastChannel, head, .19, width, height, .90);
    }
    g.globalCompositeOperation = "lighter";
    g.lineCap = "round";
    for (const { x, y, vx, vy, at, life, width: weight } of particles) {
      const age = time - at;
      if (age < 0 || age >= life) continue;
      const fade = (1 - age / life) ** 2;
      const tail = Math.max(0, age - .03 - .036 * fade);
      g.beginPath();
      g.moveTo((x + vx * tail) * width, (y + vy * tail) * height);
      g.lineTo((x + vx * age) * width, (y + vy * age) * height);
      g.globalAlpha = .33 * fade;
      g.strokeStyle = "#747bff";
      g.lineWidth = weight + 2.6;
      g.stroke();
      g.globalAlpha = .89 * fade;
      g.strokeStyle = "#e0eeff";
      g.lineWidth = weight;
      g.stroke();
    }
    if (time >= chargedAt) {
      const age = time - chargedAt;
      const x = point[0] * width;
      const y = point[1] * height;
      const radius = Math.min(width, height) * (.036 + .024 * ease(age / .18));
      const glow = g.createRadialGradient(x, y, 0, x, y, radius);
      glow.addColorStop(0, "#ffffff");
      glow.addColorStop(.15, "#d9f9ff");
      glow.addColorStop(.37, "#799dffad");
      glow.addColorStop(1, "#7a79ff00");
      g.globalAlpha = .90 + .10 * Math.sin(age * 44);
      g.fillStyle = glow;
      g.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
    }
    g.restore();
  }

  return { point, boundsOf, draw };
}

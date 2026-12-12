import { markResolution, markReveal } from "../../../src/canvas/mod.ts";
import { clamp, ease, randomFrom } from "../../../src/math/mod.ts";

type Point = readonly [x: number, y: number];
type Bezier = readonly [a: Point, b: Point, c: Point, d: Point];

export const waveBeats = [.28, .56] as const;
export const waveOutlet: Point = [.625, .892];

const courses: Bezier[][] = [
  [
    [[.028, .438], [.13, .19], [.47, .009], [.702, .157]],
    [[.702, .157], [.839, .22], [.826, .435], [.737, .36]],
    [[.737, .36], [.58, .225], [.24, .338], [.167, .715]],
  ],
  [
    [[.975, .24], [.978, .46], [.86, .822], [.669, .86]],
    [[.669, .86], [.46, 1.00], [.25, .77], [.339, .595]],
    [[.339, .595], [.35, .733], [.478, .803], waveOutlet],
  ],
];

function cubic([a, b, c, d]: Bezier, t: number): Point {
  const u = 1 - t;
  const p = u ** 3;
  const q = 3 * u * u * t;
  const r = 3 * u * t * t;
  const s = t ** 3;
  return [
    a[0] * p + b[0] * q + c[0] * r + d[0] * s,
    a[1] * p + b[1] * q + c[1] * r + d[1] * s,
  ];
}

function channel(path: Bezier[], t: number) {
  const u = clamp(t) * path.length;
  const i = Math.min(Math.floor(u), path.length - 1);
  return cubic(path[i]!, u - i);
}

function currentField(travel: number[], seed: number) {
  const size = markResolution;
  const field = new Float32Array(size * size);
  const phase = randomFrom(seed)() * Math.PI * 2;
  const contacts = courses.flatMap((path, i) =>
    Array.from({ length: 43 }, (_, j) => {
      const t = j / 42;
      const [x, y] = channel(path, t);
      return { x, y, at: waveBeats[i]! + t * travel[i]! };
    })
  );
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const x = (column + .5) / size;
      const y = (row + .5) / size;
      const grain = .022 * Math.sin(x * 32 + y * 17 + phase) +
        .009 * Math.sin(y * 91 - x * 46 - phase);
      let arrival = Infinity;
      for (const contact of contacts) {
        if (contact.at >= arrival) continue;
        const d = Math.hypot(x - contact.x, y - contact.y);
        arrival = Math.min(arrival, contact.at + d * 2.75);
      }
      field[row * size + column] = arrival + Math.max(0, grain + .018);
    }
  }
  return field;
}

export function filament(
  g: CanvasRenderingContext2D,
  sample: (t: number) => Point,
  from: number,
  to: number,
  time: number,
  span: number,
  intensity: number,
) {
  if (to <= from || intensity <= 0) return;
  g.save();
  g.globalCompositeOperation = "lighter";
  g.lineCap = "round";
  for (let lane = 0; lane < 3; lane++) {
    g.beginPath();
    for (let i = 0; i <= 36; i++) {
      const t = from + (to - from) * i / 36;
      const [x, y] = sample(t);
      const [nx, ny] = sample(Math.min(1.005, t + .005));
      const length = Math.max(.1, Math.hypot(nx - x, ny - y));
      const braid = Math.sin(time * 8.1 + t * 22 + lane * 2.09);
      const offset = span * (.005 + .016 * Math.sin(i * Math.PI / 36)) * braid;
      const point: Point = [
        x + (ny - y) * offset / length,
        y - (nx - x) * offset / length,
      ];
      if (!i) g.moveTo(...point);
      else g.lineTo(...point);
    }
    if (lane === 0) {
      g.globalAlpha = .20 * intensity;
      g.lineWidth = 5 + span * .009;
      g.strokeStyle = "#20f390";
      g.stroke();
    }
    g.globalAlpha = (lane === 0 ? .94 : .64) * intensity;
    g.lineWidth = lane === 0 ? 1.9 : 1.05;
    g.strokeStyle = lane === 0 ? "#daffd8" : lane === 1 ? "#57ff9e" : "#91f3c5";
    g.stroke();
  }
  g.restore();
}

export function formWave(logo: HTMLImageElement, seed: number) {
  const random = randomFrom(seed ^ 0x5756);
  const travel = [.91 + random() * .14, 1.03 + random() * .14];
  const reveal = markReveal(
    logo,
    currentField(travel, seed),
    [191, 255, 201],
    .087,
  );

  return (g: CanvasRenderingContext2D, time: number, rect: DOMRect) => {
    const { left, top, width, height } = rect;
    if (logo.hidden || !width || !height) return;
    const span = Math.min(width, height);
    g.save();
    g.translate(left, top);
    reveal(g, time, width, height);
    for (const [i, path] of courses.entries()) {
      const phase = (time - waveBeats[i]!) / travel[i]!;
      if (phase <= 0 || phase >= 1.25) continue;
      const at = clamp(phase);
      const from = clamp(phase - .38);
      const light = ease(phase / .14) * (1 - ease((phase - .94) / .31));
      filament(
        g,
        (t) => {
          const [x, y] = channel(path, t);
          return [x * width, y * height];
        },
        from,
        at,
        time,
        span,
        light,
      );
      const [x, y] = channel(path, at);
      g.globalCompositeOperation = "lighter";
      g.globalAlpha = .9 * light;
      g.fillStyle = "#e8ffd0";
      g.beginPath();
      g.arc(x * width, y * height, 1.35 + light * 1.3, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
    }
    g.restore();
  };
}

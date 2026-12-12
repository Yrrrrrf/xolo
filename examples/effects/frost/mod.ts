import type { WelcomeEffect } from "../../../src/mod.ts";
import { defineCanvasEffect } from "../../../src/canvas/mod.ts";
import { clamp, ease, type Point, randomFrom } from "../../../src/math/mod.ts";
import { crystalTips, frostOrigin, growFrost } from "./logo-reveal.ts";
import { frostSound } from "./sound.ts";

const revealAt = 2.68;
const duration = 4.95;
const tau = Math.PI * 2;

function iceSheet(width: number, height: number, rect: DOMRect, seed: number) {
  const random = randomFrom(seed ^ 288031);
  const span = Math.hypot(width, height);
  const w = rect.width || width;
  const h = rect.height || height;
  const contact: Point = [
    rect.width ? rect.left + frostOrigin[0] * w : width / 2,
    rect.height ? rect.top + frostOrigin[1] * h : height / 2,
  ];
  const angles = crystalTips.map(([x, y]) =>
    (Math.atan2((y - frostOrigin[1]) * h, (x - frostOrigin[0]) * w) + tau) % tau
  ).sort((a, b) => a - b);
  const rays = angles.flatMap((angle, i) => {
    const next = angles[i + 1] ?? angles[0]! + tau;
    const directions = i % 2 === 0
      ? [angle, angle + (next - angle) * (.40 + random() * .14)]
      : [angle];
    return directions.map((direction) => [
      contact,
      ...[.061, .158, .345, 1.32].map((fraction, ring): Point => {
        const r = span * fraction * (.87 + random() * .22);
        const a = direction + (random() - .5) * (ring === 3 ? .07 : .16);
        return [contact[0] + Math.cos(a) * r, contact[1] + Math.sin(a) * r];
      }),
    ]);
  });

  const shards = [];
  for (let i = 0; i < rays.length; i++) {
    const ray = rays[i]!;
    const neighbor = rays[(i + 1) % rays.length]!;
    for (let ring = 1; ring < ray.length; ring++) {
      const corners = [
        ray[ring - 1]!,
        ray[ring]!,
        neighbor[ring]!,
        neighbor[ring - 1]!,
      ];
      const path = new Path2D();
      path.moveTo(...corners[0]!);
      for (const point of corners.slice(1)) path.lineTo(...point);
      path.closePath();
      const xs = corners.map(([x]) => x);
      const ys = corners.map(([, y]) => y);
      const x = (xs[0]! + xs[1]! + xs[2]! + xs[3]!) / 4;
      const y = (ys[0]! + ys[1]! + ys[2]! + ys[3]!) / 4;
      const depth = 16 + random() * 19 + ring * 2.2;
      const fern = new Path2D();
      for (let j = 0; j < 4; j++) {
        const side = corners[Math.floor(random() * corners.length)]!;
        const spread = .25 + random() * .45;
        const fromX = x + (side[0] - x) * spread;
        const fromY = y + (side[1] - y) * spread;
        const angle = Math.atan2(y - fromY, x - fromX) + (random() - .5) * .8;
        const length = span * (.009 + ring * .007) * (.6 + random() * .80);
        const dx = Math.cos(angle) * length;
        const dy = Math.sin(angle) * length;
        fern.moveTo(fromX, fromY);
        fern.lineTo(fromX + dx, fromY + dy);
        for (let k = 1; k <= 3; k++) {
          const a = fromX + dx * k / 4;
          const b = fromY + dy * k / 4;
          const s = .26 - k * .043;
          fern.moveTo(a + (dx + dy) * s, b + (dy - dx) * s);
          fern.lineTo(a, b);
          fern.lineTo(a + (dx - dy) * s, b + (dy + dx) * s);
        }
      }
      shards.push({
        x,
        y,
        path,
        fern,
        shade: `rgb(${Math.round(depth * .33)} ${Math.round(depth * .83)} ${
          Math.round(depth * 1.7)
        })`,
        bounds: [
          Math.min(...xs),
          Math.min(...ys),
          Math.max(...xs),
          Math.max(...ys),
        ] as const,
        at: .122 + (ring - 1) * .171 + (i % 3) * .040 + random() * .074,
        span: .65 + random() * .44,
        vx: (x - contact[0]) * (.10 + random() * .18) +
          span * (random() - .5) * .12,
        vy: (y - contact[1]) * .09 + span * (random() - .65) * .24,
        turn: (random() - .5) * .92,
      });
    }
  }

  const chips = Array.from({ length: 52 }, (_, i) => {
    const ray = rays[i % rays.length]!;
    const a = ray[(i % 2) + 1]!;
    const b = ray[(i % 2) + 2]!;
    const t = random();
    return {
      x: a[0] + (b[0] - a[0]) * t,
      y: a[1] + (b[1] - a[1]) * t,
      at: .19 + (i % 2) * .17 + t * .23,
      vx: (random() - .5) * span * .48,
      vy: (random() - .78) * span * .28,
      turn: (random() - .5) * 8,
      size: 1.1 + random() ** 2 * Math.min(width, height) * .018,
      life: .31 + random() * .52,
    };
  });
  return { shards, contact, rays, chips };
}

function paintBreak(
  g: CanvasRenderingContext2D,
  mesh: ReturnType<typeof iceSheet>,
  age: number,
  span: number,
) {
  if (age < -.19 || age > 1.34) return;
  g.save();
  g.globalCompositeOperation = "lighter";
  mesh.rays.forEach((ray, i) => {
    const time = age + .09 - (i % 3) * .036;
    if (time < 0 || time > .79) return;
    const head = clamp(time / .48) * (ray.length - 1);
    const reveal = Math.floor(head);
    const [x, y] = ray[reveal]!;
    const [nx, ny] = ray[Math.min(ray.length - 1, reveal + 1)]!;
    g.beginPath();
    g.moveTo(...mesh.contact);
    for (let j = 1; j <= reveal; j++) g.lineTo(...ray[j]!);
    g.lineTo(x + (nx - x) * (head - reveal), y + (ny - y) * (head - reveal));
    const intensity = (1 - ease((time - .34) / .45)) * ease(time / .07);
    g.lineWidth = i % 3 ? 2.8 : 5.2;
    g.globalAlpha = intensity * .31;
    g.strokeStyle = "#529dff";
    g.stroke();
    g.globalAlpha = intensity * (i % 3 ? .58 : .97);
    g.lineWidth = i % 3 ? .9 : 1.65;
    g.strokeStyle = "#e9f7ff";
    g.stroke();
  });

  if (age >= 0 && age < .16) {
    const [x, y] = mesh.contact;
    const radius = span * (.045 + age * .58);
    const glow = g.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, "#f4fbff");
    glow.addColorStop(.29, "#9cd5ff92");
    glow.addColorStop(1, "#478fff00");
    g.globalAlpha = .88 * (1 - age / .16) ** 2;
    g.fillStyle = glow;
    g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  for (const chip of mesh.chips) {
    const life = (age - chip.at) / chip.life;
    if (life <= 0 || life >= 1) continue;
    g.save();
    g.translate(
      chip.x + chip.vx * life,
      chip.y + chip.vy * life + span * .32 * life ** 2,
    );
    g.rotate(chip.turn * life);
    g.globalAlpha = .77 * Math.sin(Math.PI * life) * (1 - life);
    g.fillStyle = chip.size > 3 ? "#77baff" : "#ecf7ff";
    g.beginPath();
    g.moveTo(-chip.size, 0);
    g.lineTo(.1 * chip.size, -.85 * chip.size);
    g.lineTo(chip.size * .7, chip.size * .33);
    g.closePath();
    g.fill();
    g.restore();
  }
  g.restore();
}

export const frost: WelcomeEffect = defineCanvasEffect({
  duration,
  revealAt,
  glow: "#9dd8ff92",
  sound: frostSound(revealAt),
  setup({ seed, mark: markEl, context: g }) {
    const grow = growFrost(markEl, seed, revealAt);
    let mesh: ReturnType<typeof iceSheet> | undefined;
    let lastWidth = 0;
    let lastHeight = 0;
    let lastMarkWidth = 0;
    let lastMarkHeight = 0;

    return ({ elapsed: time, width, height }) => {
        const mark = markEl.getBoundingClientRect();
        if (
          !mesh || width !== lastWidth || height !== lastHeight ||
          mark.width !== lastMarkWidth || mark.height !== lastMarkHeight
        ) {
          mesh = iceSheet(width, height, mark, seed);
          lastWidth = width;
          lastHeight = height;
          lastMarkWidth = mark.width;
          lastMarkHeight = mark.height;
        }
        const age = time - revealAt;
        const span = Math.min(width, height);
        if (age < 0) {
          g.fillStyle = "#020407";
          g.fillRect(0, 0, width, height);
        }
        const sheetLight = ease((time - 1.2) / 1.25);
        const ice = g.createLinearGradient(
          0,
          height * .10,
          width * .72,
          height,
        );
        ice.addColorStop(0, "#c2ebff9e");
        ice.addColorStop(.39, "#68b5f28c");
        ice.addColorStop(.72, "#3b76d180");
        ice.addColorStop(1, "#15398266");
        const pressure = g.createRadialGradient(
          mesh.contact[0],
          mesh.contact[1],
          0,
          mesh.contact[0],
          mesh.contact[1],
          Math.hypot(width, height) * .65,
        );
        pressure.addColorStop(0, "#c1eaff48");
        pressure.addColorStop(.31, "#72bdff1f");
        pressure.addColorStop(1, "#548fff00");
        for (const shard of mesh.shards) {
          const fall = clamp((age - shard.at) / shard.span);
          if (fall >= 1 || sheetLight === 0) continue;
          const [left, top, right, bottom] = shard.bounds;
          g.save();
          g.translate(
            shard.x + shard.vx * fall,
            shard.y + shard.vy * fall + height * .67 * fall ** 2,
          );
          g.rotate(shard.turn * fall);
          g.translate(-shard.x, -shard.y);
          const coverage = 1 - ease((fall - .56) / .44);
          g.globalAlpha = sheetLight * coverage;
          g.fillStyle = shard.shade;
          g.fill(shard.path);
          g.fillStyle = ice;
          g.fill(shard.path);
          g.fillStyle = pressure;
          g.fill(shard.path);
          const rime = ease((time - 1.47 - shard.at * .68) / .66);
          if (rime > 0) {
            g.save();
            g.clip(shard.path);
            g.globalAlpha = coverage * rime *
              (.13 + .25 * Math.sin(Math.PI * fall));
            g.strokeStyle = "#c2e3ff";
            g.lineWidth = .85;
            g.stroke(shard.fern);
            g.restore();
          }
          if (
            age >= 0 && !markEl.hidden && left < mark.right &&
            right > mark.left &&
            top < mark.bottom && bottom > mark.top
          ) {
            g.save();
            g.clip(shard.path);
            g.globalAlpha = coverage;
            g.drawImage(
              markEl,
              mark.left,
              mark.top,
              mark.width,
              mark.height,
            );
            g.restore();
          }
          if (fall > 0) {
            const sheared = ease(fall / .04) * (1 - fall) ** 1.65;
            g.globalAlpha = coverage * sheared * .74;
            const edge = g.createLinearGradient(left, top, right, bottom);
            edge.addColorStop(0, "#f1fbff");
            edge.addColorStop(.45, "#8fceff");
            edge.addColorStop(1, "#4d82d4");
            g.strokeStyle = edge;
            g.lineWidth = 1.15 + sheared * 1.3;
            g.stroke(shard.path);
          }
          g.restore();
        }
        if (age < 0) grow(g, time, mark);
        paintBreak(g, mesh, age, span);
    };
  },
});

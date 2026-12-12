import { color, ease, randomFrom } from "../../../src/math/mod.ts";

const resolution = 510;
const edgeBuckets = 96;
const edgeDepth = .064;
const advance = (progress) => .24 * progress + .76 * ease(progress);

function noiseAt(x, y, seed) {
  const left = Math.floor(x), top = Math.floor(y);
  const u = ease(x - left), v = ease(y - top);
  function value(ix, iy) {
    let hash = Math.imul(ix, 0x1f123bb5) ^ Math.imul(iy, 0x5f356495) ^ seed;
    hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
    return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
  }
  const above = value(left, top) * (1 - u) + value(left + 1, top) * u;
  const below = value(left, top + 1) * (1 - u) + value(left + 1, top + 1) * u;
  return above * (1 - v) + below * v;
}

function bucketAt(distance, reach) {
  return Math.min(edgeBuckets - 1, Math.floor(distance / reach * edgeBuckets));
}

function makeField(width, height, ignitions, duration, seed) {
  const radius = Math.hypot(width / 2, height / 2);
  const firstIgnition = ignitions[0];
  const arrivals = new Float32Array(width * height);
  const grain = new Float32Array(arrivals.length);
  const owner = new Uint32Array(arrivals.length);
  const rim = Array.from({ length: edgeBuckets }, () => []);
  const distances = ignitions.map(() => new Float32Array(arrivals.length));
  let farthest = 0;

  for (let y = 0; y < height; y++) {
    const py = (y + .5) / radius;
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const px = (x + .5) / radius;
      const broad = noiseAt(px * 3.4 + 7, py * 3.4 + 14, seed);
      const ridges = noiseAt(px * 9 + 28, py * 9 + 13, seed ^ 12345);
      const fine = noiseAt(px * 27 + 4, py * 27 + 9, seed ^ 731);
      const warp = .29 * (broad - .5) + .13 * (ridges - .5) +
        .041 * (fine - .5);
      grain[i] = .48 * fine + .38 * ridges + .14 * broad;

      for (let j = 0; j < ignitions.length; j++) {
        const ignition = ignitions[j];
        const dx = px - ignition.x * width / radius;
        const dy = py - ignition.y * height / radius;
        const distance = Math.hypot(dx, dy);
        const angle = Math.atan2(dy, dx);
        const lobes = .055 * Math.sin(5 * angle + broad * 4) +
          .022 * Math.sin(11 * angle);
        distances[j][i] = Math.max(
          0,
          distance + (warp + lobes) * Math.min(1, distance * 4),
        );
      }
      farthest = Math.max(farthest, distances[0][i]);
    }
  }

  let reach = farthest + edgeDepth;
  if (firstIgnition.delay > 0) {
    reach /= 1 - advance(firstIgnition.delay / duration);
  }
  const offsets = ignitions.map((ignition) =>
    advance(ignition.delay / duration) * reach
  );

  for (let i = 0; i < arrivals.length; i++) {
    let firstArrival = Infinity;
    for (let j = 0; j < distances.length; j++) {
      const arrival = distances[j][i] + offsets[j];
      if (arrival < firstArrival) {
        firstArrival = arrival;
        owner[i] = j;
      }
    }
    arrivals[i] = firstArrival;
    if ((i % width + Math.floor(i / width) * 3) % 5 === 0) {
      rim[bucketAt(firstArrival, reach)].push(i);
    }
  }
  return { arrivals, grain, owner, rim, reach };
}

function makeEmbers(field, width, duration, ignitions, seed) {
  const { rim, reach, owner } = field;
  const random = randomFrom(seed ^ 0xa1bc8832);
  const particles = [];
  for (let age = .054; age < 1; age += .011 + random() * .014) {
    const candidates = rim[bucketAt(advance(age) * reach, reach)];
    if (candidates.length === 0) continue;
    for (let j = 0; j < 4; j++) {
      const cell = candidates[Math.floor(random() * candidates.length)];
      if (age * duration <= ignitions[owner[cell]].delay) continue;
      particles.push({
        x: cell % width,
        y: Math.floor(cell / width),
        born: age,
        size: .32 + random() * 1.14,
        life: .07 + random() * .19,
        vx: (random() - .5) * 91,
        vy: -18 - random() * 76,
      });
    }
  }
  return particles;
}

/**
 * Draws an opaque curtain that burns through to transparency. Ignition x and y
 * are fractions of the viewport. Delays, duration and draw time are in seconds.
 * Place the canvas above content. remainingMask contains the area ahead of the
 * fire and can also mask artwork that should be consumed by the same edge.
 */
export function createBurnReveal(
  canvas,
  { width, height, ignitions = [], duration, seed = 0 },
) {
  if (
    !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 ||
    height <= 0 ||
    !Number.isFinite(duration) || duration <= 0 || !ignitions.length ||
    ignitions.some(({ x, y, delay }) =>
      ![x, y, delay].every(Number.isFinite) ||
      x < 0 || x > 1 || y < 0 || y > 1 || delay < 0 || delay >= duration
    )
  ) {
    throw new RangeError(
      "Burn reveal requires a viewport, a duration and valid ignition points.",
    );
  }
  ignitions = ignitions.slice().sort((a, b) => a.delay - b.delay);
  const scale = resolution / Math.max(width, height);
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const remainingMask = canvas.ownerDocument.createElement("canvas");
  remainingMask.width = w;
  remainingMask.height = h;
  const maskCtx = remainingMask.getContext("2d");
  const image = ctx.createImageData(w, h);
  const mask = maskCtx.createImageData(w, h);
  const field = makeField(w, h, ignitions, duration, seed);
  const particles = makeEmbers(field, w, duration, ignitions, seed);
  const { arrivals, grain, owner, reach } = field;

  function draw(seconds) {
    const progress = Math.max(0, Math.min(1, seconds / duration));
    const elapsed = progress * duration;
    const front = advance(progress) * reach;
    const heatBySource = ignitions.map(({ delay }) =>
      ease((elapsed - delay) / Math.min(.105, duration * .12))
    );
    const px = image.data;
    const remaining = mask.data;

    for (let i = 0; i < arrivals.length; i++) {
      const distance = arrivals[i] - front;
      const out = 4 * i;
      if (distance > .078 || elapsed < ignitions[owner[i]].delay) {
        remaining[out + 3] = px[out + 3] = 255;
        px[out] = px[out + 1] = px[out + 2] = 0;
        continue;
      }
      if (distance < -.058) {
        remaining[out + 3] = px[out + 3] = 0;
        continue;
      }

      const flash = heatBySource[owner[i]];
      const texture = grain[i];
      const intensity = .52 + .48 * texture;
      const flicker = .91 + .09 * Math.sin(progress * 182 + texture * 22);
      const core = ease(1 - Math.abs(distance) / (.007 + .008 * texture)) *
        flicker;
      const hot = ease(1 - Math.abs(distance) / (.020 + .023 * texture)) *
        intensity;
      const scorch = ease(1 - Math.max(distance, 0) / .077) *
        (.44 + .41 * texture);
      px[out] = flash * Math.min(255, 255 * core + 230 * hot + 57 * scorch);
      px[out + 1] = flash *
        Math.min(255, 243 * core ** 2 + 109 * hot + 14 * scorch);
      px[out + 2] = flash *
        Math.min(255, 189 * core ** 3 + 24 * hot + 7 * scorch);
      px[out + 3] = distance >= 0 ? 255 : 255 * Math.max(
        1 - flash,
        ease(1 + distance / (hot > .28 ? .024 : .046)) * (.40 + .60 * hot),
      );
      remaining[out + 3] = 255 * (1 - flash * (1 - ease(distance / .026)));
    }
    ctx.putImageData(image, 0, 0);
    maskCtx.putImageData(mask, 0, 0);

    const finish = ease((1 - progress) / .09);
    for (const mote of particles) {
      const age = progress - mote.born;
      if (age <= 0 || age >= mote.life) continue;
      const alpha = (1 - age / mote.life) ** 1.5 * Math.min(age / .015, 1) *
        finish;
      const x = mote.x + age * mote.vx;
      const y = mote.y + age * mote.vy;
      const radius = mote.size * 2.5;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
      glow.addColorStop(0, color([255, 217, 130], alpha));
      glow.addColorStop(.38, color([248, 86, 17], alpha * .62));
      glow.addColorStop(1, color([248, 86, 17], 0));
      ctx.fillStyle = glow;
      ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
    }
  }
  return { draw, remainingMask };
}

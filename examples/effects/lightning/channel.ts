import { clamp, ease, type Point } from "../../../src/math/mod.ts";

export type { Point };
type Random = () => number;

interface Branch {
  points: Point[];
  travel: number[];
  join: number;
  weight: number;
  echo: number;
}

const lead = .38;
const leaderSteps = 12;
const returnTravel = .054;

function channel(origin: Point, tip: Point, passes: number, random: Random) {
  let points = [origin, tip];
  for (let pass = 0; pass < passes; pass++) {
    const next = [origin];
    for (let i = 1; i < points.length; i++) {
      const [x, y] = points[i - 1]!;
      const [nx, ny] = points[i]!;
      const turn = (random() - .5) * (pass < 2 ? .66 : .49);
      next.push([
        (x + nx) / 2 + (ny - y) * turn,
        (y + ny) / 2 - (nx - x) * turn,
      ], points[i]!);
    }
    points = next;
  }
  return points;
}

function distances(points: Point[]) {
  let distance = 0;
  return points.map(([x, y], i) => {
    if (i) {
      const [px, py] = points[i - 1]!;
      distance += Math.hypot(x - px, y - py);
    }
    return distance;
  });
}

function branch(
  points: Point[],
  length: number,
  join: number,
  weight: number,
  echo: number,
): Branch {
  const travelled = distances(points);
  const span = Math.max(travelled[travelled.length - 1]!, .001);
  return {
    points,
    travel: travelled.map((d) => join + d / span * length),
    join,
    weight,
    echo,
  };
}

export function branchingStrike(origin: Point, tip: Point, random: Random) {
  const trunk = channel(origin, tip, 5, random);
  const main = branch(trunk, 1, 0, 1, 0);
  const branches = [main];
  const [dx, dy] = [tip[0] - origin[0], tip[1] - origin[1]];
  for (let i = 1; i <= 6; i++) {
    const cell = i * 4 + Math.round(random() * 3);
    const joint = trunk[cell]!;
    const start = main.travel[cell]!;
    const side = i % 2 ? 1 : -1;
    const reach = (.23 + random() * .43) * side;
    const fork = channel(
      joint,
      [
        joint[0] + dx * .21 + dy * reach,
        joint[1] + dy * .21 - dx * reach,
      ],
      3,
      random,
    );
    const length = Math.min(1 - start, .12 + random() * .14);
    const limb = branch(
      fork,
      length,
      start,
      .46 + random() * .33,
      .027 + random() * .027,
    );
    branches.push(limb);
    if (i % 2 === 0) {
      const bend = fork[4]!;
      const join = limb.travel[4]!;
      branches.push(branch(
        channel(
          bend,
          [
            bend[0] + dx * .1 - dy * reach * .28,
            bend[1] + dy * .1 + dx * reach * .28,
          ],
          2,
          random,
        ),
        Math.min(.13, 1 - join),
        join,
        limb.weight * .44,
        limb.echo + .013,
      ));
    }
  }
  return { trunk, branches };
}

function steppedLeader(t: number) {
  const phase = t * leaderSteps;
  const start = Math.floor(phase);
  return (start + ease((phase - start) / .53)) / leaderSteps;
}

/** Time a point has been reached by the stepped leader, relative to impact. */
export function leaderArrival(travel: number) {
  return (Math.ceil(travel * leaderSteps) / leaderSteps - 1) * lead;
}

export function leaderProgress(age: number) {
  return steppedLeader(clamp((age + lead) / lead));
}

export function paintFilament(
  g: CanvasRenderingContext2D,
  branch: Branch,
  head: number,
  span: number,
  width: number,
  height: number,
  strength: number,
) {
  const tail = Math.max(0, head - span);
  g.save();
  g.globalCompositeOperation = "lighter";
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  let started = false;
  for (let i = 1; i < branch.points.length; i++) {
    const from = branch.travel[i - 1]!;
    const to = branch.travel[i]!;
    if (to <= tail || to <= from) continue;
    if (from >= head) break;
    const [x, y] = branch.points[i - 1]!;
    const [nx, ny] = branch.points[i]!;
    if (!started) {
      const start = clamp((tail - from) / (to - from));
      g.moveTo((x + (nx - x) * start) * width, (y + (ny - y) * start) * height);
      started = true;
    }
    const end = clamp((head - from) / (to - from));
    g.lineTo((x + (nx - x) * end) * width, (y + (ny - y) * end) * height);
  }
  g.globalAlpha = .42 * strength;
  g.lineWidth = 5.4;
  g.strokeStyle = "#6777ff";
  g.stroke();
  g.globalAlpha = strength;
  g.lineWidth = 1.5;
  g.strokeStyle = "#def7ff";
  g.stroke();
  g.restore();
}

function energy(local: number, age: number, head: number, b: Branch) {
  if (age < 0) {
    const wake = Math.exp(-(head - local) * 10);
    const flicker = .76 + .24 * Math.sin(age * 63 + local * 26 + b.echo * 44);
    return (.13 + .33 * wake) * flicker;
  }

  // The visible return stroke starts at attachment and outruns the stepped leader.
  const arrival = b.join > 0
    ? (1 - b.join) * returnTravel + b.echo + (local - b.join) * .09
    : (1 - local) * returnTravel;
  const t = age - arrival;
  const surge = Math.exp(-((t / .024) ** 2));
  // Restrikes favor the established trunk. Forks lose charge after the main pulse.
  const echo = b.join === 0
    ? .72 * Math.exp(-(((t - .082) / .015) ** 2)) +
      .41 * Math.exp(-(((t - .159) / .012) ** 2))
    : 0;
  const tail = .23 * ease((.19 - t) / .19);
  const flicker = .65 + .35 * Math.sin(t * 96 - local * 33 + b.echo * 35);
  return clamp(surge + echo + tail * flicker);
}

function paintRibbon(
  g: CanvasRenderingContext2D,
  b: Branch,
  head: number,
  age: number,
  width: number,
  height: number,
  strength: number,
) {
  const thickness = Math.min(width, height) * .0098 * b.weight * strength;
  for (let i = 1; i < b.points.length; i++) {
    const from = b.travel[i - 1]!;
    if (head <= from) break;
    const to = b.travel[i]!;
    const t = clamp((head - from) / (to - from));
    const local = from + (to - from) * t * .52;
    const charge = energy(local, age, head, b);
    if (charge < .025) continue;
    const [x, y] = b.points[i - 1]!;
    const [nx, ny] = b.points[i]!;

    const tail = 1 - (i - 1) / (b.points.length - 1) * .61;
    const ridge = i % 3 === 0 ? .57 : 1;
    const body = Math.max(
      .65,
      thickness * tail * ridge * (.17 + charge ** 1.35),
    );
    const x1 = x * width;
    const y1 = y * height;
    const x2 = (x + (nx - x) * t) * width;
    const y2 = (y + (ny - y) * t) * height;
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length < .01) continue;
    const dx = (y2 - y1) * body / length;
    const dy = (x1 - x2) * body / length;
    const end = i === b.points.length - 1 || t < 1 ? .05 : .79;

    g.beginPath();
    g.moveTo(x1 + dx, y1 + dy);
    g.lineTo(x2 + dx * end, y2 + dy * end);
    g.lineTo(x2 - dx * end * .75, y2 - dy * end * .75);
    g.lineTo(x1 - dx * .75, y1 - dy * .75);
    g.closePath();

    g.globalAlpha = clamp(charge * strength * .24);
    g.strokeStyle = "#646cff";
    g.lineWidth = 2 + 3 * charge;
    g.stroke();
    g.globalAlpha = clamp(charge * strength * 1.65);
    g.fillStyle = charge > .51 ? "#eff9ff" : "#a5b6ff";
    g.fill();
  }
}

export function paintStrike(
  g: CanvasRenderingContext2D,
  branches: Branch[],
  age: number,
  width: number,
  height: number,
  strength = 1,
) {
  if (age <= -lead || age > .42) return;
  const head = leaderProgress(age);
  g.save();
  g.lineJoin = "round";
  for (const b of branches) {
    if (head > b.join) paintRibbon(g, b, head, age, width, height, strength);
  }
  g.restore();
}

import { clamp, ease, randomFrom } from "../../../src/math/mod.ts";

const tau = Math.PI * 2;
const teeth = [0, .34, .20, .69, 1, .57, .73, .23, 0];

interface Tear {
  at: number;
  angle: number;
  width: number;
  depth: number;
  life: number;
}

/** One sheet deforms around the hole. The same coordinates carry the torn pieces. */
export function gravityCover(seed: number, direction: number) {
  const random = randomFrom(seed ^ 0x6ccc);
  const tears: Tear[] = Array.from({ length: 3 }, (_, i) => ({
    at: .27 + i * .23 + random() * .09,
    angle: i * tau / 3 + (random() - .5) * .65,
    width: .17 + random() * .09,
    depth: .48 - i * .054 + random() * .07,
    life: .57 + random() * .14,
  }));

  return (
    reach: number,
    horizon: number,
    strain: number,
    turn: number,
    age: number,
  ) => {
    const motion = tears.map((tear) => ({
      ...tear,
      stress: ease((age - tear.at + .19) / .19),
      open: ease((age - tear.at) / .16),
      flight: clamp((age - tear.at - .025) / tear.life),
    }));
    const openTears = motion.filter(({ open }) => open > 0);

    function point(angle: number, portion = 1): [number, number] {
      const phase = direction * angle;
      const stretch = .53 * Math.cos(phase * 3) +
        .16 * Math.sin(phase * 6 + .9);
      const r = horizon + reach * portion * (1 + strain * stretch);
      const curl = angle + turn -
        direction * .35 * strain * Math.sin(3 * phase + .42);
      return [Math.cos(curl) * r, Math.sin(curl) * r];
    }

    const outline = new Path2D();
    for (let i = 0; i < 232; i++) {
      const angle = i / 232 * tau;
      let portion = 1;
      for (const tear of openTears) {
        const relative = angle - tear.angle;
        const distance = relative - tau * Math.round(relative / tau);
        const position = (distance / tear.width + 1) * .5 * (teeth.length - 1);
        if (position <= 0 || position >= teeth.length - 1) continue;
        const step = Math.floor(position);
        const tooth = teeth[step]! +
          (teeth[step + 1]! - teeth[step]!) * (position - step);
        portion -= tooth * tear.depth * tear.open;
      }
      if (!i) outline.moveTo(...point(angle, portion));
      else outline.lineTo(...point(angle, portion));
    }
    outline.closePath();

    function draw(g: CanvasRenderingContext2D) {
      if (age < .08 || reach < 1) return;
      g.save();
      g.lineJoin = "round";
      g.lineCap = "round";
      for (const tear of motion) {
        if (tear.stress <= 0 || tear.flight >= 1) continue;
        const edge = new Path2D();
        for (const [i, tooth] of teeth.entries()) {
          const side = 2 * i / (teeth.length - 1) - 1;
          const angle = tear.angle + side * tear.width;
          const depth = tear.depth * tooth *
            Math.max(tear.open, tear.stress * .84);
          if (i === 0) edge.moveTo(...point(angle, 1 - depth));
          else edge.lineTo(...point(angle, 1 - depth));
        }

        const crack = tear.open > 0 ? 1 - ease(tear.flight) : .56 * tear.stress;
        g.globalAlpha = .30 * crack;
        g.strokeStyle = "#8d39fb";
        g.lineWidth = 6;
        g.stroke(edge);
        g.globalAlpha = .74 * crack;
        g.strokeStyle = "#eeb3ff";
        g.lineWidth = 1.35;
        g.stroke(edge);
        if (!tear.open) continue;

        const flight = tear.flight;
        const spin = direction * (flight * .22 + 2.15 * flight ** 1.64);
        const slide = 1 - .98 * flight ** 1.62;
        const width = tear.width * (1 - .83 * flight);
        const sail = new Path2D();
        const lip = new Path2D();
        for (const [i, tooth] of teeth.entries()) {
          const side = 2 * i / (teeth.length - 1) - 1;
          const angle = tear.angle + spin + side * width +
            direction * tooth * .29 * flight;
          const edge = point(
            angle,
            slide * (1 - tooth * tear.depth * tear.open),
          );
          if (!i) {
            sail.moveTo(...edge);
            lip.moveTo(...edge);
          } else {
            sail.lineTo(...edge);
            lip.lineTo(...edge);
          }
        }
        for (let i = teeth.length - 1; i >= 0; i--) {
          const side = 2 * i / (teeth.length - 1) - 1;
          sail.lineTo(...point(
            tear.angle + spin + side * width,
            slide *
              (1 + .15 * Math.sin(Math.PI * i / (teeth.length - 1)) * flight),
          ));
        }
        sail.closePath();
        g.globalAlpha = 1 - ease((flight - .73) / .27);
        g.fillStyle = "#080312";
        g.fill(sail);
        g.globalAlpha = .28 * (1 - flight);
        g.strokeStyle = "#a54bf1";
        g.lineWidth = 4;
        g.stroke(lip);
        g.globalAlpha = .85 * (1 - flight);
        g.strokeStyle = "#f2c4ff";
        g.lineWidth = 1.25;
        g.stroke(lip);

        for (const side of [-1, 1]) {
          const angle = tear.angle + spin + side * (width + .14 * flight);
          const r = slide * (.87 + side * .08);
          const chip = new Path2D();
          chip.moveTo(...point(angle, r * .82));
          chip.lineTo(...point(angle - direction * .07, r));
          chip.lineTo(...point(angle + direction * .024, r * .97));
          chip.closePath();
          g.globalAlpha = .8 * tear.open * (1 - flight);
          g.fillStyle = side < 0 ? "#e294ff" : "#7650b6";
          g.fill(chip);
        }
      }
      g.restore();
    }

    return { outline, draw };
  };
}

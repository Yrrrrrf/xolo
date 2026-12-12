import type { WelcomeEffect } from "../../../src/mod.ts";
import { defineCanvasEffect } from "../../../src/canvas/mod.ts";
import { clamp, ease, randomFrom } from "../../../src/math/mod.ts";
import { gravityCover } from "./cover-reveal.ts";
import { spiralPoint, weaveGravity } from "./logo-reveal.ts";
import { gravitySound } from "./sound.ts";

const tau = Math.PI * 2;
const revealAt = 2.60;
const duration = 5.14;

function current(
  inner: number,
  outer: number,
  phase: number,
  narrow: number,
  direction: number,
) {
  const ribbon = new Path2D();
  for (let i = 0; i <= 36; i++) {
    const point = spiralPoint(phase, direction, inner, outer, i / 36);
    if (!i) ribbon.moveTo(...point);
    else ribbon.lineTo(...point);
  }
  for (let i = 36; i >= 0; i--) {
    const t = i / 36;
    ribbon.lineTo(...spiralPoint(
      phase + direction * Math.sin(t * Math.PI) * narrow,
      direction,
      inner,
      outer,
      t,
    ));
  }
  ribbon.closePath();
  return ribbon;
}

function horizonRing(
  g: CanvasRenderingContext2D,
  radius: number,
  light: number,
  turn: number,
) {
  if (radius < .35 || light <= 0) return;
  const aura = g.createRadialGradient(0, 0, radius * .68, 0, 0, radius * 2.8);
  aura.addColorStop(0, "#c958fa00");
  aura.addColorStop(.17, "#d15bff86");
  aura.addColorStop(.47, "#6646ee45");
  aura.addColorStop(1, "#7839ff00");
  g.save();
  g.globalAlpha = light;
  g.fillStyle = aura;
  const glow = radius * 2.8;
  g.fillRect(-glow, -glow, 2 * glow, 2 * glow);
  g.fillStyle = "#000";
  g.beginPath();
  g.arc(0, 0, radius, 0, tau);
  g.fill();
  g.rotate(-.30 + Math.sin(turn * .58) * .23);
  const ring = g.createLinearGradient(-radius * 1.8, 0, radius * 1.8, 0);
  ring.addColorStop(0, "#5a49e800");
  ring.addColorStop(.23, "#9b65ffc3");
  ring.addColorStop(.58, "#ffeeff");
  ring.addColorStop(.76, "#e783ffd9");
  ring.addColorStop(1, "#e078ff00");
  g.lineCap = "round";
  g.beginPath();
  g.ellipse(0, 0, radius * 1.86, radius * .60, 0, .06, Math.PI - .07);
  g.strokeStyle = ring;
  g.lineWidth = Math.max(.8, radius * .04);
  g.stroke();
  g.beginPath();
  g.arc(0, 0, radius, Math.PI * 1.02, tau * .96);
  g.strokeStyle = "#a68bffac";
  g.lineWidth = Math.max(.5, radius * .017);
  g.stroke();
  g.restore();
}

export const gravity: WelcomeEffect = defineCanvasEffect({
  duration,
  revealAt,
  glow: "#e128ff9e",
  sound: gravitySound(revealAt),
  setup({ seed, mark, context: g }) {
    const random = randomFrom(seed);
    const angle = random() * tau;
    const direction = random() < .5 ? -1 : 1;
    const debris = Array.from({ length: 84 }, (_, i) => ({
      lane: i % 3,
      at: i < 33 ? .39 + random() * 1.49 : revealAt - .12 + random() * 1.44,
      life: .56 + random() * .66,
      reach: .58 + random() * .51,
      offset: (random() - .50) * 1.41,
      weight: .46 + random() ** 1.8 * 1.75,
      bright: random(),
    }));
    const { lanes, mark: drawMark, drawStreams } = weaveGravity(
      mark,
      seed,
      direction,
    );
    const coverAt = gravityCover(seed, direction);
    return ({ elapsed: time, width, height }) => {
        const bounds = mark.getBoundingClientRect();
        const art = Math.min(bounds.width, bounds.height) ||
          Math.min(width * .66, height * .55, 390);
        const age = time - revealAt;
        const pull = ease(age / 1.96);
        const intake = ease((time - 2.12) / .48);
        const swallowed = ease((age + .018) / .87);
        const seedLight = ease((time - .13) / .56);
        const settle = ease((time - .52) / 1.15);
        const turn = angle + direction *
            (.20 * time + .31 * time ** 2 + .78 * intake ** 2 +
              1.96 * swallowed ** 2);
        const vanish = 1 - ease((age - 1.77) / .43);
        const radius = art *
          (.025 + .080 * settle + .132 * Math.sin(pull * Math.PI)) * vanish;
        const field = Math.hypot(width, height) * .72;
        const reach = field * (1 - pull) ** 1.26;
        const strain = Math.sin(pull * Math.PI) ** .90;
        const surface = coverAt(
          reach,
          radius,
          strain,
          lanes[0]!.angle + turn - direction * 2.30,
          age,
        );
        const cover = surface.outline;
        const tailReach =
          (art * .58 * (1 - intake) + (reach + radius) * intake) * vanish;

        g.save();
        g.translate(width * .5, height * .5);
        g.save();
        g.clip(cover);
        g.fillStyle = "#020105";
        g.fillRect(-width * .5, -height * .5, width, height);
        if (time > .88 && radius > .35 && tailReach > radius) {
          const ink = g.createRadialGradient(
            0,
            0,
            radius * .8,
            0,
            0,
            tailReach,
          );
          ink.addColorStop(0, "#4a155892");
          ink.addColorStop(.21, "#9c2be6a3");
          ink.addColorStop(.51, "#44208c6e");
          ink.addColorStop(1, "#160a3600");
          const motion = ease((time - .88) / .78);
          for (const [i, lane] of lanes.entries()) {
            const ribbon = current(
              radius,
              tailReach,
              lane.angle + turn,
              .38 + .67 * strain,
              direction,
            );
            g.globalAlpha = motion * (.27 + .64 * strain) * (.92 - i * .13) *
              vanish;
            g.fillStyle = ink;
            g.fill(ribbon);
            g.strokeStyle = i === 0 ? "#d66af790" : "#7e61ec72";
            g.lineWidth = 1.45;
            g.stroke(ribbon);
            // Thin layers shear past one another inside each broad stream.
            for (let j = 0; j < 3; j++) {
              const phase = lane.angle + turn + direction * (.04 + j * .092);
              const drift = (time * (.48 + j * .035) + i * .36 + j * .17) % 1;
              const front = .09 + .73 * (1 - drift);
              const end = Math.min(.94, front + .12 + j * .032);
              g.beginPath();
              for (let k = 0; k <= 20; k++) {
                const t = front + (end - front) * k / 20;
                const point = spiralPoint(
                  phase,
                  direction,
                  radius,
                  tailReach,
                  t,
                );
                if (k === 0) g.moveTo(...point);
                else g.lineTo(...point);
              }
              g.globalAlpha = motion * vanish * (.16 * intake + .36 * strain) *
                Math.sin(drift * Math.PI);
              g.lineWidth = 1 + .5 * strain;
              g.strokeStyle = j === 0 ? "#eaa3ff" : "#976afb";
              g.stroke();
            }
          }
        }
        g.restore();

        if (pull > 0 && pull < 1) {
          g.globalAlpha = .31 * strain;
          g.strokeStyle = "#c563ed";
          g.lineWidth = 1 + strain;
          g.stroke(cover);
          g.globalAlpha = 1;
        }
        surface.draw(g);

        g.save();
        g.globalCompositeOperation = "lighter";
        g.lineCap = "round";
        for (const mote of debris) {
          const travel = (time - mote.at) / mote.life;
          if (travel <= 0 || travel >= 1) continue;
          const extent =
            (mote.at < revealAt - .15 ? art * .75 : field * (1 - pull * .70)) *
            mote.reach * vanish;
          const outer = radius + extent;
          if (extent < 1) continue;
          const weight = Math.sin(travel * Math.PI) * vanish;
          const head = 1 - travel ** 1.32;
          const tail = clamp(head + .05 + (1 - head) * .14 + strain * .05);
          const phase = lanes[mote.lane]!.angle + turn + mote.offset;
          g.beginPath();
          for (let i = 0; i <= 10; i++) {
            const progress = tail + (head - tail) * i / 10;
            const point = spiralPoint(
              phase,
              direction,
              radius * .96,
              outer,
              progress,
            );
            if (i === 0) g.moveTo(...point);
            else g.lineTo(...point);
          }
          g.globalAlpha = weight * (.46 + .33 * strain);
          g.lineWidth = mote.weight * (.53 + .63 * strain);
          g.strokeStyle = mote.bright > .90
            ? "#faddee"
            : mote.bright > .48
            ? "#da69fc"
            : "#785ced";
          g.stroke();
        }
        g.restore();

        if (swallowed < 1 && bounds.width && bounds.height) {
          const scale = 1 - .94 * swallowed;
          g.save();
          g.rotate(turn);
          g.scale(scale, scale);
          g.translate(-bounds.width * .5, -bounds.height * .5);
          drawMark(g, time, bounds.width, bounds.height);
          g.restore();
        }
        drawStreams(g, time, art, turn);
        horizonRing(g, radius, seedLight * vanish, turn);
        if (age > 2.15 && age < 2.43) {
          const collapse = (age - 2.15) / .28;
          g.strokeStyle = "#d5b7f9";
          g.globalAlpha = .45 * (1 - collapse) ** 2;
          g.lineWidth = 1;
          g.beginPath();
          g.ellipse(
            0,
            0,
            2 + art * .20 * collapse,
            1 + art * .12 * collapse,
            -.27,
            0,
            tau,
          );
          g.stroke();
          g.fillStyle = "#f9d8ff";
          g.beginPath();
          g.arc(0, 0, (1 - collapse) * art * .008, 0, tau);
          g.fill();
        }
        g.restore();
    };
  },
});

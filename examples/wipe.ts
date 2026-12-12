import type { WelcomeEffect } from "../src/mod.ts";

const revealAt = 2.6;
const duration = 3.45;

/** Example adapter shared by both marks. */
export const wipe: WelcomeEffect = {
  duration,
  revealAt,
  async prepare({ stage, logo, signal }) {
    const doc = stage.ownerDocument;
    const curtain = doc.createElement("div");
    const mark = doc.createElement("img");
    const glow = doc.createElement("div");

    Object.assign(curtain.style, {
      position: "absolute",
      inset: "0",
      display: "grid",
      placeItems: "center",
      background: "#101216",
    });
    Object.assign(mark.style, {
      width: "min(46vw, 210px)",
      height: "min(35vh, 150px)",
      objectFit: "contain",
      opacity: "0",
      touchAction: "manipulation",
      zIndex: "1",
    });
    Object.assign(glow.style, {
      position: "absolute",
      inset: "0",
      background:
        "radial-gradient(ellipse at center, #30394d, transparent 55%)",
      pointerEvents: "none",
      opacity: "0",
    });

    if (logo) {
      mark.src = String(logo);
      await mark.decode();
      signal.throwIfAborted();
    }
    mark.alt = "";
    mark.dataset.mark = "";
    curtain.append(glow, mark);
    stage.append(curtain);

    return {
      draw(elapsed) {
        const appear = Math.min(1, elapsed / 0.7);
        const reveal = Math.max(
          0,
          (elapsed - revealAt) / (duration - revealAt),
        );
        mark.style.opacity = String(appear);
        mark.style.transform = `scale(${0.88 + 0.12 * appear})`;
        glow.style.opacity = String(0.8 * appear);
        curtain.style.clipPath = `inset(${100 * reveal ** 2}% 0 0)`;
      },
    };
  },
};

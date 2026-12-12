import { createWelcome, type WelcomeController } from "../src/mod.ts";
import { createFlameEffect } from "./effects/flame/mod.ts";
import { frost } from "./effects/frost/mod.ts";
import { gravity } from "./effects/gravity/mod.ts";
import { lightning } from "./effects/lightning/mod.ts";
import { waves } from "./effects/waves/mod.ts";

const presets = {
  flame: { effect: createFlameEffect(), logo: "/effects/flame/mark.svg" },
  lightning: { effect: lightning, logo: "/effects/lightning/mark.svg" },
  waves: { effect: waves, logo: "/effects/waves/mark.svg" },
  frost: { effect: frost, logo: "/effects/frost/mark.svg" },
  gravity: { effect: gravity, logo: "/effects/gravity/mark.svg" },
};
const sound = document.querySelector<HTMLInputElement>("#sound");
const status = document.querySelector<HTMLElement>("#status");
let welcome: WelcomeController | undefined;
let lastButton: HTMLButtonElement | undefined;

for (
  const button of document.querySelectorAll<HTMLButtonElement>("[data-effect]")
) {
  button.addEventListener("click", async () => {
    const name = button.dataset.effect as keyof typeof presets;
    welcome?.destroy();
    lastButton = button;
    const current = createWelcome({
      content: "#app",
      ...presets[name],
      hiddenScreens: {
        secret: {
          content: "#secret",
          trigger: ["y", { tap: "[data-mark]", count: 2 }],
        },
        lab: { content: "#lab", trigger: { key: "s", presses: 5 } },
        orbit: { content: "#orbit", trigger: { sequence: "orbit" } },
      },
    });
    welcome = current;
    const result = await current.play({
      sound: sound?.checked,
    });
    if (welcome === current && status) {
      status.textContent = result.reason === "failed"
        ? "The effect could not play. Try it again."
        : "";
    }
  });
}

for (const button of document.querySelectorAll("[data-return]")) {
  button.addEventListener("click", () => {
    welcome?.showMain();
    lastButton?.focus();
  });
}

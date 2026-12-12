# xolo

[![JSR](https://jsr.io/badges/@yrrrrrf/xolo)](https://jsr.io/@yrrrrrf/xolo)
[![npm](https://img.shields.io/npm/v/xolo)](https://www.npmjs.com/package/xolo)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Framework-independent welcome transitions for browser applications.

Your app supplies the artwork, effect, and optional hidden screens. Xolo owns
the overlay stage, playback clock, input triggers, accessibility/focus handoff,
and the exact frame the destination screen is revealed.

## Install

The same package is published to JSR as `@yrrrrrf/xolo` and to npm as `xolo`.

```sh
# Deno (JSR)
deno add jsr:@yrrrrrf/xolo

# Node / bundlers (npm, pnpm, bun, yarn)
npm install xolo
```

The examples below import from `@yrrrrrf/xolo`. With the npm package, import
from `xolo` instead; subpaths are identical (`xolo/canvas`, `xolo/audio`,
`xolo/math`). It ships as ESM with type declarations and has no runtime
dependencies.

## Quick start

Import on the client after your page has mounted. Each screen is an existing
HTML element (or CSS selector) placed beside one another so hiding one never
hides another. Start alternate screens with the `hidden` attribute.

```ts
import { createWelcome, playOnce } from "@yrrrrrf/xolo";
import { myEffect } from "./effects/my-effect/mod.ts";

const welcome = createWelcome({
  content: "#app",
  logo: "/mark.svg",
  effect: myEffect,
  skipOnClick: true,
  onReveal(screen) {
    console.log("Revealing:", screen);
  },
  hiddenScreens: {
    secret: {
      content: "#secret",
      trigger: ["y", { tap: "[data-mark]", count: 2 }],
    },
    lab: { content: "#lab", trigger: { key: "s", presses: 5, withinMs: 2000 } },
    orbit: { content: "#orbit", trigger: { sequence: "orbit" } },
  },
});

const result = await playOnce(welcome, { sound: true });
```

## Hidden screen triggers

| Trigger          | Example                                                             |
| ---------------- | ------------------------------------------------------------------- |
| Single key       | `"y"`                                                               |
| Repeated key     | `{ key: "s", presses: 5, withinMs: 2000 }`                          |
| Word or sequence | `{ sequence: "orbit" }` or `{ sequence: ["ArrowUp", "ArrowDown"] }` |
| Tap / click      | `{ tap: "[data-mark]", count: 2, withinMs: 390, distancePx: 36 }`   |
| Trigger list     | `["y", { tap: "[data-mark]", count: 2 }]`                           |
| Custom predicate | `(event) => event.type === "my-event"`                              |
| Programmatic     | `welcome.selectScreen("lab")`                                       |

- Keyboard triggers are case-insensitive, default to a 1500 ms window, and
  ignore modified chords, held keys, and editable fields.
- Tap triggers automatically match `dblclick` / `click` on desktop and primary
  touch `pointerup` sequences on mobile.
- Input resets on every playback. The latest matched screen wins until
  `revealAt`. Call `welcome.showMain()` afterwards to return to the main screen.

## Authoring effects

### Canvas toolkit (`@yrrrrrf/xolo/canvas`)

Use `defineCanvasEffect` for Canvas 2D effects with managed DPR sizing, mark
element setup, sound scheduling, and cleanup:

```ts
import { defineCanvasEffect } from "@yrrrrrf/xolo/canvas";
import { ease } from "@yrrrrrf/xolo/math";

export const fade = defineCanvasEffect({
  duration: 2.4,
  revealAt: 1.4,
  glow: "#65ff9b80",
  sound: [
    {
      at: 0.1,
      span: 1.1,
      gain: 0.15,
      attack: 0.3,
      voice: "sine",
      sweep: [220, 440],
    },
  ],
  setup() {
    return ({ elapsed, width, height, context }) => {
      const alpha = elapsed < 1.4 ? 1 : 1 - ease((elapsed - 1.4) / 1.0);
      context.fillStyle = `rgba(0, 0, 0, ${alpha})`;
      context.fillRect(0, 0, width, height);
    };
  },
});
```

### Subpath exports

- `@yrrrrrf/xolo` — `createWelcome`, `playOnce`, `resetPlayed`, and core types
- `@yrrrrrf/xolo/canvas` — `defineCanvasEffect`, `canvasStage`, `placeMark`,
  `markReveal`, `markResolution`
- `@yrrrrrf/xolo/audio` — `createSound`, `SoundCue`, `SoundPlayer`
- `@yrrrrrf/xolo/math` — `clamp`, `ease`, `randomFrom`, `color`, `Point`

### Low-level `WelcomeEffect` contract

For custom renderers (WebGL, SVG, CSS, multi-canvas), implement `WelcomeEffect`
directly:

```ts
import type { WelcomeEffect } from "@yrrrrrf/xolo";

export const customEffect: WelcomeEffect = {
  duration: 3.0,
  revealAt: 2.0,
  prepare({ stage, logo, seed, sound, signal }) {
    // Mount elements into `stage` and return a draw loop + optional cleanup.
    return {
      draw(elapsed) {/* ... */},
      dispose() {/* ... */},
    };
  },
};
```

## Play once helper

```ts
import { playOnce, resetPlayed } from "@yrrrrrf/xolo";

await playOnce(welcome, { storage: "session", key: "xolo:seen" });
resetPlayed({ storage: "session", key: "xolo:seen" });
```

`playOnce` defaults to `sessionStorage` (`"session"`), also accepts `"local"` or
a custom `Storage`, and only marks the intro as seen on `"complete"`,
`"skipped"`, or `"reduced-motion"` (never on `"failed"`).

## Development

```sh
deno task test         # Run unit tests
deno task check        # Type-check public entrypoints
deno task publish:dry  # Verify JSR package and slow types
```

## License

MIT

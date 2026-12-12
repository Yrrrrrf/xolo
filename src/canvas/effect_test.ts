/// <reference lib="deno.ns" />
import { defineCanvasEffect } from "./mod.ts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

Deno.test("defineCanvasEffect manages canvas sizing, draw frames, and dispose", async () => {
  let cleared = 0;
  let disposed = false;
  const drawn: Array<{ elapsed: number; width: number; height: number }> = [];

  const context2d = {
    setTransform() {},
    clearRect() {
      cleared++;
    },
  };

  const doc = {
    defaultView: { devicePixelRatio: 2 },
    createElement(tag: string) {
      if (tag === "canvas") {
        return {
          style: {} as Record<string, string>,
          width: 0,
          height: 0,
          getContext: () => context2d,
        };
      }
      return {
        style: {} as Record<string, string>,
        dataset: {} as Record<string, string>,
        alt: "",
        src: "",
        hidden: false,
        decode: () => Promise.resolve(),
      };
    },
  };

  const stage = {
    ownerDocument: doc,
    clientWidth: 800,
    clientHeight: 600,
    append() {},
  };

  const effect = defineCanvasEffect({
    duration: 2,
    revealAt: 1,
    glow: "#fff",
    setup() {
      return {
        draw({ elapsed, width, height }) {
          drawn.push({ elapsed, width, height });
        },
        dispose() {
          disposed = true;
        },
      };
    },
  });

  const session = await effect.prepare({
    stage: stage as unknown as HTMLElement,
    seed: 7,
    sound: false,
    signal: new AbortController().signal,
  });

  session.draw(0.25);
  assert(
    drawn.length === 1 &&
      drawn[0]!.elapsed === 0.25 &&
      drawn[0]!.width === 800 &&
      drawn[0]!.height === 600 &&
      cleared === 1,
    "draw must receive sized frame metrics",
  );

  // Zero-size frames are skipped gracefully.
  stage.clientWidth = 0;
  session.draw(0.5);
  assert(drawn.length === 1, "Zero-size frames must be skipped");

  session.dispose?.();
  assert(disposed, "dispose must run custom cleanup");
});

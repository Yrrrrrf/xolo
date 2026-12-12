/// <reference lib="deno.ns" />
import { clamp, color, ease, randomFrom } from "./mod.ts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

Deno.test("math helpers are deterministic and clamped", () => {
  assert(clamp(-5) === 0 && clamp(2) === 1 && clamp(0.4) === 0.4, "clamp");
  assert(ease(0) === 0 && ease(1) === 1 && ease(0.5) === 0.5, "ease");
  assert(
    color([10, 20, 30], 0.5) === "rgba(10,20,30,0.5)",
    "color formats rgba",
  );

  const a = randomFrom(42);
  const b = randomFrom(42);
  for (let i = 0; i < 5; i++) {
    assert(a() === b(), "randomFrom must be deterministic per seed");
  }
});

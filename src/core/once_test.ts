/// <reference lib="deno.ns" />
import { playOnce, resetPlayed } from "./once.ts";
import type { PlayResult, WelcomeController } from "./types.ts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear() {
      data.clear();
    },
    getItem(key: string) {
      return data.get(key) ?? null;
    },
    key(index: number) {
      return [...data.keys()][index] ?? null;
    },
    removeItem(key: string) {
      data.delete(key);
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
  };
}

function stubController(
  results: PlayResult[],
): { controller: WelcomeController; count(): number } {
  let calls = 0;
  const controller: WelcomeController = {
    play() {
      const result = results[calls] ?? { screen: "main", reason: "complete" };
      calls++;
      return Promise.resolve(result);
    },
    skip() {},
    selectScreen: () => false,
    showMain() {},
    handleInput: () => false,
    destroy() {},
  };
  return {
    controller,
    count: () => calls,
  };
}

Deno.test("playOnce plays once, remembers in storage, and resetPlayed clears it", async () => {
  const storage = memoryStorage();
  const stub = stubController([{ screen: "main", reason: "complete" }]);

  const first = await playOnce(stub.controller, { storage, key: "test:seen" });
  assert(first.reason === "complete" && stub.count() === 1, "First run plays");

  const second = await playOnce(stub.controller, { storage, key: "test:seen" });
  assert(
    second.reason === "skipped" && stub.count() === 1,
    "Second run skips without calling play()",
  );

  resetPlayed({ storage, key: "test:seen" });
  const third = await playOnce(stub.controller, { storage, key: "test:seen" });
  assert(
    third.reason === "complete" && stub.count() === 2,
    "Reset allows playback again",
  );
});

Deno.test("playOnce does not mark seen when playback fails", async () => {
  const storage = memoryStorage();
  const stub = stubController([
    { screen: "main", reason: "failed", error: new Error("boom") },
    { screen: "main", reason: "complete" },
  ]);

  const first = await playOnce(stub.controller, { storage });
  assert(first.reason === "failed" && stub.count() === 1, "First run fails");

  const second = await playOnce(stub.controller, { storage });
  assert(
    second.reason === "complete" && stub.count() === 2,
    "Failed run must not block future playback",
  );
});

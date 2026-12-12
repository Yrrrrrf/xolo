/// <reference lib="deno.ns" />
import { matchTrigger } from "./trigger.ts";

function keydown(
  key: string,
  timeStamp = 0,
  options: KeyboardEventInit = {},
): Event {
  const event = new Event("keydown", { cancelable: true });
  Object.defineProperty(event, "timeStamp", { value: timeStamp });
  return Object.assign(event, { key, ...options });
}

function expect(actual: boolean, expected: boolean) {
  if (actual !== expected) {
    throw new Error(`Expected ${expected}, received ${actual}`);
  }
}

Deno.test("matches a single key without taking over text entry or shortcuts", () => {
  const match = matchTrigger("s");
  expect(match(keydown("S", 0, { shiftKey: true })), true);
  for (
    const options of [{ ctrlKey: true }, { repeat: true }, {
      isComposing: true,
    }]
  ) {
    expect(match(keydown("s", 0, options)), false);
  }
  const handled = keydown("s");
  handled.preventDefault();
  expect(match(handled), false);

  const textEntry = Object.assign(new EventTarget(), {
    isContentEditable: true,
  });
  let matched: boolean | undefined;
  textEntry.addEventListener("keydown", (event) => matched = match(event));
  textEntry.dispatchEvent(keydown("s"));
  expect(matched === false, true);
});

Deno.test("matches five real presses inside the configured time window", () => {
  const match = matchTrigger({ key: "s", presses: 5, withinMs: 400 });
  for (const at of [0, 100, 200, 300, 401]) {
    expect(match(keydown("s", at)), false);
  }
  expect(match(keydown("s", 401, { repeat: true })), false);
  expect(match(keydown("s", 500)), true);
  expect(match(keydown("s", 550)), false);
});

Deno.test("matches words and supports overlapping sequences of named keys", () => {
  const word = matchTrigger({ sequence: "Syntra" });
  for (const key of "syxsyntr") expect(word(keydown(key)), false);
  expect(word(keydown("Shift", 0, { shiftKey: true })), false);
  expect(word(keydown("A", 0, { shiftKey: true })), true);

  const arrows = matchTrigger({
    sequence: ["ArrowUp", "ArrowUp", "ArrowDown"],
  });
  for (let presses = 0; presses < 3; presses++) {
    expect(arrows(keydown("ArrowUp")), false);
  }
  expect(arrows(keydown("ArrowDown")), true);
});

Deno.test("starts fresh for each playback", () => {
  const settings = { sequence: "lab" };
  const firstRun = matchTrigger(settings);
  expect(firstRun(keydown("l")), false);
  expect(firstRun(keydown("a")), false);
  expect(matchTrigger(settings)(keydown("b")), false);
  expect(firstRun(keydown("b")), true);
});

Deno.test("lets a custom trigger match other event types", () => {
  const match = matchTrigger((event) => event.type === "enter-lab");
  expect(match(keydown("s")), false);
  expect(match(new Event("enter-lab")), true);
});

function targetFor(selector: string) {
  return Object.assign(new EventTarget(), {
    closest(query: string) {
      return query === selector ? this : null;
    },
  });
}

function pointerup(
  target: EventTarget,
  timeStamp: number,
  x: number,
  y: number,
  options: { pointerType?: string; isPrimary?: boolean } = {},
) {
  const event = new Event("pointerup", { cancelable: true });
  Object.defineProperty(event, "timeStamp", { value: timeStamp });
  Object.defineProperty(event, "target", { value: target });
  return Object.assign(event, {
    pointerType: "touch",
    isPrimary: true,
    clientX: x,
    clientY: y,
    ...options,
  });
}

Deno.test("matches tap/click gesture triggers on desktop and touch", () => {
  const mark = targetFor("[data-mark]");
  const other = targetFor("[data-other]");
  const doubleTap = matchTrigger({ tap: "[data-mark]", count: 2 });

  const dbl = new Event("dblclick", { cancelable: true });
  Object.defineProperty(dbl, "target", { value: mark });
  expect(doubleTap(dbl), true);

  const wrongDbl = new Event("dblclick", { cancelable: true });
  Object.defineProperty(wrongDbl, "target", { value: other });
  expect(doubleTap(wrongDbl), false);

  // Touch double-tap within time and distance.
  expect(doubleTap(pointerup(mark, 100, 10, 10)), false);
  expect(doubleTap(pointerup(mark, 300, 20, 20)), true);

  // Mouse pointerup is ignored for touch tap counting.
  expect(
    doubleTap(pointerup(mark, 400, 10, 10, { pointerType: "mouse" })),
    false,
  );
  // Too far apart resets the sequence.
  expect(doubleTap(pointerup(mark, 500, 10, 10)), false);
  expect(doubleTap(pointerup(mark, 600, 200, 200)), false);
  expect(doubleTap(pointerup(mark, 700, 205, 205)), true);

  // Single tap/click trigger.
  const single = matchTrigger({ tap: "[data-mark]", count: 1 });
  const click = new Event("click", { cancelable: true });
  Object.defineProperty(click, "target", { value: mark });
  expect(single(click), true);
});

Deno.test("matches trigger lists when any item matches", () => {
  const mark = targetFor("[data-mark]");
  const match = matchTrigger(["y", { tap: "[data-mark]", count: 2 }]);
  expect(match(keydown("x")), false);
  expect(match(keydown("y")), true);
  const dbl = new Event("dblclick", { cancelable: true });
  Object.defineProperty(dbl, "target", { value: mark });
  expect(match(dbl), true);
});

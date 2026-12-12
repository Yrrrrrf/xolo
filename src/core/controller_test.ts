/// <reference lib="deno.ns" />
import { createWelcome, type WelcomeEffect } from "./mod.ts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

class MotionPreference extends EventTarget {
  matches = false;

  reduce() {
    this.matches = true;
    this.dispatchEvent(
      Object.assign(new Event("change"), { matches: this.matches }),
    );
  }
}

class TestWindow {
  readonly motion = new MotionPreference();
  readonly frames = new Map<number, FrameRequestCallback>();
  readonly timers = new Map<number, { at: number; callback: () => void }>();
  now = 0;
  #next = 0;

  matchMedia() {
    return this.motion;
  }

  requestAnimationFrame(callback: FrameRequestCallback) {
    const id = ++this.#next;
    this.frames.set(id, callback);
    return id;
  }

  cancelAnimationFrame(id: number) {
    this.frames.delete(id);
  }

  setTimeout(callback: () => void, delay: number) {
    const id = ++this.#next;
    this.timers.set(id, { at: this.now + delay, callback });
    return id;
  }

  clearTimeout(id: number) {
    this.timers.delete(id);
  }

  async step(now: number) {
    await Promise.resolve();
    this.now = now;
    for (const [id, { at, callback }] of this.timers) {
      if (at > now) continue;
      this.timers.delete(id);
      callback();
    }
    const frames = [...this.frames.values()];
    this.frames.clear();
    for (const draw of frames) draw(now);
  }
}

class TestElement {
  readonly style: Record<string, string> = {};
  readonly dataset: Record<string, string> = {};
  readonly attributes = new Map<string, string>();
  readonly children: TestElement[] = [];
  parentElement: TestElement | null = null;
  id = "";
  constructor(readonly ownerDocument: TestDocument) {}

  get hidden(): boolean | string {
    const value = this.getAttribute("hidden");
    return value === "until-found" ? value : value !== null;
  }

  set hidden(value: boolean | string) {
    if (value === "until-found") this.setAttribute("hidden", value);
    else this.toggleAttribute("hidden", Boolean(value));
  }

  get inert() {
    return this.hasAttribute("inert");
  }

  set inert(value: boolean) {
    this.toggleAttribute("inert", value);
    if (value && this.contains(this.ownerDocument.activeElement)) {
      this.ownerDocument.activeElement = this.ownerDocument.body;
    }
  }

  get isConnected(): boolean {
    return this.ownerDocument.body.contains(this);
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }

  getAttribute(name: string) {
    return this.attributes.get(name) ?? null;
  }

  hasAttribute(name: string) {
    return this.attributes.has(name);
  }

  removeAttribute(name: string) {
    this.attributes.delete(name);
  }

  toggleAttribute(name: string, force: boolean) {
    if (force) this.setAttribute(name, "");
    else this.removeAttribute(name);
    return force;
  }

  append(...children: TestElement[]) {
    for (const child of children) {
      child.remove();
      child.parentElement = this;
      this.children.push(child);
    }
  }

  remove() {
    const parent = this.parentElement;
    if (!parent) return;
    parent.children.splice(parent.children.indexOf(this), 1);
    this.parentElement = null;
  }

  contains(candidate: TestElement | null): boolean {
    return candidate === this ||
      this.children.some((child) => child.contains(candidate));
  }

  querySelector(selector: string): TestElement | null {
    for (const child of this.children) {
      const match = `#${child.id}` === selector
        ? child
        : child.querySelector(selector);
      if (match) return match;
    }
    return null;
  }

  focus() {
    this.ownerDocument.activeElement = this;
  }
}

class TestDocument extends EventTarget {
  readonly defaultView = new TestWindow();
  readonly body = new TestElement(this);
  activeElement = this.body;
  hidden = false;

  createElement() {
    return new TestElement(this);
  }

  querySelector(selector: string) {
    return this.body.querySelector(selector);
  }
}

const idleEffect: WelcomeEffect = {
  duration: 1,
  revealAt: 0.5,
  prepare: () => ({ draw() {} }),
};

function setup() {
  const doc = new TestDocument();
  const main = doc.createElement();
  const lab = doc.createElement();
  main.id = "app";
  lab.id = "lab";
  doc.body.append(main, lab);
  return {
    doc,
    view: doc.defaultView,
    main,
    lab,
    options: {
      document: doc as unknown as Document,
      content: "#app",
      hiddenScreens: { lab: { content: "#lab" } },
      effect: idleEffect,
    },
  };
}

Deno.test("commits the selected screen before drawing the first reveal frame", async () => {
  const { options, main, lab, view } = setup();
  const frames: Array<{ revealed: boolean; locked: boolean }> = [];
  const welcome = createWelcome({
    ...options,
    effect: {
      ...idleEffect,
      prepare() {
        return {
          draw() {
            frames.push({
              revealed: Boolean(main.hidden) && !lab.hidden,
              locked: main.inert && lab.inert,
            });
          },
        };
      },
    },
  });

  const playback = welcome.play();
  await view.step(0);
  assert(
    welcome.selectScreen("lab"),
    "The destination must remain selectable while covered",
  );
  await view.step(499);
  assert(
    frames.at(-1)?.revealed === false,
    "The selected screen must stay hidden while covered",
  );
  await view.step(500);
  assert(
    frames.at(-1)?.revealed,
    "The effect's first reveal frame must expose the selected screen",
  );
  assert(
    frames.at(-1)?.locked,
    "Revealing content stays inert until the overlay leaves",
  );
  assert(
    !welcome.selectScreen("main"),
    "Selection must close before the first reveal frame",
  );
  await view.step(1000);
  const outcome = await playback;
  assert(
    outcome.reason === "complete" && outcome.screen === "lab",
    "The selected screen must win",
  );
  assert(
    !lab.inert && main.inert,
    "Only the selected screen should be interactive",
  );
  welcome.destroy();
});

Deno.test("dispatches key patterns and custom input to named screens", async () => {
  const { options, lab, doc, view } = setup();
  const arcade = doc.createElement();
  arcade.id = "arcade";
  doc.body.append(arcade);
  const welcome = createWelcome({
    ...options,
    hiddenScreens: {
      lab: { content: "#lab", trigger: { key: "l", presses: 2 } },
      arcade: {
        content: "#arcade",
        trigger: (event) => event.type === "arcade",
      },
    },
  });

  const playback = welcome.play();
  assert(
    welcome.handleInput(new Event("arcade")),
    "Custom input must select its named screen",
  );
  function press() {
    const event = Object.assign(new Event("keydown", { cancelable: true }), {
      key: "l",
    });
    doc.dispatchEvent(event);
    return event.defaultPrevented;
  }
  assert(
    !press() && press(),
    "Only the complete key pattern may consume the input",
  );
  await view.step(0);
  await view.step(500);
  assert(
    !welcome.handleInput(new Event("arcade")),
    "Custom input must not change a committed destination",
  );
  await view.step(1000);
  assert(
    (await playback).screen === "lab" && !lab.hidden,
    "The last matched screen must be shown",
  );
  welcome.destroy();
});

Deno.test("replay aborts pending setup and disposes a late session once", async () => {
  const { options, view } = setup();
  let first: { stage: HTMLElement; signal: AbortSignal } | undefined;
  let currentStage: HTMLElement | undefined;
  let draws = 0;
  let disposals = 0;
  const lateSession = {
    draw() {
      throw new Error("A replaced session cannot draw");
    },
    dispose() {
      disposals++;
    },
  };
  const pending = Promise.withResolvers<typeof lateSession>();
  const welcome = createWelcome({
    ...options,
    effect: {
      ...idleEffect,
      prepare({ stage, signal }) {
        if (!first) {
          first = { stage, signal };
          return pending.promise;
        }
        currentStage = stage;
        return { draw: () => void draws++ };
      },
    },
  });

  const original = welcome.play();
  const replacement = welcome.play();
  assert(
    (await original).reason === "replaced",
    "Replay must settle the superseded run",
  );
  assert(first?.signal.aborted, "The old setup must observe cancellation");
  assert(
    currentStage !== first.stage,
    "Async setups must get isolated stage elements",
  );
  assert(
    !first.stage.isConnected && currentStage?.isConnected,
    "Only the replacement stage may remain mounted",
  );
  pending.resolve(lateSession);
  await view.step(0);
  assert(
    disposals === 1 && draws === 1,
    "Late setup must dispose without interrupting the new run",
  );
  await view.step(1000);
  assert(
    (await replacement).reason === "complete",
    "The replacement should finish normally",
  );
  welcome.destroy();
});

Deno.test("a frame error settles playback and leaves the host interactive", async () => {
  const { options, main, lab, doc, view } = setup();
  const boom = new Error("Drawing failed");
  let disposed = false;
  const welcome = createWelcome({
    ...options,
    effect: {
      ...idleEffect,
      prepare() {
        return {
          draw() {
            throw boom;
          },
          dispose() {
            disposed = true;
          },
        };
      },
    },
  });

  const playback = welcome.play();
  await view.step(0);
  const outcome = await playback;
  assert(
    outcome.reason === "failed" && outcome.error === boom,
    "Return the failure to the host",
  );
  assert(disposed, "Failed runs must release their effects");
  assert(
    doc.body.children.length === 2,
    "Failed runs must remove their overlay",
  );
  assert(
    !main.hidden && !main.inert && lab.hidden,
    "The main screen must recover from failure",
  );
  welcome.destroy();
});

Deno.test("a stalled preparation times out and restores interactive content", async () => {
  const { options, main, view } = setup();
  let pendingSignal: AbortSignal | undefined;
  const welcome = createWelcome({
    ...options,
    prepareTimeoutMs: 25,
    effect: {
      ...idleEffect,
      prepare({ signal }) {
        pendingSignal = signal;
        return new Promise(() => {});
      },
    },
  });

  const playback = welcome.play();
  await view.step(25);
  assert(
    (await playback).reason === "failed",
    "Readiness timeouts must settle stalled playback",
  );
  assert(
    pendingSignal?.aborted && !main.inert,
    "Timeout must abort setup and unlock the host",
  );
  welcome.destroy();
});

Deno.test("a motion preference change stops playback and restores focus", async () => {
  const { options, main, doc, view } = setup();
  const button = doc.createElement();
  button.setAttribute("tabindex", "0");
  main.append(button);
  button.focus();
  const welcome = createWelcome(options);

  const playback = welcome.play();
  await view.step(0);
  view.motion.reduce();
  assert(
    (await playback).reason === "reduced-motion",
    "Respect preference changes while playing",
  );
  assert(
    doc.activeElement === button,
    "Restore focus to the previous control when it is available",
  );
  welcome.destroy();
});

Deno.test("destroy restores the host's original visibility and inert state", async () => {
  const { options, lab, main, view } = setup();
  main.inert = true;
  lab.setAttribute("hidden", "until-found");
  const welcome = createWelcome(options);

  const playback = welcome.play();
  await view.step(0);
  welcome.destroy();
  assert(
    (await playback).reason === "destroyed",
    "Destroy must settle active playback",
  );
  assert(
    main.inert && !main.hidden,
    "Preserve the host's original main screen state",
  );
  assert(
    lab.getAttribute("hidden") === "until-found" && !lab.inert,
    "Restore the original hidden attribute and inert state",
  );
  assert(
    !view.frames.size && !view.timers.size,
    "Destroy must release scheduler resources",
  );
});

Deno.test("calls onReveal once with the committed screen at revealAt", async () => {
  const { options, view } = setup();
  const revealed: string[] = [];
  const welcome = createWelcome({
    ...options,
    onReveal(screen) {
      revealed.push(screen);
    },
  });

  const playback = welcome.play();
  await view.step(0);
  welcome.selectScreen("lab");
  await view.step(499);
  assert(
    revealed.join(",") === "",
    "onReveal must not fire while covered",
  );
  await view.step(500);
  assert(
    revealed.join(",") === "lab",
    "onReveal must fire once at revealAt with the committed screen",
  );
  await view.step(750);
  assert(
    revealed.join(",") === "lab",
    "onReveal must only fire once per playback",
  );
  await view.step(1000);
  assert((await playback).screen === "lab", "Selected screen must complete");
  welcome.destroy();
});

Deno.test("skipOnClick skips playback when clicking the stage", async () => {
  const { options, doc, view } = setup();
  let stage: HTMLElement | undefined;
  const welcome = createWelcome({
    ...options,
    skipOnClick: true,
    effect: {
      ...idleEffect,
      prepare(ctx) {
        stage = ctx.stage;
        return { draw() {} };
      },
    },
  });

  const playback = welcome.play();
  await view.step(0);
  assert(stage !== undefined, "Stage must be created");
  const click = new Event("click", { cancelable: true });
  Object.defineProperty(click, "target", { value: stage });
  doc.dispatchEvent(click);
  assert(
    (await playback).reason === "skipped",
    "Clicking the stage with skipOnClick must skip playback",
  );
  welcome.destroy();
});

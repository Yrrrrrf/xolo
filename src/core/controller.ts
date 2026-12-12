import { createScreens, MAIN_SCREEN } from "./screens.ts";
import type {
  EffectSession,
  EndReason,
  PlayOptions,
  PlayResult,
  WelcomeController,
  WelcomeOptions,
} from "./types.ts";

const defaultPrepareTimeout = 4000;

interface Run {
  screen: string;
  committed: boolean;
  stage: HTMLElement;
  abort: AbortController;
  resolve: (result: PlayResult) => void;
  matches: Map<string, (event: Event) => boolean>;
  frame?: number;
  timeout?: number;
  session?: EffectSession;
  focused?: HTMLElement;
}

function createStage(doc: Document, background: string): HTMLElement {
  const stage = doc.createElement("div");
  stage.dataset.welcome = "";
  stage.dataset.phase = "covered";
  stage.setAttribute("aria-hidden", "true");
  Object.assign(stage.style, {
    position: "fixed",
    inset: "0",
    zIndex: "2147483647",
    overflow: "hidden",
    isolation: "isolate",
    background,
  });
  return stage;
}

/** Mount one welcome controller around content the host already owns. */
export function createWelcome(options: WelcomeOptions): WelcomeController {
  const doc = options.document ??
    (typeof options.content === "string"
      ? globalThis.document
      : options.content.ownerDocument);
  const view = doc?.defaultView;
  if (!view || !doc.body) {
    throw new Error("Welcome needs a mounted browser document.");
  }
  const win: Window = view;

  const {
    effect,
    logo,
    background = "#000",
    prepareTimeoutMs = defaultPrepareTimeout,
    skipOnClick = false,
    onReveal,
  } = options;
  const { duration, revealAt } = effect;
  if (
    !Number.isFinite(duration) || !Number.isFinite(revealAt) || revealAt < 0 ||
    duration <= revealAt || !Number.isFinite(prepareTimeoutMs) ||
    prepareTimeoutMs <= 0
  ) {
    throw new RangeError(
      "Welcome requires 0 ≤ revealAt < duration and a positive setup timeout.",
    );
  }

  const screens = createScreens(doc, options);
  const motion = win.matchMedia("(prefers-reduced-motion: reduce)");
  let active: Run | undefined;
  let destroyed = false;

  function finish(run: Run, reason: EndReason, error?: unknown): void {
    if (active !== run) return;
    active = undefined;
    if (run.frame !== undefined) win.cancelAnimationFrame(run.frame);
    win.clearTimeout(run.timeout);
    if (reason === "failed" && !run.committed) run.screen = MAIN_SCREEN;
    run.stage.remove();
    screens.show(run.screen);
    run.abort.abort();
    try {
      run.session?.dispose?.();
    } catch (disposeError) {
      if (reason === "complete") {
        reason = "failed";
        error = disposeError;
      }
    }
    if (
      !active && !destroyed && reason !== "replaced" &&
      (run.screen !== MAIN_SCREEN || run.focused)
    ) {
      screens.focus(run.screen, run.focused);
    }
    run.resolve(
      error === undefined
        ? { screen: run.screen, reason }
        : { screen: run.screen, reason, error },
    );
  }

  function selectScreen(screen: string): boolean {
    if (!active || active.committed || !screens.has(screen)) return false;
    active.screen = screen;
    return true;
  }

  function handleInput(event: Event): boolean {
    const run = active;
    if (!run || run.committed || event.defaultPrevented) return false;
    try {
      for (const [screen, matches] of run.matches) {
        if (matches(event) && active === run) return selectScreen(screen);
      }
    } catch (error) {
      finish(run, "failed", error);
    }
    return false;
  }

  async function prepare(run: Run, playOptions: PlayOptions): Promise<void> {
    try {
      const session = await effect.prepare({
        stage: run.stage,
        logo,
        seed: playOptions.seed ??
          globalThis.crypto.getRandomValues(new Uint32Array(1))[0] ?? 0,
        sound: playOptions.sound ?? false,
        signal: run.abort.signal,
      });
      if (active !== run) {
        session.dispose?.();
        return;
      }
      win.clearTimeout(run.timeout);
      run.session = session;
      let start: number | undefined;

      const draw = (now: number): void => {
        if (active !== run) return;
        start ??= now;
        const elapsed = (now - start) / 1000;
        if (elapsed >= duration) {
          finish(run, "complete");
          return;
        }
        try {
          if (!run.committed && elapsed >= revealAt) {
            run.committed = true;
            screens.show(run.screen, true);
            run.stage.dataset.phase = "reveal";
            run.stage.style.background = "transparent";
            onReveal?.(run.screen);
          }
          if (active !== run) return;
          session.draw(elapsed);
          if (active === run) run.frame = win.requestAnimationFrame(draw);
        } catch (error) {
          finish(run, "failed", error);
        }
      };

      run.frame = win.requestAnimationFrame(draw);
    } catch (error) {
      finish(run, "failed", error);
    }
  }

  function play(playOptions: PlayOptions = {}): Promise<PlayResult> {
    if (destroyed) {
      throw new Error("This welcome controller has been destroyed.");
    }
    const previouslyFocused = active?.focused ?? screens.focusedElement();
    if (active) finish(active, "replaced");
    if (destroyed || active) {
      return Promise.resolve({
        screen: MAIN_SCREEN,
        reason: destroyed ? "destroyed" : "replaced",
      });
    }
    if (motion.matches || doc.hidden) {
      screens.show(MAIN_SCREEN);
      return Promise.resolve({
        screen: MAIN_SCREEN,
        reason: motion.matches ? "reduced-motion" : "interrupted",
      });
    }

    return new Promise((resolve) => {
      const stage = createStage(doc, background);
      const abort = new AbortController();
      const run: Run = {
        screen: MAIN_SCREEN,
        stage,
        abort,
        resolve,
        matches: screens.startMatchers(),
        committed: false,
        focused: previouslyFocused,
      };
      active = run;
      doc.body.append(stage);
      screens.show(MAIN_SCREEN, true);
      doc.addEventListener("keydown", (event) => {
        if (event.defaultPrevented) return;
        if (event.key === "Escape" || handleInput(event)) {
          event.preventDefault();
          if (event.key === "Escape") finish(run, "skipped");
        }
      }, { signal: abort.signal });
      for (const input of ["dblclick", "pointerup"] as const) {
        doc.addEventListener(input, (event) => {
          handleInput(event);
        }, { signal: abort.signal });
      }
      doc.addEventListener("click", (event) => {
        if (event.defaultPrevented) return;
        if (handleInput(event)) return;
        if (
          skipOnClick &&
          (event.target === stage ||
            (event.target !== null &&
              typeof event.target === "object" &&
              stage.contains(event.target as Node)))
        ) {
          finish(run, "skipped");
        }
      }, { signal: abort.signal });
      doc.addEventListener("visibilitychange", () => {
        if (doc.hidden) finish(run, "interrupted");
      }, { signal: abort.signal });
      motion.addEventListener("change", (event) => {
        if (event.matches) finish(run, "reduced-motion");
      }, { signal: abort.signal });
      run.timeout = win.setTimeout(() => {
        finish(
          run,
          "failed",
          new Error("The welcome effect took too long to prepare."),
        );
      }, prepareTimeoutMs);
      void prepare(run, playOptions);
    });
  }

  screens.show(MAIN_SCREEN);
  return {
    play,
    skip() {
      if (active) finish(active, "skipped");
    },
    selectScreen,
    handleInput,
    showMain() {
      if (!active && !destroyed) screens.show(MAIN_SCREEN);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (active) finish(active, "destroyed");
      screens.restore();
    },
  };
}

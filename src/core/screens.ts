import { matchTrigger, type Trigger } from "./trigger.ts";
import type { WelcomeOptions } from "./types.ts";

export const MAIN_SCREEN = "main";

interface Screen {
  element: HTMLElement;
  hidden: string | null;
  inert: boolean;
  trigger?: Trigger;
}

interface Screens {
  has(name: string): boolean;
  show(name: string, locked?: boolean): void;
  focusedElement(): HTMLElement | undefined;
  focus(name: string, preferred?: HTMLElement): void;
  startMatchers(): Map<string, (event: Event) => boolean>;
  restore(): void;
}

function resolveElement(
  doc: Document,
  value: string | HTMLElement,
): HTMLElement {
  const element = typeof value === "string"
    ? doc.querySelector<HTMLElement>(value)
    : value;
  if (
    !element || !("hidden" in element) || element.ownerDocument !== doc ||
    element === doc.body || !doc.body.contains(element)
  ) {
    throw new TypeError(
      "Welcome content must be an HTML element mounted inside the document body.",
    );
  }
  return element;
}

function focusTarget(element: HTMLElement): void {
  const hadTabIndex = element.hasAttribute("tabindex");
  if (!hadTabIndex) element.setAttribute("tabindex", "-1");
  element.focus({ preventScroll: true });
  if (!hadTabIndex) element.removeAttribute("tabindex");
}

/** Own the visibility and focus state of the host's screen elements. */
export function createScreens(
  doc: Document,
  options: WelcomeOptions,
): Screens {
  const screens = new Map<string, Screen>();
  function add(
    name: string,
    content: string | HTMLElement,
    trigger?: Trigger,
  ): void {
    if (screens.has(name) || !name) {
      throw new TypeError("Each hidden screen needs a unique name.");
    }
    const element = resolveElement(doc, content);
    for (const screen of screens.values()) {
      if (
        element.contains(screen.element) || screen.element.contains(element)
      ) {
        throw new TypeError(
          "Welcome screen elements must be distinct and cannot contain each other.",
        );
      }
    }
    if (trigger !== undefined) matchTrigger(trigger);
    screens.set(name, {
      element,
      hidden: element.getAttribute("hidden"),
      inert: element.inert,
      trigger,
    });
  }

  add(MAIN_SCREEN, options.content);
  for (const [name, screen] of Object.entries(options.hiddenScreens ?? {})) {
    add(name, screen.content, screen.trigger);
  }

  return {
    has: (name: string): boolean => screens.has(name),
    show(name: string, locked = false): void {
      for (const [candidate, { element }] of screens) {
        element.hidden = candidate !== name;
        element.inert = locked || candidate !== name;
      }
    },
    focusedElement(): HTMLElement | undefined {
      const focused = doc.activeElement;
      if (
        focused &&
        [...screens.values()].some(({ element }) => element.contains(focused))
      ) {
        return focused as HTMLElement;
      }
    },
    focus(name: string, preferred?: HTMLElement): void {
      const element = screens.get(name)?.element;
      if (element) {
        focusTarget(
          preferred && element.contains(preferred) ? preferred : element,
        );
      }
    },
    startMatchers(): Map<string, (event: Event) => boolean> {
      const matches = new Map<string, (event: Event) => boolean>();
      for (const [name, { trigger }] of screens) {
        if (trigger !== undefined) matches.set(name, matchTrigger(trigger));
      }
      return matches;
    },
    restore(): void {
      for (const { element, hidden, inert } of screens.values()) {
        if (hidden === null) element.removeAttribute("hidden");
        else element.setAttribute("hidden", hidden);
        element.inert = inert;
      }
    },
  };
}

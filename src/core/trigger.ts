/** A key, a timed key pattern, a tap/click gesture, a predicate, or a list of triggers. */
export type Trigger =
  | string
  | { key: string; presses?: number; withinMs?: number }
  | { sequence: string | readonly string[]; withinMs?: number }
  | { tap: string; count?: number; withinMs?: number; distancePx?: number }
  | ((event: Event) => boolean)
  | readonly Trigger[];

const defaultWindowMs = 1500;
const defaultTapWindowMs = 390;
const defaultTapDistancePx = 36;
const modifierKeys = new Set(["Alt", "AltGraph", "Control", "Meta", "Shift"]);

interface TapEventLike extends Event {
  pointerType?: string;
  isPrimary?: boolean;
  clientX?: number;
  clientY?: number;
}

function closestMatch(event: Event, selector: string): boolean {
  const origin = event.composedPath?.()[0] ?? event.target;
  return Boolean(
    origin &&
      "closest" in origin &&
      typeof origin.closest === "function" &&
      origin.closest(selector),
  );
}

function readKey(event: Event): string | undefined {
  if (event.type !== "keydown" || event.defaultPrevented) return;

  const input = event as KeyboardEvent;
  if (
    typeof input.key !== "string" || input.repeat || input.isComposing ||
    input.altKey || input.ctrlKey || input.metaKey ||
    modifierKeys.has(input.key)
  ) return;

  const origin = event.composedPath()[0] ?? event.target;
  if (origin && "isContentEditable" in origin && origin.isContentEditable) {
    return;
  }
  if (
    origin && "closest" in origin && typeof origin.closest === "function" &&
    origin.closest("input, textarea, select")
  ) return;

  return input.key.toLowerCase();
}

function matchTap(
  selector: string,
  count: number,
  withinMs: number,
  distancePx: number,
): (event: Event) => boolean {
  if (!selector) {
    throw new RangeError("A tap trigger needs a nonempty CSS selector.");
  }
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new RangeError("A tap trigger needs a positive tap count.");
  }
  if (!Number.isFinite(withinMs) || withinMs <= 0) {
    throw new RangeError("A tap trigger needs a positive, finite timeout.");
  }
  if (!Number.isFinite(distancePx) || distancePx < 0) {
    throw new RangeError(
      "A tap trigger needs a non-negative, finite distance.",
    );
  }

  const taps: { at: number; x: number; y: number }[] = [];
  return (event) => {
    if (event.defaultPrevented || !closestMatch(event, selector)) return false;
    if (count === 1 && event.type === "click") return true;
    if (count === 2 && event.type === "dblclick") return true;
    if (event.type !== "pointerup") return false;

    const pointer = event as TapEventLike;
    if (pointer.pointerType !== "touch" || pointer.isPrimary === false) {
      return false;
    }
    const x = pointer.clientX ?? 0;
    const y = pointer.clientY ?? 0;
    const at = event.timeStamp;
    const prev = taps[taps.length - 1];
    if (
      prev &&
      (at - prev.at > withinMs ||
        Math.hypot(x - prev.x, y - prev.y) > distancePx)
    ) {
      taps.length = 0;
    }
    taps.push({ at, x, y });
    if (taps.length < count) return false;
    taps.length = 0;
    return true;
  };
}

function isTriggerList(trigger: Trigger): trigger is readonly Trigger[] {
  return Array.isArray(trigger);
}

/** Create an independent matcher for one playback. The timeout covers the full sequence. */
export function matchTrigger(trigger: Trigger): (event: Event) => boolean {
  if (typeof trigger === "function") return trigger;
  if (isTriggerList(trigger)) {
    if (!trigger.length) {
      throw new RangeError("A trigger list must contain at least one trigger.");
    }
    const matchers = trigger.map((item) => matchTrigger(item));
    return (event) => matchers.some((matches) => matches(event));
  }

  if (typeof trigger === "object" && "tap" in trigger) {
    return matchTap(
      trigger.tap,
      trigger.count ?? 2,
      trigger.withinMs ?? defaultTapWindowMs,
      trigger.distancePx ?? defaultTapDistancePx,
    );
  }

  const settings = typeof trigger === "string" ? { key: trigger } : trigger;
  const keys = "sequence" in settings
    ? Array.from(settings.sequence)
    : [settings.key];
  const count = "key" in settings ? settings.presses ?? 1 : keys.length;
  const withinMs = settings.withinMs ?? defaultWindowMs;
  if (!Number.isSafeInteger(count) || count < 1 || keys.some((key) => !key)) {
    throw new RangeError(
      "A welcome trigger needs a nonempty key pattern and a positive press count.",
    );
  }
  if (!Number.isFinite(withinMs) || withinMs <= 0) {
    throw new RangeError("A welcome trigger needs a positive, finite timeout.");
  }

  const pattern = keys.map((key) => key.toLowerCase());
  const recent: { key: string; at: number }[] = [];
  return (event) => {
    const key = readKey(event);
    if (key === undefined) return false;

    // Keep the last contiguous candidate so matching also works across overlapping prefixes.
    recent.push({ key, at: event.timeStamp });
    if (recent.length > count) recent.shift();
    const first = recent[0];
    if (
      !first || recent.length !== count ||
      event.timeStamp - first.at > withinMs ||
      !recent.every((input, index) =>
        input.key === pattern[index % pattern.length]
      )
    ) return false;

    recent.length = 0;
    return true;
  };
}

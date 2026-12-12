/**
 * Framework-independent welcome transitions for browser applications.
 *
 * Your app supplies the artwork, effect, and optional hidden screens. Xolo owns
 * the overlay stage, playback clock, input triggers, focus handoff, and the
 * exact frame the destination screen is revealed.
 *
 * @example
 * ```ts
 * import { createWelcome, playOnce, type WelcomeEffect } from "@yrrrrrf/xolo";
 *
 * declare const myEffect: WelcomeEffect;
 *
 * const welcome = createWelcome({
 *   content: "#app",
 *   logo: "/mark.svg",
 *   effect: myEffect,
 *   skipOnClick: true,
 *   hiddenScreens: { secret: { content: "#secret", trigger: "y" } },
 * });
 *
 * const result = await playOnce(welcome, { sound: true });
 * console.log(result.screen, result.reason);
 * ```
 *
 * @module
 */
export * from "./core/mod.ts";

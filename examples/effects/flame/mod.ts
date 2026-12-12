import type { WelcomeEffect } from "../../../src/mod.ts";
import { createFlameEffect as createFlame } from "./flame.js";

export function createFlameEffect(
  choreographyUrl?: string | URL,
): WelcomeEffect {
  return createFlame(choreographyUrl);
}

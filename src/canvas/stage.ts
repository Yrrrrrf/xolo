import type { EffectContext } from "../core/types.ts";

export interface CanvasStage {
  context: CanvasRenderingContext2D;
  mark: HTMLImageElement;
  size(): { width: number; height: number };
}

export async function canvasStage(
  { stage, logo, signal }: EffectContext,
  glow: string,
): Promise<CanvasStage> {
  const doc = stage.ownerDocument;
  const canvas = doc.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D is unavailable.");
  Object.assign(canvas.style, {
    position: "absolute",
    inset: "0",
    width: "100%",
    height: "100%",
  });

  const mark = doc.createElement("img");
  mark.alt = "";
  mark.dataset.mark = "";
  Object.assign(mark.style, {
    position: "absolute",
    left: "50%",
    top: "50%",
    width: "min(66vw, 55svh, 390px)",
    height: "auto",
    maxHeight: "65svh",
    objectFit: "contain",
    touchAction: "manipulation",
    filter: `drop-shadow(0 0 24px ${glow})`,
    opacity: "0",
  });
  if (logo) {
    mark.src = String(logo);
    await mark.decode();
  } else {
    mark.hidden = true;
  }
  signal.throwIfAborted();
  stage.append(canvas, mark);

  return {
    context,
    mark,
    size() {
      const width = stage.clientWidth;
      const height = stage.clientHeight;
      const scale = Math.min(doc.defaultView?.devicePixelRatio ?? 1, 2);
      const pixelWidth = Math.round(width * scale);
      const pixelHeight = Math.round(height * scale);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.clearRect(0, 0, width, height);
      return { width, height };
    },
  };
}

export function placeMark(
  mark: HTMLImageElement,
  opacity: number,
  scale: number,
): void {
  mark.style.opacity = String(opacity);
  mark.style.transform = `translate(-50%, -50%) scale(${scale})`;
}

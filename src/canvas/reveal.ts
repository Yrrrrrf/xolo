import { ease } from "../math/mod.ts";

/** Side length, in cells, of the square grid that `markReveal` uses. */
export const markResolution = 152;

/**
 * Build a drawer that reveals the logo cell by cell, each cell lighting up in
 * `tint` and then settling to the original artwork.
 *
 * `arrivals` holds one arrival time in seconds per cell, in row-major order
 * (`markResolution * markResolution` entries). `settle` is how long a cell takes
 * to become solid. The returned function draws the logo into `w` × `h` at
 * `time`, and draws it plainly once every cell has settled.
 */
export function markReveal(
  logo: HTMLImageElement,
  arrivals: Float32Array,
  tint: readonly [number, number, number],
  settle: number,
): (g: CanvasRenderingContext2D, time: number, w: number, h: number) => void {
  const doc = logo.ownerDocument;
  const art = doc.createElement("canvas");
  const matte = doc.createElement("canvas");
  const glow = doc.createElement("canvas");
  const size = markResolution;
  matte.width =
    matte.height =
    glow.width =
    glow.height =
      size;
  const ink = art.getContext("2d")!;
  const mask = matte.getContext("2d")!;
  const light = glow.getContext("2d")!;
  const coverage = mask.createImageData(size, size);
  const emission = light.createImageData(size, size);
  let ready = 0;
  for (let i = 0; i < arrivals.length; i++) {
    const p = i * 4;
    emission.data[p] = tint[0];
    emission.data[p + 1] = tint[1];
    emission.data[p + 2] = tint[2];
    ready = Math.max(ready, arrivals[i]! + settle * 2.5);
  }

  return (g: CanvasRenderingContext2D, time: number, w: number, h: number) => {
    if (logo.hidden || !w || !h) return;
    if (time >= ready) {
      g.drawImage(logo, 0, 0, w, h);
      return;
    }
    const pw = Math.ceil(w);
    const ph = Math.ceil(h);
    if (art.width !== pw || art.height !== ph) {
      art.width = pw;
      art.height = ph;
    }
    for (let i = 0; i < arrivals.length; i++) {
      const age = (time - arrivals[i]!) / settle;
      const solid = ease(age);
      coverage.data[i * 4 + 3] = 255 * solid;
      emission.data[i * 4 + 3] = 206 * solid * (1 - ease((age - .55) / 1.95));
    }
    mask.putImageData(coverage, 0, 0);
    light.putImageData(emission, 0, 0);
    ink.clearRect(0, 0, pw, ph);
    ink.drawImage(logo, 0, 0, pw, ph);
    ink.globalCompositeOperation = "destination-in";
    ink.drawImage(matte, 0, 0, pw, ph);
    ink.globalCompositeOperation = "source-atop";
    ink.drawImage(glow, 0, 0, pw, ph);
    ink.globalCompositeOperation = "source-over";
    g.drawImage(art, 0, 0, w, h);
  };
}

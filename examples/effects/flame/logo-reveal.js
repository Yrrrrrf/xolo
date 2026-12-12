import { clamp, color, ease } from "../../../src/math/mod.ts";

export function createLogoReveal(
  { canvas, viewport, logoSvg, profiles, logoReadyAt },
) {
  const logo = new DOMParser().parseFromString(logoSvg, "image/svg+xml");
  const geometrySize = Number(
    logo.documentElement.getAttribute("viewBox").split(/\s+/)[2],
  );
  const mapSize = 144;
  const finishedLogo = new Image();
  finishedLogo.src = "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(logoSvg);
  const scene = document.createElement("canvas");
  scene.width = scene.height = geometrySize;
  const sceneCtx = scene.getContext("2d");
  const map = document.createElement("canvas");
  map.width = map.height = mapSize;
  const mapCtx = map.getContext("2d");
  const ctx = canvas.getContext("2d");
  const mask = document.createElement("canvas");
  mask.width = mask.height = geometrySize;
  const maskCtx = mask.getContext("2d");
  for (const path of logo.querySelectorAll("#silhouette path")) {
    maskCtx.fill(
      new Path2D(path.getAttribute("d")),
      path.getAttribute("fill-rule") || "nonzero",
    );
  }
  const gradientStart = logo.querySelector("linearGradient");
  const colorStops = [...gradientStart.querySelectorAll("stop")].map((stop) =>
    stop.getAttribute("stop-color")
  );
  const mapRows = Array.from({ length: mapSize }, (_, row) => {
    const u = clamp(
      ((row + .5) * geometrySize / mapSize -
        Number(gradientStart.getAttribute("y1"))) /
        (Number(gradientStart.getAttribute("y2")) -
          Number(gradientStart.getAttribute("y1"))),
    );
    return colorStops[0].slice(1).match(/../g).map((hex, c) => {
      const from = parseInt(hex, 16);
      const to = parseInt(colorStops[1].slice(1, 7).match(/../g)[c], 16);
      return Math.round(from + (to - from) * u);
    });
  });

  function decodeTrack([start, end, color, size, packed]) {
    const bytes = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0));
    const data = new DataView(bytes.buffer);
    const points = [];
    for (let i = 0; i < bytes.length; i += 4) {
      points.push([
        data.getInt16(i, true) / 10,
        data.getInt16(i + 2, true) / 10,
      ]);
    }
    return { start, end, color, size, points };
  }
  function pointAt(track, time) {
    const p = clamp((time - track.start) / (track.end - track.start)) *
      (track.points.length - 1);
    const i = Math.min(Math.floor(p), track.points.length - 2);
    const u = p - i;
    const [x, y] = track.points[i], [nextX, nextY] = track.points[i + 1];
    return [x + (nextX - x) * u, y + (nextY - y) * u];
  }

  const loaded = new Map();
  async function profileAt(index) {
    await finishedLogo.decode();
    if (!loaded.has(index)) {
      const profile = profiles[index];
      const image = new Image();
      image.src = profile.field;
      const request = image.decode().then(() => {
        const reader = document.createElement("canvas");
        reader.width = reader.height = mapSize;
        const pixels = reader.getContext("2d");
        pixels.drawImage(image, 0, 0);
        const rgba = pixels.getImageData(0, 0, mapSize, mapSize).data;
        const field = Float32Array.from(
          { length: mapSize * mapSize },
          (_, i) => rgba[4 * i] * 5.5 / 255,
        );
        return { field, tracks: profile.runs.map(decodeTrack) };
      }).catch((error) => {
        loaded.delete(index);
        throw error;
      });
      loaded.set(index, request);
    }
    return loaded.get(index);
  }

  function spawn(tracks, random) {
    const sparks = [];
    function scatter(time, x, y, color, trajectory, speed) {
      const angle = trajectory + (random() - .5) * 3.6;
      sparks.push({
        born: time,
        x,
        y,
        color,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: .19 + random() * .42,
        radius: .45 + random() * 1.35,
        drift: 15 + random() * 90,
      });
    }
    for (const track of tracks) {
      for (
        let t = track.start + .025;
        t < track.end;
        t += .023 + random() * .04
      ) {
        const [x, y] = pointAt(track, t);
        const [tx, ty] = pointAt(track, t - .012);
        const backwards = Math.atan2(ty - y, tx - x);
        scatter(t, x, y, track.color, backwards, 36 + random() * 162);
        if (random() > .43) {
          scatter(t, x, y, track.color, backwards, 45 + random() * 140);
        }
      }
    }
    const [x, y] = tracks[0].points[0];
    for (let i = 0; i < 33; i++) {
      scatter(
        .52 + random() * .12,
        x,
        y,
        [255, 161, 85],
        random() * Math.PI * 2,
        45 + random() * 269,
      );
    }
    return sparks;
  }

  const heatPixels = mapCtx.createImageData(mapSize, mapSize);
  function drawReveal(field, time) {
    if (time < 1.35) return;
    const data = heatPixels.data;
    const clean = ease((time - 4.02) / .41);
    for (let y = 0; y < mapSize; y++) {
      const [r, g, b] = mapRows[y];
      for (let x = 0; x < mapSize; x++) {
        const i = y * mapSize + x;
        const age = time - field[i];
        const fill = ease(age / .4) * (.69 + .31 * ease((age + .06) / .65));
        const offset = age - .035;
        const heat = Math.abs(offset) < .28
          ? Math.exp(-126 * offset * offset) * (1 - clean)
          : 0;
        const alpha = Math.max(clean + fill * (1 - clean), heat * .63);
        const warmth = .38 * heat;
        data[i * 4] = r * (1 - warmth) + 255 * warmth;
        data[i * 4 + 1] = g * (1 - warmth) + 102 * warmth;
        data[i * 4 + 2] = b * (1 - warmth) + 180 * warmth;
        data[i * 4 + 3] = 255 * alpha;
      }
    }
    mapCtx.putImageData(heatPixels, 0, 0);
    sceneCtx.globalCompositeOperation = "source-over";
    sceneCtx.clearRect(0, 0, geometrySize, geometrySize);
    sceneCtx.drawImage(map, 0, 0, geometrySize, geometrySize);
    sceneCtx.globalCompositeOperation = "destination-in";
    sceneCtx.drawImage(mask, 0, 0);
    ctx.drawImage(scene, 0, 0);
  }

  function glow(x, y, radius, rgb, alpha) {
    if (alpha <= 0) return;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color(rgb, alpha));
    gradient.addColorStop(.35, color(rgb, alpha * .25));
    gradient.addColorStop(1, color(rgb, 0));
    ctx.fillStyle = gradient;
    ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  }
  function stroke(x, y, toX, toY, width, tint) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(toX, toY);
    ctx.lineWidth = width;
    ctx.strokeStyle = tint;
    ctx.stroke();
  }

  function drawTrail(track, time) {
    const tail = track.size > .5 ? .32 : .19;
    if (time < track.start || time > track.end + tail) return;
    const end = Math.min(time, track.end);
    const start = Math.max(track.start, time - tail);
    const opacity = ease((time - track.start) / .075) *
      (1 - ease((time - track.end) / tail));
    const steps = 24;
    let [x, y] = pointAt(track, start);
    for (let i = 1; i <= steps; i++) {
      const t = start + (end - start) * i / steps;
      const [u, v] = pointAt(track, t);
      const age = time - t;
      const strength = opacity * Math.exp(-age * 9);
      stroke(
        x,
        y,
        u,
        v,
        (2 + 4 * strength) * track.size,
        color(track.color, strength * .61),
      );
      stroke(
        x,
        y,
        u,
        v,
        (1 + strength) * track.size,
        color([255, 223, 197], strength * .9),
      );
      x = u;
      y = v;
    }
    glow(x, y, (23 + opacity * 12) * track.size, track.color, opacity * .72);
    glow(x, y, Math.max(2, 6 * track.size), [255, 234, 216], opacity);
  }
  function drawMotes(sparks, time) {
    for (const spark of sparks) {
      const age = time - spark.born;
      if (age < 0 || age > spark.life) continue;
      const power = (1 - age / spark.life) ** 1.6 * Math.min(1, age / .022);
      const reach = -Math.expm1(-2.4 * age) / 2.4;
      const x = spark.x + spark.vx * reach;
      const y = spark.y + spark.vy * reach + (spark.drift * age * age);
      stroke(
        x,
        y,
        x - spark.vx * .015 * power,
        y - spark.vy * .015 * power,
        Math.max(.5, spark.radius * power),
        color(spark.color, power * .88),
      );
    }
  }
  function placeFlameCanvas(target) {
    const outer = viewport.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio, 2);
    const width = Math.round(outer.width * dpr),
      height = Math.round(outer.height * dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const scale = (target.width / geometrySize) * dpr;
    ctx.setTransform(
      scale,
      0,
      0,
      scale,
      (target.left - outer.left) * dpr,
      (target.top - outer.top) * dpr,
    );
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  function drawFrame(profile, sparks, elapsed, speed, bounds) {
    placeFlameCanvas(bounds);
    const t = elapsed * speed;
    if (t < .44) return;
    const settle = ease((elapsed - 4.16) / (logoReadyAt - 4.16));
    if (settle < 1) drawReveal(profile.field, t);
    if (settle > 0) {
      // The forming logo stays underneath the full-brightness SVG.
      ctx.globalAlpha = settle;
      ctx.drawImage(finishedLogo, 0, 0, geometrySize, geometrySize);
      ctx.globalAlpha = 1;
    }
    if (settle === 1) return;
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    for (const track of profile.tracks) drawTrail(track, t);
    drawMotes(sparks, t);
    const [x, y] = profile.tracks[0].points[0];
    const ignition = Math.exp(-(((t - .59) / .082) ** 2));
    glow(x, y, 57, [255, 126, 53], ignition * .81);
    glow(x, y, 7, [255, 238, 219], ignition);
    if (ignition > .05) {
      stroke(
        x - 28 * ignition,
        y,
        x + 28 * ignition,
        y,
        1,
        color([255, 155, 89], .55 * ignition),
      );
      stroke(
        x,
        y - 18 * ignition,
        x,
        y + 18 * ignition,
        .8,
        color([255, 200, 141], .55 * ignition),
      );
    }
  }
  function drawIgnition([x, y], intensity, bounds) {
    if (intensity <= 0) return;
    ctx.save();
    const outer = viewport.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio, 2);
    const scale = bounds.width * dpr / geometrySize;
    ctx.setTransform(
      scale,
      0,
      0,
      scale,
      (bounds.left - outer.left) * dpr,
      (bounds.top - outer.top) * dpr,
    );
    ctx.globalCompositeOperation = "lighter";
    const localX = (outer.width * x + outer.left - bounds.left) * dpr / scale;
    const localY = (outer.height * y + outer.top - bounds.top) * dpr / scale;
    glow(localX, localY, 43, [255, 117, 36], .83 * intensity);
    glow(localX, localY, 9, [255, 238, 180], intensity);
    ctx.restore();
  }

  function drawRemaining(survivalMask, bounds) {
    placeFlameCanvas(bounds);
    ctx.drawImage(finishedLogo, 0, 0, geometrySize, geometrySize);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(survivalMask, 0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  return { profileAt, spawn, drawFrame, drawIgnition, drawRemaining };
}

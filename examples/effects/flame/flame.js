import { createBurnReveal } from "./cover-reveal.js";
import { createFlameAudio } from "./sound.js";
import { createLogoReveal } from "./logo-reveal.js";
import { ease, randomFrom } from "../../../src/math/mod.ts";

/**
 * Mount the original yrrrrrf renderer in the stage Xolo owns for each replay.
 * The SVG and choreography are a matched pair.
 * @param {string | URL} [choreographyUrl]
 * @returns {import("../../../src/mod.ts").WelcomeEffect}
 */
export function createFlameEffect(
  choreographyUrl = "/effects/flame/choreography.json",
) {
  const logoReadyAt = 4.36;
  const burnAt = 4.52;
  const duration = 6.3;
  const audio = createFlameAudio();
  let previousProfile = -1;
  const artwork = new Map();

  function loadArtwork(logoUrl) {
    const key = String(logoUrl);
    if (!artwork.has(key)) {
      const resource = async (url) => {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Could not load ${url}.`);
        return response;
      };
      artwork.set(
        key,
        Promise.all([
          resource(logoUrl).then((response) => response.text()),
          resource(choreographyUrl).then((response) => response.json()),
        ]).catch((error) => {
          artwork.delete(key);
          throw error;
        }),
      );
    }
    return artwork.get(key);
  }

  function ignitionPlan(seed, bounds, width, height) {
    const random = randomFrom(seed ^ 0x39b71a42);
    const first = {
      x: .5 + (random() - .5) * .12 * bounds.width / width,
      y: .5 + (random() - .5) * .12 * bounds.height / height,
      delay: 0,
    };
    const quadrant = Math.floor(random() * 4);
    const second = {
      x: .5 + (quadrant & 1 ? 1 : -1) * (.27 + random() * .11),
      y: .5 + (quadrant & 2 ? 1 : -1) * (.27 + random() * .12),
      delay: .28 + random() * .12,
    };
    return [first, second];
  }

  function prepareBurn(stage, burnCanvas, seed, bounds) {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const ignitions = ignitionPlan(seed, bounds, width, height);
    const reveal = createBurnReveal(burnCanvas, {
      width,
      height,
      ignitions,
      duration: duration - burnAt,
      seed,
    });
    return { width, height, artWidth: bounds.width, ignitions, reveal };
  }

  function drawIgnitions(logo, ignitions, elapsed, bounds) {
    for (const { x, y, delay } of ignitions) {
      const age = elapsed - burnAt - delay;
      // The first spark grows out of the finished logo. The second appears once its delay expires.
      const lead = delay === 0 ? .145 : 0;
      const heat = ease((age + lead) / (lead || .065)) * (1 - ease(age / .20));
      logo.drawIgnition([x, y], heat, bounds);
    }
  }

  return {
    duration,
    revealAt: burnAt,
    async prepare(
      { stage, logo: logoUrl = "/effects/flame/mark.svg", seed, sound, signal },
    ) {
      if (sound) audio.unlock();
      const [logoSvg, profiles] = await loadArtwork(logoUrl);
      signal.throwIfAborted();

      const doc = stage.ownerDocument;
      const art = doc.createElement("div");
      art.dataset.mark = "";
      Object.assign(art.style, {
        position: "absolute",
        zIndex: "2",
        top: "50%",
        left: "50%",
        width: "min(75vw, 65svh, 468px)",
        aspectRatio: "1",
        transform: "translate(-50%, -50%)",
        touchAction: "manipulation",
      });
      const renderLayer = (zIndex) => {
        const layer = doc.createElement("canvas");
        Object.assign(layer.style, {
          position: "absolute",
          inset: "0",
          width: "100%",
          height: "100%",
          pointerEvents: "none",
          zIndex,
        });
        layer.hidden = true;
        stage.append(layer);
        return layer;
      };
      const burnCanvas = renderLayer("1");
      const canvas = renderLayer("3");
      stage.append(art);

      const logo = createLogoReveal({
        canvas,
        viewport: stage,
        logoSvg,
        profiles,
        logoReadyAt,
      });
      const profileCount = profiles.length;
      const random = randomFrom(seed);
      const speed = .98 + random() * .039;
      const avoidPrevious = previousProfile >= 0 && profileCount > 1;
      const count = profileCount - Number(avoidPrevious);
      let profileIndex = Math.floor(random() * count);
      if (avoidPrevious && profileIndex >= previousProfile) profileIndex++;
      const profile = await logo.profileAt(profileIndex);
      signal.throwIfAborted();
      previousProfile = profileIndex;
      const sparks = logo.spawn(profile.tracks, random);
      let burn = prepareBurn(
        stage,
        burnCanvas,
        seed,
        art.getBoundingClientRect(),
      );
      let soundStarted = false;

      return {
        draw(elapsed) {
          const bounds = art.getBoundingClientRect();
          if (
            burn.width !== stage.clientWidth ||
            burn.height !== stage.clientHeight || burn.artWidth !== bounds.width
          ) {
            burn = prepareBurn(stage, burnCanvas, seed, bounds);
          }
          if (sound && !soundStarted && elapsed < .35) {
            try {
              soundStarted = audio.start({
                seed,
                speed,
                tracks: profile.tracks,
                burnAt,
                duration,
                ignitions: burn.ignitions,
              }, elapsed);
            } catch (error) {
              soundStarted = true;
              console.warn("Could not start the intro sound.", error);
            }
          }
          if (elapsed < burnAt) {
            logo.drawFrame(profile, sparks, elapsed, speed, bounds);
          } else {
            burn.reveal.draw(elapsed - burnAt);
            logo.drawRemaining(burn.reveal.remainingMask, bounds);
            burnCanvas.hidden = false;
          }
          drawIgnitions(logo, burn.ignitions, elapsed, bounds);
          canvas.hidden = false;
        },
        dispose() {
          if (soundStarted) audio.stop();
        },
      };
    },
  };
}

import { clamp, randomFrom } from "../../../src/math/mod.ts";

/**
 * Schedule the effects against the same clock as the logo and burn.
 * All timings are in seconds. Ignitions use the burn renderer's { x, y, delay }.
 */
export function scheduleFlameSound(context, destination, {
  startTime,
  duration,
  seed,
  speed,
  tracks,
  burnAt,
  ignitions,
}) {
  const random = randomFrom(seed ^ 0x34d7bf89);
  const noise = context.createBuffer(
    1,
    Math.ceil(3 * context.sampleRate),
    context.sampleRate,
  );
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = 2 * random() - 1;

  const output = context.createGain();
  output.gain.value = .62;
  output.connect(destination);
  const sources = new Set();

  function voice(
    source,
    { time, length, level, attack, sustain, pan },
    filter,
  ) {
    const start = startTime + time;
    const end = startTime + Math.min(duration, time + length);
    const peak = Math.min(start + attack, end - .001);
    const volume = context.createGain();
    const stereo = context.createStereoPanner?.();
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(level, peak);
    volume.gain.exponentialRampToValueAtTime(
      Math.max(.001, level * sustain),
      peak + (end - peak) * .72,
    );
    volume.gain.linearRampToValueAtTime(0, end);
    if (filter) {
      source.connect(filter);
      filter.connect(volume);
    } else {
      source.connect(volume);
    }
    if (stereo) {
      stereo.pan.value = pan;
      volume.connect(stereo);
      stereo.connect(output);
    } else {
      volume.connect(output);
    }
    sources.add(source);
    source.onended = () => {
      source.disconnect();
      filter?.disconnect();
      volume.disconnect();
      stereo?.disconnect();
      sources.delete(source);
      if (sources.size === 0) output.disconnect();
    };
    return { start, end };
  }

  function noiseCue(
    {
      time,
      length,
      level,
      frequency,
      pan = 0,
      attack = .004,
      sustain = .10,
      q = .65,
    },
  ) {
    if (time + .002 >= duration) return;
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const { start, end } = voice(source, {
      time,
      length,
      level,
      attack,
      sustain,
      pan,
    }, filter);
    source.loop = end - start > noise.duration;
    source.start(start, random() * Math.max(0, noise.duration - (end - start)));
    source.stop(end);
  }

  function toneCue({ time, length, level, from, to, pan = 0 }) {
    if (time + .002 >= duration) return;
    const source = context.createOscillator();
    const { start, end } = voice(source, {
      time,
      length,
      level,
      attack: .014,
      sustain: .06,
      pan,
    });
    source.frequency.setValueAtTime(from, start);
    source.frequency.exponentialRampToValueAtTime(
      to,
      start + (end - start) * .86,
    );
    source.start(start);
    source.stop(end);
  }

  const spark = tracks[0].start / speed;
  noiseCue({
    time: spark,
    length: .19,
    level: .54,
    frequency: 4350,
    attack: .002,
    sustain: .03,
  });
  toneCue({ time: spark, length: .09, level: .09, from: 1510, to: 420 });
  noiseCue({ time: spark + .052, length: .24, level: .22, frequency: 1440 });

  for (const [index, track] of tracks.entries()) {
    if (index === 0) continue;
    const from = track.start / speed;
    const length = (track.end - track.start) / speed;
    const pan = index % 2 === 0 ? .4 : -.4;
    const mainTrail = index <= 2;
    if (mainTrail) {
      noiseCue({
        time: from,
        length,
        level: .13,
        frequency: 650,
        pan,
        attack: .42,
        sustain: .42,
      });
    }
    const count = mainTrail ? 5 : 2;
    for (let i = 0; i < count; i++) {
      const time = from + length * (i + .08 + .44 * random()) / count;
      noiseCue({
        time,
        length: .045 + .055 * random(),
        level: (mainTrail ? .17 : .15) + .10 * random(),
        frequency: 1950 + 2900 * random(),
        pan,
        sustain: .035,
      });
    }
  }

  for (const [index, ignition] of ignitions.entries()) {
    const time = burnAt + ignition.delay;
    const pan = clamp((ignition.x - .5) * 1.6, -.66, .66);
    const strength = index === 0 ? 1 : .73;
    noiseCue({
      time,
      length: .24,
      level: .54 * strength,
      frequency: 1460,
      pan,
      attack: .013,
    });
    noiseCue({
      time,
      length: .78,
      level: .30 * strength,
      frequency: 440,
      pan,
      attack: .07,
      sustain: .27,
    });
    toneCue({
      time,
      length: .43,
      level: .20 * strength,
      from: 167 + index * 47,
      to: 71 + index * 21,
      pan,
    });
    toneCue({
      time,
      length: .22,
      level: .072 * strength,
      from: 294 + index * 65,
      to: 139,
      pan,
    });
  }

  const burnDuration = duration - burnAt;
  noiseCue({
    time: burnAt + .085,
    length: burnDuration - .085,
    level: .19,
    frequency: 580,
    attack: .20,
    sustain: .40,
  });
  for (let i = 0; i < 17; i++) {
    const fraction = (i + random()) / 17;
    noiseCue({
      time: burnAt + .12 + (burnDuration - .22) * fraction,
      length: .025 + .065 * random(),
      level: (.15 + .12 * random()) * (1 - fraction * .78),
      frequency: 2250 + 3300 * random(),
      pan: (random() - .5) * 1.3,
      sustain: .03,
    });
  }

  return () => {
    if (sources.size === 0) return;
    const now = context.currentTime;
    output.gain.cancelScheduledValues(now);
    output.gain.setValueAtTime(output.gain.value, now);
    output.gain.linearRampToValueAtTime(0, now + .022);
    for (const source of sources) source.stop(now + .023);
  };
}

export function createFlameAudio() {
  let context;
  let stopTrack;
  const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;

  return {
    supported: Boolean(AudioContext),
    unlock() {
      if (!AudioContext) return;
      try {
        context ??= new AudioContext();
        if (context.state !== "running") context.resume().catch(() => {});
      } catch {
        // The visual intro remains available if the device cannot open an audio context.
      }
    },
    start(options, elapsed) {
      if (context?.state !== "running") return false;
      stopTrack?.();
      stopTrack = scheduleFlameSound(context, context.destination, {
        ...options,
        startTime: context.currentTime - elapsed,
      });
      return true;
    },
    stop() {
      stopTrack?.();
      stopTrack = undefined;
    },
  };
}

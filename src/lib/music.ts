/**
 * The sound of the forest. There is no recording: the tune, the insects, the birds and the wind are all worked out here and
 * played live by the browser, a little different every time, so nobody else owns any of it.
 *
 * Wooden keys play short figures and then leave room, over two or three long low notes, with a breath of flute now and then.
 * High up it's open and airy. Further down it gets closer, duller and quieter. At night crickets and tree frogs take over.
 */

type Random = () => number;

const clamp = (v: number, from = 0, to = 1) => Math.min(to, Math.max(from, v));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (from: number, to: number, v: number) => {
  const k = clamp((v - from) / (to - from));
  return k * k * (3 - 2 * k);
};

// ---- What is written -------------------------------------------------------------------------------------------------------

/** G, B flat, C, D and E. Tuned in whole-number ratios, as wooden instruments often are, so long notes ring without beating. */
export const RATIOS = [1, 6 / 5, 4 / 3, 3 / 2, 5 / 3] as const;
const TONIC = 98;
/** Notes are counted in steps up this scale from a low G, five to an octave. */
export const pitchOf = (step: number) => TONIC * 2 ** Math.floor(step / 5) * RATIOS[((step % 5) + 5) % 5];
/** The lowest and highest wooden key. */
export const KEYS = { low: 3, high: 20 } as const;

/** How loud everything is, 0 to 1, and how the tune is played, at one height and time of day. */
export interface Mood {
  wind: number;
  leaves: number;
  birds: number;
  cicadas: number;
  drips: number;
  /** Small frogs by day, close to the ground. */
  frogs: number;
  crickets: number;
  treeFrogs: number;
  /** One bird that sings at night. */
  potoo: number;
  tune: number;
  low: number;
  pad: number;
  flute: number;
  /** A thin octave above each wooden note. */
  shine: number;
  /** Hertz. Everything above this is taken off the instruments. */
  bright: number;
  /** The same for everything that isn't an instrument. */
  clear: number;
  /** How much comes back from between the trees. */
  room: number;
  /** The step the tune wanders around. */
  centre: number;
  /** Seconds to a beat. */
  beat: number;
  /** Seconds of silence after a figure. */
  rest: number;
}

/** Height in metres, night from 0 to 1. Everything here changes smoothly with both. */
export function moodAt(height: number, night: number): Mood {
  const dark = clamp(night);
  const day = 1 - dark;
  const up = smooth(0, 50, height);
  const open = smooth(20, 50, height);
  const ground = 1 - smooth(1.5, 14, height);
  const middle = smooth(1, 9, height) * (1 - smooth(24, 46, height));
  return {
    wind: mix(0.16, 1, open) * mix(1, 0.7, dark),
    leaves: mix(0.05, 1, open) * mix(1, 0.45, dark),
    birds: day * smooth(5, 46, height),
    cicadas: day * middle,
    drips: (1 - smooth(18, 36, height)) * mix(1, 0.5, dark),
    frogs: day * ground,
    crickets: dark * mix(0.6, 1, smooth(0, 20, height)),
    treeFrogs: dark * mix(1, 0.6, open),
    potoo: dark * mix(0.3, 1, open),
    tune: mix(0.62, 0.95, up) * mix(1, 0.85, dark),
    low: mix(1, 0.6, open),
    pad: mix(1, 0.7, open),
    flute: mix(0.5, 1, up),
    shine: 0.5 * open * mix(1, 0.5, dark),
    bright: 900 * (7600 / 900) ** up * mix(1, 0.7, dark),
    clear: 1300 * (11000 / 1300) ** smooth(0, 34, height),
    room: mix(0.45, 1, smooth(0, 26, height)),
    centre: mix(7.5, 14, up) - dark,
    beat: mix(0.5, 0.38, up) * mix(1, 1.12, dark),
    rest: mix(6.5, 4, up) + dark,
  };
}

export interface Note {
  /** Seconds from the start of the phrase. */
  at: number;
  step: number;
  /** How hard, from 0 to 1. */
  force: number;
}

/** Short figures to swing along on, as [beat, steps up]. */
const FIGURES = [
  [[0, 0], [2, 2], [3, 1]],
  [[0, 2], [1, 1], [3, 3], [5, 0]],
  [[0, 0], [3, 3], [4, 1]],
  [[0, 1], [2, 0], [3, 2], [6, 4]],
  [[0, 3], [3, 1], [5, 2], [6, 0]],
] as const;
/** The low note each phrase stands on, and the one that answers it: G, C, G, D. */
const FLOORS = [[0, 3], [2, 5], [0, 5], [3, 7]] as const;

/** A figure stays for four phrases, so the ear gets to know it, and the fourth time only its first note is left. */
export function writePhrase(number: number, { centre, beat, rest }: Pick<Mood, 'centre' | 'beat' | 'rest'>, random: Random = Math.random) {
  const figure = FIGURES[(Math.floor(number / 4) * 2) % FIGURES.length];
  const turn = number % 4;
  const from = Math.round(centre - 1.5 + [0, 1, -1, 0][turn] + (random() - 0.5) * 2);
  const notes: Note[] = [];
  const say = (start: number, lift: number, soft: number, keep: number) => {
    for (const [i, [at, step]] of figure.entries()) {
      if (i && random() > keep) continue;
      notes.push({
        // A hand never lands exactly on the beat.
        at: (start + at) * beat + random() * 0.035,
        step: clamp(from + step + lift, KEYS.low, KEYS.high),
        force: clamp((at % 3 ? 0.5 : 0.72) * soft + random() * 0.22, 0.1, 1),
      });
    }
  };
  say(0, 0, 1, turn === 3 ? 0 : 0.9);
  // The answer comes from a little lower, and more softly.
  if (turn < 3 && random() < 0.6) say(9, random() < 0.5 ? -1 : -2, 0.72, 0.75);
  const [floor, answer] = FLOORS[turn];
  const low: Note[] = [
    { at: 0, step: floor, force: 0.7 + random() * 0.2 },
    { at: 6 * beat + random() * 0.04, step: answer, force: 0.45 + random() * 0.2 },
  ];
  const ends = Math.max(...notes.map((n) => n.at), ...low.map((n) => n.at));
  return { notes, low, lasts: ends + rest * (0.75 + random() * 0.6) };
}

export type Breath = Note & { lasts: number };

/** Two to four long notes in one breath, each a step or two from the last, and then a long wait. */
export function writeBreath({ centre }: Pick<Mood, 'centre'>, random: Random = Math.random) {
  const notes: Breath[] = [];
  let step = clamp(Math.round(centre + random() * 2), 8, 16);
  let at = 0;
  for (let left = 2 + Math.floor(random() * 3); left > 0; left--) {
    const lasts = left === 1 ? 2.4 + random() * 1.2 : 0.8 + random() * 1.1;
    notes.push({ at, step, force: 0.6 + random() * 0.35, lasts });
    at += lasts;
    step = clamp(step + (random() < 0.62 ? -1 : 1) * (random() < 0.7 ? 1 : 2), 7, 17);
  }
  return { notes, lasts: at + 17 + random() * 18 };
}

/** One whistle of a bird: hertz it starts and ends on. */
export interface Whistle {
  at: number;
  lasts: number;
  from: number;
  to: number;
  force: number;
}

export type Call = 'slow' | 'falling' | 'double' | 'bubbling' | 'potoo';

/** Made up in the manner of birds from the Amazon, apart from the potoo's, which really is this sad. */
export function writeCall(call: Call, random: Random = Math.random): Whistle[] {
  const whistles: Whistle[] = [];
  const add = (at: number, lasts: number, from: number, to: number, force: number) => whistles.push({ at, lasts, from, to, force });
  const own = 0.9 + random() * 0.22;
  if (call === 'slow') {
    const count = 2 + Math.floor(random() * 2);
    for (let i = 0; i < count; i++) add(i * 0.62, 0.42, own * (2050 - i * 190), own * (2150 - i * 260), 0.9 - i * 0.15);
  } else if (call === 'falling') {
    const count = 7 + Math.floor(random() * 5);
    for (let i = 0; i < count; i++) add(i * (0.1 + i * 0.006), 0.07, own * (3300 - i * 95), own * (2900 - i * 95), Math.sin(((i + 1) / (count + 1)) * Math.PI));
  } else if (call === 'double') {
    const count = 2 + Math.floor(random() * 3);
    for (let i = 0; i < count; i++) {
      add(i * 0.55, 0.09, own * 2500, own * 2750, 0.6);
      add(i * 0.55 + 0.13, 0.16, own * 3300, own * 2950, 0.85);
    }
  } else if (call === 'bubbling') {
    for (let i = 0; i < 6; i++) add(i * 0.085, 0.07, own * (640 + i * 130), own * (980 + i * 190), 0.45 + i * 0.07);
    add(0.56, 0.34, own * 2100, own * 1150, 0.9);
  } else {
    for (let i = 0; i < 5; i++) add(i * 0.82, 0.58 - i * 0.05, own * 960 * 0.855 ** i, own * 880 * 0.855 ** i, 1 - i * 0.13);
  }
  return whistles;
}

// ---- What it's played on ---------------------------------------------------------------------------------------------------

const TURN = 2 * Math.PI;

/** Adds tones that ring out, as [hertz, how loud, seconds until it's 60 dB quieter]. */
function ring(data: Float32Array, rate: number, rise: number, tones: readonly (readonly [number, number, number])[]) {
  for (const [hertz, loud, lasts] of tones) {
    // Each sample of a fading sine follows from the two before it.
    const fade = 10 ** (-3 / (lasts * rate));
    const a = 2 * fade * Math.cos((TURN * hertz) / rate);
    const b = -fade * fade;
    let one = 0;
    let two = -Math.sin((TURN * hertz) / rate) / fade;
    for (let i = 0; i < data.length; i++) {
      const now = a * one + b * two;
      two = one;
      one = now;
      data[i] += now * loud * Math.min(1, i / (rise * rate));
    }
  }
  // It has to end on nothing at all.
  const tail = Math.round(rate * 0.08);
  for (let i = 0; i < tail; i++) data[data.length - 1 - i] *= i / tail;
}

/** A thumb or a mallet on wood, before the note itself. */
function knock(data: Float32Array, rate: number, random: Random, loud: number, lasts: number, soft: number) {
  let level = 0;
  for (let i = 0; i < lasts * rate * 6; i++) {
    level += ((random() * 2 - 1) * Math.exp(-i / (lasts * rate)) * Math.min(1, i / (0.0015 * rate)) - level) * soft;
    data[i] += level * loud;
  }
}

/** Noise that joins up with its own beginning. */
function endless(data: Float32Array, blend: number, next: (i: number) => number) {
  for (let i = 0; i < data.length; i++) data[i] = next(i);
  for (let i = 0; i < blend; i++) {
    const k = (i / blend) * (Math.PI / 2);
    data[i] = data[i] * Math.sin(k) + next(data.length + i) * Math.cos(k);
  }
}

/** Insects and wind don't need more, and it halves the work. */
const COARSE = 22050;
/** Gentle: something to walk to, not to listen to. */
const VOLUME = 1;
const TINE = pitchOf(10);
const BAR = pitchOf(5);

interface Recipe {
  seconds: number;
  /** Samples a second. As many as the sound card takes, unless it says otherwise. */
  rate?: number;
  stereo?: boolean;
  fill(random: Random, rate: number, left: Float32Array, right: Float32Array): void;
}

/**
 * What everything is made of. Each is worked out once, in a few milliseconds, and afterwards it can be played at any pitch for
 * next to nothing.
 */
const RECIPES = {
  /** A metal tongue on a wooden box, played with the thumb. */
  tine: {
    seconds: 2.9,
    fill(random, rate, data) {
      ring(data, rate, 0.003, [[TINE, 0.62, 2.9], [TINE * 1.0022, 0.3, 2.2], [TINE * 2, 0.1, 1.2], [TINE * 5.41, 0.07, 0.36], [TINE * 8.9, 0.02, 0.12], [172, 0.12, 0.16]]);
      knock(data, rate, random, 0.5, 0.004, 0.25);
    },
  },
  /** A wide bar of rosewood under a soft mallet. */
  bar: {
    seconds: 2.2,
    fill(random, rate, data) {
      ring(data, rate, 0.006, [[BAR, 0.8, 1.9], [BAR * 3.98, 0.13, 0.42], [BAR * 9.6, 0.03, 0.09]]);
      knock(data, rate, random, 1.1, 0.007, 0.06);
    },
  },
  drop: {
    seconds: 0.3,
    fill(_, rate, data) {
      let phase = 0;
      for (let i = 0; i < data.length; i++) {
        const t = i / rate;
        // The bubble under a drop closes as it rings, so its note rises.
        phase += (TURN * (820 + 900 * (1 - Math.exp(-t * 16)))) / rate;
        data[i] = Math.sin(phase) * Math.min(1, t / 0.004) * Math.exp(-t * 24) * (1 - t / 0.3);
      }
    },
  },
  /** A very small frog. */
  peep: {
    seconds: 0.13,
    fill(_, rate, data) {
      let phase = 0;
      for (let i = 0; i < data.length; i++) {
        const k = i / data.length;
        phase += (TURN * (1480 + 420 * k)) / rate;
        data[i] = Math.sin(phase) * Math.sin(Math.PI * k) ** 1.5;
      }
    },
  },
  /** A tree frog: a few hollow knocks in a row. */
  tok: {
    seconds: 0.34,
    fill(_, rate, data) {
      for (let n = 0; n < 5; n++) {
        const from = Math.round(n * 0.052 * rate);
        for (let i = 0; i < 0.1 * rate && from + i < data.length; i++) {
          const t = i / rate;
          const hollow = Math.sin(TURN * 610 * t) + 0.5 * Math.sin(TURN * 1190 * t);
          data[from + i] += hollow * Math.min(1, t / 0.003) * Math.exp(-t * 62) * (0.28 + n * 0.055);
        }
      }
    },
  },
  /** Wings as fast as a low hum, coming close and leaving again. */
  wings: {
    seconds: 0.62,
    rate: COARSE,
    fill(random, rate, data) {
      let phase = 0;
      let air = 0;
      for (let i = 0; i < data.length; i++) {
        const k = i / data.length;
        phase += (TURN * (74 - 20 * smooth(0.3, 0.75, k))) / rate;
        air += (random() * 2 - 1 - air) * 0.35;
        const beat = 0.5 + 0.5 * Math.sin(phase);
        data[i] = (0.55 * Math.sin(phase * 2) + 0.3 * Math.sin(phase * 3) + air * 0.9) * beat * beat * Math.sin(Math.PI * k ** 0.7) ** 2;
      }
    },
  },
  /** Moving air. */
  hiss: {
    seconds: 7.3,
    rate: COARSE,
    fill(random, rate, data) {
      let slow = 0;
      let mid = 0;
      endless(data, rate / 2, () => {
        const white = random() * 2 - 1;
        slow += (white - slow) * 0.02;
        mid += (white - mid) * 0.25;
        return slow * 2.6 + mid * 0.5 + white * 0.14;
      });
    },
  },
  /** Leaves against leaves: a hiss that flickers. */
  leaves: {
    seconds: 9.1,
    rate: COARSE,
    fill(random, rate, data) {
      let flicker = 0;
      let aim = 0;
      let before = 0;
      endless(data, rate / 2, (i) => {
        if (i % 1400 === 0) aim = random() ** 3;
        flicker += (aim - flicker) * 0.0016;
        const white = random() * 2 - 1;
        const bright = white - before * 0.6;
        before = white;
        return bright * (0.2 + flicker);
      });
    },
  },
  /** Cicadas a long way off on all sides: a buzz on a few high notes that swells and sinks. */
  cicadas: {
    seconds: 12.7,
    rate: COARSE,
    stereo: true,
    fill(random, rate, left, right) {
      for (const [hertz, buzz, swells, late, pan] of [[3150, 118, 2, 0, 0.25], [3620, 131, 3, 2.1, 0.8], [4240, 104, 1, 4, 0.5]]) {
        const a = 2 * 0.995 * Math.cos((TURN * hertz) / rate);
        // Whole numbers of buzzes and swells in one loop, so that it joins up with its beginning.
        const buzzes = Math.round(buzz * 12.7) / left.length;
        let one = 0;
        let two = 0;
        let swell = 0;
        for (let i = -3000; i < left.length; i++) {
          const now = a * one - 0.995 ** 2 * two + (random() - 0.5) * 0.04;
          two = one;
          one = now;
          if (i < 0) continue;
          if (i % 64 === 0) swell = (0.5 - 0.5 * Math.cos((TURN * swells * i) / left.length + late)) ** 2;
          const wing = Math.abs(((buzzes * i) % 1) * 2 - 1);
          const v = now * (0.1 + 0.9 * wing) * swell;
          left[i] += v * (1 - pan);
          right[i] += v * pan;
        }
      }
    },
  },
  /** Crickets: each has its own note, its own pace and its own place. */
  crickets: {
    seconds: 11.3,
    rate: COARSE,
    stereo: true,
    fill(random, rate, left, right) {
      for (let who = 0; who < 7; who++) {
        const hertz = 3500 + who * 210 + random() * 120;
        const pan = ((who * 3) % 7) / 6;
        const loud = 0.25 + 0.75 * random() ** 1.5;
        const chirps = Math.round(11.3 / mix(0.5, 1.05, random()));
        const pulses = 2 + (who % 3);
        for (let n = 0; n < chirps; n++) {
          const from = ((n + random() * 0.1) / chirps) * left.length + who * 999;
          for (let pulse = 0; pulse < pulses; pulse++) {
            const long = Math.round(0.024 * rate);
            for (let i = 0; i < long; i++) {
              const v = Math.sin((TURN * hertz * i) / rate) * Math.sin((Math.PI * i) / long) ** 2 * loud * (0.6 + 0.2 * pulse);
              const at = (Math.round(from + pulse * 0.037 * rate) + i) % left.length;
              left[at] += v * (1 - pan);
              right[at] += v * pan;
            }
          }
        }
      }
    },
  },
  /** What comes straight back off the trunks around: a short blur with a few harder knocks in it. */
  trunks: {
    seconds: 0.16,
    stereo: true,
    fill(random, rate, left, right) {
      for (const data of [left, right]) {
        for (let i = 0; i < data.length; i++) data[i] = (random() * 2 - 1) * (1 - i / data.length) ** 2 * Math.min(1, i / (0.01 * rate));
        for (let n = 0; n < 6; n++) data[Math.round((0.012 + 0.12 * random()) * rate)] += random() < 0.5 ? -2.5 : 2.5;
      }
    },
  },
} satisfies Record<string, Recipe>;

export type Sounds = Record<keyof typeof RECIPES, AudioBuffer>;
const NAMES = Object.keys(RECIPES) as (keyof Sounds)[];

function bake(ctx: Pick<BaseAudioContext, 'sampleRate'>, name: keyof Sounds, random: Random) {
  const { seconds, rate = ctx.sampleRate, stereo, fill }: Recipe = RECIPES[name];
  const buffer = new AudioBuffer({ numberOfChannels: stereo ? 2 : 1, length: Math.round(seconds * rate), sampleRate: rate });
  fill(random, rate, buffer.getChannelData(0), buffer.getChannelData(stereo ? 1 : 0));
  return buffer;
}

/** All of it at once. A live page makes them one at a time instead, so that no frame has to wait. */
export const bakeAll = (ctx: BaseAudioContext, random: Random = Math.random) => Object.fromEntries(NAMES.map((name) => [name, bake(ctx, name, random)])) as Sounds;

/** Everything that can sound, connected and ready. It works on a live page and in a test that only does the sums. */
export function createChorus(ctx: BaseAudioContext, out: AudioNode, sounds: Sounds, random: Random = Math.random) {
  const some = (from: number, to: number) => from + random() * (to - from);

  // Everything ends up here. The limiter is only for the moments when a lot happens at once.
  const limiter = new DynamicsCompressorNode(ctx, { threshold: -14, knee: 10, ratio: 10, attack: 0.004, release: 0.25 });
  limiter.connect(new GainNode(ctx, { gain: VOLUME })).connect(out);
  const gain = (value: number, to: AudioNode) => {
    const node = new GainNode(ctx, { gain: value });
    node.connect(to);
    return node;
  };
  const filter = (type: BiquadFilterType, frequency: number, Q: number, to: AudioNode) => {
    const node = new BiquadFilterNode(ctx, { type, frequency, Q });
    // These only move slowly, so they needn't be worked out for every single sample.
    node.frequency.automationRate = 'k-rate';
    node.connect(to);
    return node;
  };

  // Between the trees: a few early knocks off the trunks, and then the sound goes round a ring of four long gaps, a little
  // softer and duller each time. One long recorded echo would do the same for ten times the work.
  const back = gain(1, limiter);
  const room = new ConvolverNode(ctx, { buffer: sounds.trunks });
  const gaps = [0.1013, 0.1427, 0.1239, 0.1601].map((delayTime, i) => {
    const gap = new DelayNode(ctx, { delayTime, maxDelayTime: 0.2 });
    const side = new StereoPannerNode(ctx, { pan: [-0.8, 0.5, 0.8, -0.5][i] });
    side.connect(back);
    gap.connect(side);
    room.connect(gap);
    return gap;
  });
  gaps.forEach((gap, i) => gap.connect(filter('lowpass', 2600, -5, gain(0.74, gaps[(i + 1) % 4]))));

  const tone = filter('lowpass', 4000, 0.2, limiter);
  tone.connect(room);
  const near = filter('lowpass', 4000, 0.2, limiter);
  const far = filter('lowpass', 4000, 0.2, room);

  const bus = {
    tune: gain(0, tone),
    shine: gain(0, tone),
    low: gain(0, tone),
    pad: gain(0, tone),
    flute: gain(0, tone),
    birds: gain(0, far),
    potoo: gain(0, far),
    drips: gain(0, near),
    frogs: gain(0, near),
    treeFrogs: gain(0, near),
    wind: gain(0, near),
    leaves: gain(0, near),
    cicadas: gain(0, near),
    crickets: gain(0, near),
  };
  bus.birds.connect(gain(0.25, near));
  bus.potoo.connect(gain(0.2, near));
  bus.drips.connect(gain(0.8, far));
  bus.frogs.connect(gain(0.4, far));
  bus.treeFrogs.connect(gain(0.7, far));

  /** How loud each one is at its loudest. */
  const LOUD: Record<keyof typeof bus, number> = { tune: 0.2, shine: 0.1, low: 0.22, pad: 0.027, flute: 0.055, birds: 0.13, potoo: 0.12, drips: 0.1, frogs: 0.048, treeFrogs: 0.19, wind: 0.16, leaves: 0.08, cicadas: 0.16, crickets: 0.055 };
  const followers: [AudioParam, (mood: Mood) => number][] = [
    ...(Object.keys(bus) as (keyof typeof bus)[]).map((name): [AudioParam, (mood: Mood) => number] => [bus[name].gain, (mood) => mood[name] * LOUD[name]]),
    [tone.frequency, (mood) => mood.bright],
    [near.frequency, (mood) => mood.clear],
    [far.frequency, (mood) => mood.clear * 0.8],
    [back.gain, (mood) => mood.room],
  ];

  // What never stops. It starts somewhere in the middle, so that no two visits begin the same.
  const beds: AudioBufferSourceNode[] = [];
  const bed = (buffer: AudioBuffer, to: AudioNode, playbackRate = 1) => {
    const source = new AudioBufferSourceNode(ctx, { buffer, loop: true, playbackRate });
    source.connect(to);
    source.start(0, random() * buffer.duration);
    beds.push(source);
  };
  const gust = gain(0.6, bus.wind);
  const rustle = gain(0.5, bus.leaves);
  const body = filter('bandpass', 380, 0.35, gust);
  bed(sounds.hiss, body);
  bed(sounds.leaves, filter('bandpass', 4300, 0.45, rustle));
  bed(sounds.cicadas, bus.cicadas);
  bed(sounds.crickets, bus.crickets);

  // ---- Playing one thing ----

  /** Starts a sound, and lets go of everything it used as soon as it's over. */
  function start(source: AudioScheduledSourceNode, at: number, until: number, used: AudioNode[]) {
    source.start(at);
    source.stop(until);
    source.onended = () => [source, ...used].forEach((node) => node.disconnect());
  }

  function strike(buffer: AudioBuffer, speed: number, at: number, force: number, pan: number, to: AudioNode) {
    const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate: speed });
    const loud = new GainNode(ctx, { gain: force });
    const side = new StereoPannerNode(ctx, { pan: clamp(pan, -1, 1) });
    source.connect(loud).connect(side).connect(to);
    start(source, at, at + buffer.duration / speed + 0.01, [loud, side]);
  }

  const WARM = ctx.createPeriodicWave([0, 0, 0, 0, 0, 0, 0], [0, 1, 0.42, 0.2, 0.12, 0.04, 0.03]);
  const REED = ctx.createPeriodicWave([0, 0, 0, 0], [0, 1, 0.16, 0.07]);

  /** Long notes that come up out of nothing and go back. */
  function hold(steps: readonly number[], at: number, lasts: number) {
    steps.forEach((step, i) => {
      const swell = new GainNode(ctx, { gain: 0 });
      const side = new StereoPannerNode(ctx, { pan: [0, -0.55, 0.55][i % 3] });
      const begin = at + i * 1.3;
      const loud = [1, 0.7, 0.5][i % 3];
      swell.gain.setValueAtTime(0, begin);
      swell.gain.linearRampToValueAtTime(loud, begin + 8);
      swell.gain.setValueAtTime(loud, at + lasts);
      swell.gain.linearRampToValueAtTime(0, at + lasts + 9);
      swell.connect(side).connect(bus.pad);
      for (const detune of [-1.6, 1.4]) {
        const voice = new OscillatorNode(ctx, { periodicWave: WARM, frequency: pitchOf(step), detune });
        voice.connect(swell);
        start(voice, begin, at + lasts + 9.1, detune > 0 ? [swell, side] : []);
      }
    });
  }

  /** One breath of flute: the notes slide into each other, and air is heard around them. */
  function blow(notes: readonly Breath[], at: number) {
    const last = notes[notes.length - 1];
    const ends = at + last.at + last.lasts;
    const loud = new GainNode(ctx, { gain: 0 });
    const side = new StereoPannerNode(ctx, { pan: some(-0.4, 0.4) });
    const voice = new OscillatorNode(ctx, { periodicWave: REED, frequency: pitchOf(notes[0].step) * 0.985 });
    const shake = new OscillatorNode(ctx, { frequency: 4.6 });
    const width = new GainNode(ctx, { gain: 0 });
    const air = new AudioBufferSourceNode(ctx, { buffer: sounds.hiss, loop: true });
    const throat = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: pitchOf(notes[0].step) * 2, Q: 2.5 });
    const puff = new GainNode(ctx, { gain: 0.5 });
    loud.gain.setValueAtTime(0, at);
    width.gain.setValueAtTime(0, at);
    for (const note of notes) {
      const from = at + note.at;
      voice.frequency.setTargetAtTime(pitchOf(note.step), from, 0.045);
      throat.frequency.setTargetAtTime(pitchOf(note.step) * 2, from, 0.06);
      // Each note leans in, then eases off. Only a long one starts to tremble.
      loud.gain.setTargetAtTime(note.force, from, 0.16);
      loud.gain.setTargetAtTime(note.force * 0.55, from + note.lasts * 0.55, note.lasts * 0.3);
      width.gain.setTargetAtTime(0, from, 0.1);
      if (note.lasts > 1.2) width.gain.setTargetAtTime(11, from + 0.7, 0.5);
    }
    loud.gain.setTargetAtTime(0, ends - 0.5, 0.22);
    shake.connect(width).connect(voice.detune);
    voice.connect(loud);
    air.connect(throat).connect(puff).connect(loud);
    loud.connect(side).connect(bus.flute);
    start(voice, at, ends + 1.4, [loud, side]);
    start(shake, at, ends + 1.4, [width]);
    start(air, at, ends + 1.4, [throat, puff]);
  }

  function sing(whistles: readonly Whistle[], at: number, to: AudioNode) {
    const voice = new OscillatorNode(ctx, { frequency: whistles[0].from });
    const loud = new GainNode(ctx, { gain: 0 });
    const side = new StereoPannerNode(ctx, { pan: some(-0.9, 0.9) });
    let ends = at;
    for (const w of whistles) {
      const from = at + w.at;
      ends = from + w.lasts;
      voice.frequency.setValueAtTime(w.from, from);
      voice.frequency.exponentialRampToValueAtTime(w.to, ends);
      loud.gain.setValueAtTime(0, from);
      loud.gain.linearRampToValueAtTime(w.force, from + w.lasts * 0.35);
      loud.gain.linearRampToValueAtTime(0, ends - 0.002);
    }
    voice.connect(loud).connect(side).connect(to);
    start(voice, at, ends + 0.05, [loud, side]);
  }

  // ---- Who plays when ----

  let mood = moodAt(52, 0);
  let phrase = Math.floor(random() * 20);
  let ground = Math.floor(random() * 3);
  let waiting: { at: number; go(at: number): void }[] = [];
  const later = (at: number, go: (at: number) => void) => void waiting.push({ at, go });
  /** Somebody who isn't heard here keeps still, and looks again a little later. */
  const shy = (loud: number, play: () => number) => (loud < 0.04 ? 2 : play() / mix(0.5, 1, loud));

  /** Each takes its turn at a time, and answers how many seconds until the next one. */
  const players: { next: number; turn(at: number): number }[] = [
    {
      next: 1.2,
      turn(at) {
        const { notes, low, lasts } = writePhrase(phrase++, mood, random);
        for (const { at: wait, step, force } of notes) {
          later(at + wait, (now) => {
            const pan = (step - 11) / 12;
            strike(sounds.tine, pitchOf(step) / TINE, now, force, pan, bus.tune);
            if (mood.shine > 0.02 && step < 16) strike(sounds.tine, (pitchOf(step) * 2) / TINE, now + 0.012, force * 0.7, -pan, bus.shine);
          });
        }
        for (const { at: wait, step, force } of low) later(at + wait, (now) => strike(sounds.bar, pitchOf(step) / BAR, now, force, -0.2, bus.low));
        return lasts;
      },
    },
    {
      next: 0,
      turn(at) {
        // G with D and B flat, C with G and E, G with D and C.
        hold([[5, 8, 11], [2, 5, 9], [3, 5, 12]][ground++ % 3], at, 21);
        return 24;
      },
    },
    {
      next: some(9, 16),
      turn(at) {
        const { notes, lasts } = writeBreath(mood, random);
        blow(notes, at);
        return lasts;
      },
    },
    {
      next: 0.5,
      turn(at) {
        // The wind gets up and drops again, never in time with anything.
        const strong = random();
        const slow = some(0.9, 2.2);
        gust.gain.setTargetAtTime(mix(0.35, 1, strong), at, slow);
        rustle.gain.setTargetAtTime(mix(0.15, 1, strong ** 1.6), at + 0.3, slow);
        body.frequency.setTargetAtTime(mix(260, 620, strong), at, slow);
        return some(2.5, 6);
      },
    },
    {
      next: some(1, 4),
      turn: (at) =>
        shy(mood.birds, () => {
          sing(writeCall((['slow', 'falling', 'double', 'bubbling'] as const)[Math.floor(random() * 4)], random), at, bus.birds);
          return some(3, 9);
        }),
    },
    {
      next: some(4, 9),
      turn: (at) =>
        shy(mood.potoo, () => {
          sing(writeCall('potoo', random), at, bus.potoo);
          return some(16, 30);
        }),
    },
    {
      next: some(0, 2),
      turn: (at) =>
        shy(mood.drips, () => {
          const speed = some(0.65, 1.5);
          const pan = some(-0.8, 0.8);
          strike(sounds.drop, speed, at, some(0.3, 1), pan, bus.drips);
          // Some fall on to the next leaf and sound again.
          if (random() < 0.3) strike(sounds.drop, speed * 1.22, at + some(0.11, 0.2), 0.3, pan, bus.drips);
          return some(0.5, 3.4);
        }),
    },
    {
      next: some(0, 3),
      turn: (at) =>
        shy(mood.frogs, () => {
          const speed = some(0.8, 1.15);
          const pan = some(-0.8, 0.8);
          const count = 2 + Math.floor(random() * 4);
          for (let i = 0; i < count; i++) strike(sounds.peep, speed, at + i * 0.31, some(0.5, 0.9), pan, bus.frogs);
          return count * 0.31 + some(1.5, 5);
        }),
    },
    {
      next: some(0, 2),
      turn: (at) =>
        shy(mood.treeFrogs, () => {
          const speed = some(0.75, 1.3);
          const pan = some(-0.9, 0.9);
          strike(sounds.tok, speed, at, some(0.4, 1), pan, bus.treeFrogs);
          // Another one answers from the other side.
          if (random() < 0.5) strike(sounds.tok, speed * 1.18, at + some(0.5, 0.8), some(0.25, 0.6), -pan, bus.treeFrogs);
          return some(1.2, 3.8);
        }),
    },
  ];
  const began = ctx.currentTime + 0.1;
  for (const player of players) player.next += began;

  return {
    /** Glides to another height or time of day, from wherever it is now. `slow` is about a third of how long that takes. */
    lean(to: Mood, slow = 1.5) {
      mood = to;
      for (const [param, level] of followers) {
        if (slow) param.setTargetAtTime(level(to), ctx.currentTime, slow);
        else param.value = level(to);
      }
    },
    /** Plans everything that starts before `until`, on the clock of the sound card, so a busy page can't make it late. */
    plan(until: number) {
      const now = ctx.currentTime;
      for (const player of players) {
        // After a long hiccup, go on from here instead of catching up.
        if (player.next < now) player.next = now + 0.05;
        while (player.next < until) player.next += Math.max(0.1, player.turn(player.next));
      }
      const due = waiting.filter((each) => each.at < until);
      waiting = waiting.filter((each) => each.at >= until);
      for (const { at, go } of due) if (at > now - 0.2) go(Math.max(at, now));
    },
    /** A small sound for something that just happened. */
    play(what: 'drop' | 'wings' | 'star') {
      const at = ctx.currentTime + 0.01;
      const own = gain(1, limiter);
      const echo = gain(0.5, room);
      own.connect(echo);
      if (what === 'drop') {
        strike(sounds.drop, 0.82, at, 0.16, 0, own);
        strike(sounds.drop, 1.16, at + 0.12, 0.07, 0.2, own);
      } else if (what === 'wings') strike(sounds.wings, some(0.94, 1.08), at, 0.14, some(-0.4, 0.4), own);
      else [10, 13, 15, 18, 20].forEach((step, i) => strike(sounds.tine, pitchOf(step) / TINE, at + i * 0.085, 0.1 + i * 0.012, (i - 2) * 0.2, own));
      // Long after the last of it has rung out.
      const end = new ConstantSourceNode(ctx, { offset: 0 });
      end.connect(own);
      start(end, at, at + 5, [own, echo]);
    },
    stop() {
      for (const source of beds) source.stop();
      waiting = [];
    },
  };
}

// ---- The switch ------------------------------------------------------------------------------------------------------------

/** How far ahead things are planned, and how often, in seconds. The page may be busy for that long without a gap. */
const AHEAD = 3;
const EVERY = 0.5;

/**
 * The player behind the Sound switch. Browsers keep it silent until the visitor's first click, tap or key, so `onChange` says
 * when it can really be heard, and when it no longer can. Until it's called for the first time, it can't be.
 */
export function createMusic(onChange: (on: boolean) => void) {
  let ctx: AudioContext | null = null;
  let volume: GainNode | null = null;
  let chorus: ReturnType<typeof createChorus> | null = null;
  let on = false;
  let heard = false;
  let over = false;
  let baking = false;
  let wanted = { height: 52, night: 0 };
  let leant = wanted;
  let timer: ReturnType<typeof setInterval> | undefined;
  let quiet: ReturnType<typeof setTimeout> | undefined;
  const last = { drop: -1, wings: -1, star: -1 };
  /** Sounds made ahead of time, because the first click that allows them is often the one that starts a flight. */
  const early: Partial<Sounds> = {};

  const tell = (now: boolean) => {
    if (now === heard) return;
    heard = now;
    onChange(now);
  };

  const tick = () => {
    if (!ctx || !chorus || ctx.state !== 'running') return;
    if (leant !== wanted) chorus.lean(moodAt(wanted.height, wanted.night));
    leant = wanted;
    chorus.plan(ctx.currentTime + AHEAD);
  };

  async function prepare(to: AudioContext, out: AudioNode) {
    if (baking) return;
    baking = true;
    const sounds = {} as Sounds;
    for (const name of NAMES) {
      if (!early[name]) await new Promise((done) => setTimeout(done));
      sounds[name] = early[name] ?? bake(to, name, Math.random);
      if (over) return;
    }
    chorus = createChorus(to, out, sounds);
    chorus.lean(moodAt(wanted.height, wanted.night), 0);
    leant = wanted;
    tick();
  }

  /** Called whenever anything changes: the switch, the tab, or what the browser allows. */
  function follow() {
    if (!ctx || !volume || over) return;
    clearTimeout(quiet);
    const playing = on && !document.hidden;
    if (playing && ctx.state === 'running') {
      // Only worked out once it may be heard, so a page that stays silent never pays for it.
      if (!chorus) void prepare(ctx, volume);
      tick();
      clearInterval(timer);
      timer = setInterval(tick, EVERY * 1000);
      volume.gain.setTargetAtTime(1, ctx.currentTime, 0.9);
      tell(true);
      return;
    }
    // In a tab nobody looks at it's still switched on, so there's nothing to tell.
    if (!on || !document.hidden) tell(false);
    if (playing) return;
    volume.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
    // Faded out, it stops working altogether.
    quiet = setTimeout(() => {
      clearInterval(timer);
      if (ctx?.state === 'running') ctx.suspend().catch(() => {});
    }, 1800);
  }

  /** Asks the browser for sound. Without a gesture it may refuse, or not answer at all. */
  const wake = () => {
    if (on && !document.hidden && ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
    follow();
  };

  return {
    /** Makes the sounds while nobody is waiting for them, one at a time. */
    async rehearse() {
      for (const name of NAMES) {
        await new Promise((done) => ('requestIdleCallback' in window ? requestIdleCallback(done, { timeout: 900 }) : setTimeout(done, 300)));
        if (over || chorus) return;
        early[name] ??= bake({ sampleRate: 48000 }, name, Math.random);
      }
    },
    /** When this is refused, call it again from the visitor's first click, tap or key. */
    set(next: boolean) {
      if (over) return;
      on = next;
      if (on && !ctx) {
        try {
          ctx = new AudioContext();
        } catch {
          // No sound on this computer.
          return;
        }
        volume = new GainNode(ctx, { gain: 0 });
        volume.connect(ctx.destination);
        ctx.addEventListener('statechange', follow);
        document.addEventListener('visibilitychange', wake);
      }
      wake();
    },
    /** Where the visitor is now: metres up, and 0 to 1 for night. Costs nothing, so call it as often as you like. */
    mood({ height, night }: { height: number; night: number }) {
      if (Math.abs(height - wanted.height) + Math.abs(night - wanted.night) * 20 > 0.05) wanted = { height, night };
    },
    play(what: 'drop' | 'wings' | 'star') {
      // Ten at once are no nicer than one.
      if (!heard || !chorus || !ctx || ctx.state !== 'running' || ctx.currentTime - last[what] < 0.12) return;
      last[what] = ctx.currentTime;
      chorus.play(what);
    },
    dispose() {
      over = true;
      clearInterval(timer);
      clearTimeout(quiet);
      document.removeEventListener('visibilitychange', wake);
      ctx?.removeEventListener('statechange', follow);
      if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {});
      ctx = null;
      chorus = null;
      volume = null;
    },
  };
}

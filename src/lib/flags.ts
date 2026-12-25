/**
 * International Code of Signals: letter flags.
 * Artwork is drawn on a 60x60 field with the hoist (flagpole side) on the left.
 * Meanings are the standard single-flag meanings; R has none.
 */

export const FLAG_COLORS = {
  blue: "#1248A8",
  yellow: "#FFC91F",
  red: "#CF2233",
  white: "#FFFFFF",
  black: "#14171C",
} as const;

const { blue: B, yellow: Y, red: R, white: W, black: K } = FLAG_COLORS;

const rect = (x: number, y: number, w: number, h: number, fill: string) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
const poly = (points: string, fill: string) =>
  `<polygon points="${points}" fill="${fill}"/>`;
const field = (fill: string) => rect(0, 0, 60, 60, fill);
const quarters = (a: string, b: string) =>
  rect(0, 0, 30, 30, a) +
  rect(30, 0, 30, 30, b) +
  rect(0, 30, 30, 30, b) +
  rect(30, 30, 30, 30, a);
const saltire = (fill: string) =>
  poly("0,0 9,0 60,51 60,60 51,60 0,9", fill) +
  poly("60,0 60,9 9,60 0,60 0,51 51,0", fill);
const cross = (fill: string) =>
  rect(24, 0, 12, 60, fill) + rect(0, 24, 60, 12, fill);
const stripes = (fills: string[]) => {
  const h = 60 / fills.length;
  return fills.map((fill, i) => rect(0, i * h, 60, h, fill)).join("");
};
const bars = (fills: string[]) => {
  const w = 60 / fills.length;
  return fills.map((fill, i) => rect(i * w, 0, w, 60, fill)).join("");
};
const checks = Array.from({ length: 16 }, (_, i) => {
  const x = i % 4;
  const y = Math.floor(i / 4);
  return rect(x * 15, y * 15, 15, 15, (x + y) % 2 ? W : B);
}).join("");
// Ten diagonal bands, yellow at the upper hoist and red at the lower fly.
const diagonals = Array.from({ length: 10 }, (_, i) => {
  const a = i * 12;
  const b = a + 12;
  const edge = (d: number) =>
    d <= 60 ? [`${d},0`, `0,${d}`] : [`60,${d - 60}`, `${d - 60},60`];
  const [a1, a2] = edge(a);
  const [b1, b2] = edge(b);
  return poly(`${a1} ${b1} ${b2} ${a2}`, i % 2 ? R : Y);
}).join("");

export interface SignalFlag {
  name: string;
  meaning: string | null;
  art: string;
}

export const FLAGS: Record<string, SignalFlag> = {
  A: {
    name: "Alfa",
    meaning: "I have a diver down; keep well clear at slow speed.",
    art: rect(0, 0, 30, 60, W) + poly("30,0 60,0 45,30 60,60 30,60", B),
  },
  B: {
    name: "Bravo",
    meaning: "I am taking in, discharging or carrying dangerous goods.",
    art: poly("0,0 60,0 45,30 60,60 0,60", R),
  },
  C: { name: "Charlie", meaning: "Yes.", art: stripes([B, W, R, W, B]) },
  D: {
    name: "Delta",
    meaning: "Keep clear of me; I am manoeuvring with difficulty.",
    art: field(Y) + rect(0, 15, 60, 30, B),
  },
  E: {
    name: "Echo",
    meaning: "I am altering my course to starboard.",
    art: stripes([B, R]),
  },
  F: {
    name: "Foxtrot",
    meaning: "I am disabled; communicate with me.",
    art: field(W) + poly("30,0 60,30 30,60 0,30", R),
  },
  G: {
    name: "Golf",
    meaning: "I require a pilot.",
    art: bars([Y, B, Y, B, Y, B]),
  },
  H: {
    name: "Hotel",
    meaning: "I have a pilot on board.",
    art: bars([W, R]),
  },
  I: {
    name: "India",
    meaning: "I am altering my course to port.",
    art: field(Y) + `<circle cx="30" cy="30" r="14" fill="${K}"/>`,
  },
  J: {
    name: "Juliett",
    meaning: "I am on fire and have dangerous cargo on board.",
    art: stripes([B, W, B]),
  },
  K: {
    name: "Kilo",
    meaning: "I wish to communicate with you.",
    art: bars([Y, B]),
  },
  L: {
    name: "Lima",
    meaning: "You should stop your vessel instantly.",
    art: quarters(Y, K),
  },
  M: {
    name: "Mike",
    meaning: "My vessel is stopped and making no way through the water.",
    art: field(B) + saltire(W),
  },
  N: { name: "November", meaning: "No.", art: checks },
  O: {
    name: "Oscar",
    meaning: "Man overboard.",
    art: poly("0,0 60,0 60,60", R) + poly("0,0 60,60 0,60", Y),
  },
  P: {
    name: "Papa",
    meaning: "All aboard; the vessel is about to put to sea.",
    art: field(B) + rect(20, 20, 20, 20, W),
  },
  Q: {
    name: "Quebec",
    meaning: "My vessel is healthy and I request clearance into port.",
    art: field(Y),
  },
  R: { name: "Romeo", meaning: null, art: field(R) + cross(Y) },
  S: {
    name: "Sierra",
    meaning: "My engines are going astern.",
    art: field(W) + rect(18, 18, 24, 24, B),
  },
  T: {
    name: "Tango",
    meaning: "Keep clear of me; I am pair trawling.",
    art: bars([R, W, B]),
  },
  U: {
    name: "Uniform",
    meaning: "You are running into danger.",
    art: quarters(R, W),
  },
  V: {
    name: "Victor",
    meaning: "I require assistance.",
    art: field(W) + saltire(R),
  },
  W: {
    name: "Whiskey",
    meaning: "I require medical assistance.",
    art: field(B) + rect(12, 12, 36, 36, W) + rect(22, 22, 16, 16, R),
  },
  X: {
    name: "X-ray",
    meaning: "Stop what you are doing and watch for my signals.",
    art: field(W) + cross(B),
  },
  Y: { name: "Yankee", meaning: "I am dragging my anchor.", art: diagonals },
  Z: {
    name: "Zulu",
    meaning: "I require a tug.",
    art:
      poly("0,0 60,0 30,30", Y) +
      poly("60,0 60,60 30,30", B) +
      poly("0,60 60,60 30,30", R) +
      poly("0,0 0,60 30,30", K),
  },
};

export const isFlagLetter = (char: string): boolean => char in FLAGS;

/** The letter a title flies: its first A to Z character. */
export const flagFor = (text: string): string =>
  text.toUpperCase().match(/[A-Z]/)?.[0] ?? "Q";

export const flagSvg = (letter: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60" preserveAspectRatio="none" shape-rendering="geometricPrecision">${FLAGS[letter].art}</svg>`;

export const flagDataUri = (letter: string): string =>
  `url("data:image/svg+xml,${encodeURIComponent(flagSvg(letter))}")`;

import { Bone, BufferAttribute, BufferGeometry, Color, Data3DTexture, DataTexture, Euler, FloatType, Group, Matrix4, Mesh, Quaternion, RGBAFormat, RGBAIntegerFormat, Skeleton, SkinnedMesh, Sphere, Uint16BufferAttribute, UnsignedShortType, Vector3 } from 'three';
import { type Air, clamp, createMould, createPaint, createRandom, type Creature, type Frame, mix, type Random, smooth } from '../kit';
import type { Quality } from '../quality';
import { slim } from './slim';

type V3 = readonly [number, number, number];
const { PI, abs, cos, exp, hypot, max, min, sin, sqrt } = Math;
const RAD = PI / 180;

/** A place on the branch for leaves: where, and which way is out of the bark. */
export interface Twig {
  at: Vector3;
  out: Vector3;
}

// ---------------------------------------------------------------------------------------------------------------------
// The branch. It runs along x with its thin end at -x, and its top passes through the origin.
// ---------------------------------------------------------------------------------------------------------------------

const limbRadius = (x: number) => mix(0.2, 0.3, clamp((x + 3.5) / 7));
const limbMiddle = (x: number): V3 => [x, -limbRadius(0) - (limbRadius(x) - limbRadius(0)) * 0.4 + 0.075 * (cos(x * 0.8) - 1), 0.13 * (1 - cos(x * 0.6))];
/** Where the branch ends, inside the trunk it grows out of. */
const TREE = 4.35;
/** How far a point is outside the branch. */
const limbFar = (x: number, y: number, z: number) => {
  const m = limbMiddle(x);
  return hypot(y - m[1], z - m[2]) - limbRadius(x);
};

// ---------------------------------------------------------------------------------------------------------------------
// The body is made of soft lumps that melt into each other, and a skin is stretched over the whole.
// It's built with the head half raised, so that neither resting nor looking up bends the neck far.
// The cat faces -x. In the frames below x is forward, y is up and z is to the side.
// ---------------------------------------------------------------------------------------------------------------------

const BONES = ['root', 'chest', 'neck', 'nape', 'head', 'earR', 'earL', 'tongue', 'arm', 'shin', 'tail0', 'tail1', 'tail2', 'tail3', 'tail4', 'tail5'] as const;
type BoneName = (typeof BONES)[number];
type Zone = 'trunk' | 'shoulder' | 'arm' | 'thigh' | 'shin' | 'paw' | 'neck' | 'head';

interface Lump {
  far(x: number, y: number, z: number): number;
  /** How softly it melts into what's there already, in metres. Negative for a hollow. */
  melt: number;
  from: BoneName;
  /** The bone at its other end, if it bends. */
  to?: BoneName;
  share?(x: number, y: number, z: number): number;
  /** The way it points, for a limb. */
  way?: V3;
  zone: Zone;
}
/** Lumps that share a frame, and how far from its origin they reach. */
interface Clump {
  /** From metres in the group to metres in the frame. */
  into: Matrix4;
  out: Matrix4;
  reach: number;
  /** One metre of the frame, in metres of the group. */
  scale: number;
  lumps: Lump[];
}

/** A limb from a to b, thicker at one end than at the other. */
function cone(a: V3, b: V3, ra: number, rb: number, melt: number, zone: Zone, from: BoneName, to?: BoneName): Lump {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l2 = dx * dx + dy * dy + dz * dz;
  const share = (x: number, y: number, z: number) => clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / l2);
  return {
    far: (x, y, z) => {
      const t = share(x, y, z);
      return hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - ra - (rb - ra) * t;
    },
    melt, zone, from, to, share, way: [dx, dy, dz],
  };
}

/** A muscle: an egg with its own half sizes along, up and across, pointing along `along`. */
function egg(c: V3, r: V3, melt: number, zone: Zone, from: BoneName, along: V3 = [1, 0, 0], up: V3 = [0, 1, 0]): Lump {
  const u = new Vector3(...along).normalize();
  const w = new Vector3().crossVectors(u, new Vector3(...up)).normalize();
  const v = new Vector3().crossVectors(w, u);
  return {
    far: (x, y, z) => {
      const [dx, dy, dz] = [x - c[0], y - c[1], z - c[2]];
      const p = (dx * u.x + dy * u.y + dz * u.z) / r[0];
      const q = (dx * v.x + dy * v.y + dz * v.z) / r[1];
      const s = (dx * w.x + dy * w.y + dz * w.z) / r[2];
      const k = sqrt(p * p + q * q + s * s);
      const g = hypot(p / r[0], q / r[1], s / r[2]);
      return g < 1e-6 ? -min(...r) : (k * (k - 1)) / g;
    },
    melt, zone, from,
  };
}

const frameOf = (at: V3, forward: V3, up: V3, size = 1) => {
  const x = new Vector3(...forward).normalize();
  const z = new Vector3().crossVectors(x, new Vector3(...up)).normalize();
  return new Matrix4().makeBasis(x, new Vector3().crossVectors(z, x), z).scale(new Vector3(size, size, size)).setPosition(...at);
};
const clump = (out: Matrix4, reach: number, lumps: Lump[]): Clump => ({ out, into: out.clone().invert(), reach, scale: out.getMaxScaleOnAxis(), lumps });

/** Which way the head faces: yaw 0 is along the branch and grows towards +z, where the camera is. */
const facing = (yaw: number, pitch: number, into = new Vector3()) => into.set(-cos(yaw) * cos(pitch), sin(pitch), sin(yaw) * cos(pitch));

const BUILT_YAW = 30 * RAD;
/** A jaguar's head is large for its body, and so are its paws. */
const BIG = 1.17;
const BIG_PAW = 1.16;
const JOINTS: Record<BoneName, { at: V3; parent?: BoneName }> = (() => {
  const head: V3 = [-0.41, 0.285, 0.025];
  const f = facing(BUILT_YAW, 0);
  const side = new Vector3().crossVectors(f, new Vector3(0, 1, 0));
  const onHead = (x: number, y: number, z: number): V3 => [head[0] + (f.x * (x + 0.06) + side.x * z) * BIG, head[1] + y * BIG, head[2] + (f.z * (x + 0.06) + side.z * z) * BIG];
  return {
    root: { at: [0, 0, 0] },
    chest: { at: [0.25, 0.1, 0], parent: 'root' },
    neck: { at: [-0.2, 0.2, 0], parent: 'chest' },
    nape: { at: [-0.31, 0.25, 0.008], parent: 'neck' },
    head: { at: head, parent: 'nape' },
    earR: { at: onHead(-0.03, 0.078, 0.066), parent: 'head' },
    earL: { at: onHead(-0.03, 0.078, -0.066), parent: 'head' },
    tongue: { at: onHead(0.11, -0.036, 0), parent: 'head' },
    arm: { at: [-0.05, 0.005, 0.235], parent: 'root' },
    shin: { at: [0.35, 0.04, 0.245], parent: 'root' },
    tail0: { at: [0.72, 0.19, 0.01], parent: 'root' },
    tail1: { at: [0.84, 0.03, 0.17], parent: 'tail0' },
    tail2: { at: [0.862, -0.12, 0.262], parent: 'tail1' },
    tail3: { at: [0.865, -0.24, 0.298], parent: 'tail2' },
    tail4: { at: [0.855, -0.35, 0.312], parent: 'tail3' },
    tail5: { at: [0.828, -0.45, 0.32], parent: 'tail4' },
  };
})();
const HEAD = (() => {
  const f = facing(BUILT_YAW, 0);
  const at = JOINTS.head.at;
  return frameOf([at[0] + f.x * 0.06 * BIG, at[1], at[2] + f.z * 0.06 * BIG], [f.x, f.y, f.z], [0, 1, 0], BIG);
})();

const EYE = { at: [0.0615, 0.0345, 0.0455] as V3, r: 0.0172 };
const both = (make: (side: 1 | -1) => Lump) => [make(1), make(-1)];

const skull: Lump[] = [
  egg([-0.015, 0.028, 0], [0.1, 0.068, 0.08], 0.05, 'head', 'head'),
  // The jaw muscles make the face broad.
  ...both((s) => egg([0.008, -0.018, s * 0.06], [0.074, 0.06, 0.044], 0.03, 'head', 'head')),
  egg([0.06, -0.056, 0], [0.072, 0.03, 0.042], 0.03, 'head', 'head'),
  egg([0.1, -0.008, 0], [0.05, 0.042, 0.043], 0.03, 'head', 'head'),
  cone([0.035, 0.052, 0], [0.132, 0.017, 0], 0.034, 0.0215, 0.025, 'head', 'head'),
  ...both((s) => egg([0.05, 0.058, s * 0.039], [0.034, 0.014, 0.024], 0.02, 'head', 'head')),
  ...both((s) => egg([0.084, 0.033, s * 0.052], [0.021, 0.014, 0.02], -0.016, 'head', 'head')),
  // The cheekbone under the eye, the pads the whiskers grow from, the chin and the nose.
  ...both((s) => egg([0.056, 0.01, s * 0.056], [0.032, 0.014, 0.018], 0.02, 'head', 'head')),
  ...both((s) => egg([0.12, -0.0185, s * 0.024], [0.035, 0.0265, 0.027], 0.01, 'head', 'head')),
  egg([0.12, -0.054, 0], [0.027, 0.018, 0.023], 0.01, 'head', 'head'),
  egg([0.149, 0.0115, 0], [0.012, 0.0125, 0.0195], 0.008, 'head', 'head'),
];

/** A broad paw: palm, four toes. x runs towards the toes and y is the back of the paw. */
const paw = (bone: BoneName): Lump[] => [
  egg([0.042, 0, 0], [0.06, 0.032, 0.046], 0.035, 'paw', bone),
  ...[-1, 1].flatMap((s) => [
    egg([0.084, 0, s * 0.0405], [0.031, 0.0245, 0.0165], 0.008, 'paw', bone),
    egg([0.101, 0.003, s * 0.0138], [0.032, 0.0255, 0.0168], 0.008, 'paw', bone),
  ]),
];
/** Wrist, which way the toes point, and which way the back of the paw faces. */
const PAWS = [
  { frame: frameOf([-0.098, -0.2, 0.312], [-0.32, -1, 0.1], [-0.55, 0.3, 0.8], BIG_PAW), bone: 'arm' as const },
  { frame: frameOf([-0.41, 0.029, -0.01], [-0.93, -0.13, 0.4], [0, 1, 0], BIG_PAW), bone: 'root' as const },
  { frame: frameOf([0.458, -0.27, 0.32], [-0.45, -1, 0.08], [-0.6, 0.3, 0.75], BIG_PAW), bone: 'shin' as const },
];

const CLUMPS: Clump[] = [
  clump(new Matrix4(), 9, [
    // Chest, belly and hips. The belly spreads where it lies.
    egg([-0.03, 0.165, 0], [0.26, 0.19, 0.175], 0.08, 'trunk', 'chest'),
    egg([0.27, 0.14, 0.005], [0.29, 0.172, 0.178], 0.09, 'trunk', 'root'),
    egg([0.3, 0.05, 0.005], [0.27, 0.09, 0.185], 0.07, 'trunk', 'root'),
    egg([0.56, 0.17, 0], [0.185, 0.17, 0.145], 0.08, 'trunk', 'root'),
    // Shoulder blades stand up when a cat lies down.
    egg([-0.075, 0.255, 0.105], [0.135, 0.085, 0.05], 0.06, 'shoulder', 'chest', [0.22, 1, -0.24], [-1, 0, 0]),
    egg([-0.075, 0.255, -0.105], [0.135, 0.085, 0.05], 0.06, 'shoulder', 'chest', [0.22, 1, 0.24], [-1, 0, 0]),
    // The near foreleg hangs down.
    cone([-0.16, 0.15, 0.14], [-0.05, 0.005, 0.235], 0.098, 0.074, 0.06, 'shoulder', 'chest', 'root'),
    cone([-0.05, 0.005, 0.235], [-0.098, -0.2, 0.312], 0.07, 0.047, 0.03, 'arm', 'arm'),
    egg([-0.07, -0.05, 0.262], [0.09, 0.062, 0.058], 0.03, 'arm', 'arm', [-0.2, -1, 0.35], [-1, 0.2, 0]),
    // The far one lies along the branch under the chin.
    cone([-0.16, 0.15, -0.13], [-0.19, 0.055, -0.15], 0.098, 0.074, 0.06, 'shoulder', 'chest', 'root'),
    cone([-0.19, 0.05, -0.15], [-0.41, 0.032, -0.01], 0.07, 0.047, 0.03, 'arm', 'root'),
    // Haunches, and hind legs that hang down either side.
    egg([0.48, 0.13, 0.155], [0.185, 0.14, 0.084], 0.05, 'thigh', 'root', [-1, -0.55, 0.5], [0, 1, 0.3]),
    cone([0.4, 0.07, 0.21], [0.35, 0.035, 0.248], 0.092, 0.073, 0.04, 'thigh', 'root'),
    cone([0.35, 0.035, 0.248], [0.505, -0.13, 0.307], 0.07, 0.043, 0.03, 'shin', 'shin'),
    cone([0.505, -0.13, 0.307], [0.458, -0.27, 0.32], 0.042, 0.042, 0.02, 'shin', 'shin'),
    egg([0.48, 0.13, -0.155], [0.185, 0.14, 0.084], 0.05, 'thigh', 'root', [-1, -0.55, -0.5], [0, 1, -0.3]),
    cone([0.35, 0.035, -0.238], [0.5, -0.13, -0.307], 0.07, 0.043, 0.04, 'shin', 'root'),
    cone([0.5, -0.13, -0.307], [0.44, -0.33, -0.32], 0.042, 0.049, 0.02, 'shin', 'root'),
    // The thick neck, and the root of the tail.
    cone([-0.15, 0.2, 0], [-0.31, 0.245, 0.008], 0.165, 0.137, 0.07, 'neck', 'chest', 'neck'),
    cone([-0.31, 0.245, 0.008], [-0.41, 0.278, 0.025], 0.137, 0.116, 0.05, 'neck', 'neck', 'nape'),
    cone([-0.41, 0.278, 0.025], [-0.45, 0.283, 0.045], 0.116, 0.105, 0.04, 'neck', 'nape', 'head'),
    cone([0.66, 0.2, 0], [0.79, 0.13, 0.07], 0.075, 0.045, 0.05, 'trunk', 'root', 'tail0'),
  ]),
  clump(HEAD, 0.26, skull),
  ...PAWS.map(({ frame, bone }) => clump(frame, 0.2, paw(bone))),
];

/** How far a point is outside the cat. */
function bodyFar(x: number, y: number, z: number) {
  let d = 1;
  for (const { into, reach, scale, lumps } of CLUMPS) {
    const e = into.elements;
    const [px, py, pz] = [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
    if (px * px + py * py + pz * pz > reach * reach) continue;
    for (const { far, melt } of lumps) {
      const f = far(px, py, pz) * scale;
      const k = abs(melt) * scale;
      if (melt > 0) {
        const h = max(k - abs(d - f), 0) / k;
        d = min(d, f) - (h * h * k) / 4;
      } else {
        const h = max(k - abs(d + f), 0) / k;
        d = max(d, -f) + (h * h * k) / 4;
      }
    }
  }
  return d;
}

/** Which bones the skin follows here, and what part of the cat this is. */
function belongs(x: number, y: number, z: number) {
  const found: { d: number; lump: Lump; share: number }[] = [];
  let near = 9;
  for (const { into, reach, scale, lumps } of CLUMPS) {
    const p = new Vector3(x, y, z).applyMatrix4(into);
    if (p.length() > reach) continue;
    for (const lump of lumps) {
      if (lump.melt < 0) continue;
      const d = lump.far(p.x, p.y, p.z) * scale;
      near = min(near, d);
      found.push({ d, lump, share: lump.share?.(p.x, p.y, p.z) ?? 0 });
    }
  }
  const pull = new Map<BoneName, number>();
  const add = (bone: BoneName, w: number) => pull.set(bone, (pull.get(bone) ?? 0) + w);
  let zone: Zone = 'trunk';
  for (const { d, lump, share } of found) {
    if (d === near) zone = lump.zone;
    const w = exp((near - d) / 0.022);
    if (w < 0.01) continue;
    const k = lump.to ? smooth(0, 1, share) : 0;
    add(lump.from, w * (1 - k));
    if (lump.to) add(lump.to, w * k);
  }
  const all = [...pull].filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const sum = all.reduce((s, [, w]) => s + w, 0);
  return { zone, bones: all.map(([b, w]): [BoneName, number] => [b, w / sum]) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Skin
// ---------------------------------------------------------------------------------------------------------------------

/** What `own.x` says a corner belongs to. */
const KIND = { fur: 0, eyeR: 1, eyeL: 2, whisker: 3, ear: 4, tail: 5, tongue: 6 } as const;

function createSkin() {
  const [position, normal, color, own, puff, joint, weight, index, strand]: number[][] = [[], [], [], [], [], [], [], [], []];
  return {
    position, normal, index, color, own,
    get corners() {
      return position.length / 3;
    },
    corner(p: V3, n: V3, paint: Color, mine: readonly [number, number, number, number], bones: [BoneName, number][], breath = 0) {
      position.push(...p);
      normal.push(...n);
      color.push(paint.r, paint.g, paint.b);
      own.push(...mine);
      puff.push(breath);
      for (let i = 0; i < 4; i++) {
        joint.push(bones[i] ? BONES.indexOf(bones[i][0]) : 0);
        weight.push(bones[i]?.[1] ?? 0);
      }
      return position.length / 3 - 1;
    },
    /**
     * A hair that grows at p, where the skin is as it is at corner `like`. All its corners stay at the root, which is how every hair has the one
     * colour of the marking it grows in. `strand` is where it goes, and how wide each corner is.
     */
    hair(p: Vector3, n: Vector3, way: Vector3, like: number, wide: number, shade: number, mine: readonly number[] = own.slice(like * 4, like * 4 + 4)) {
      const first = position.length / 3;
      while (strand.length < first * 4) strand.push(0);
      for (const side of [-1, 1, 0]) {
        position.push(p.x, p.y, p.z);
        normal.push(n.x, n.y, n.z);
        for (let i = 0; i < 3; i++) color.push(color[like * 3 + i] * shade);
        own.push(...mine);
        puff.push(puff[like]);
        for (let i = 0; i < 4; i++) {
          joint.push(joint[like * 4 + i]);
          weight.push(weight[like * 4 + i]);
        }
        strand.push(way.x, way.y, way.z, side * wide);
      }
      index.push(first, first + 1, first + 2);
    },
    /** A triangle whose front is the side its corners' normals point to. */
    face(a: number, b: number, c: number) {
      const at = (i: number) => new Vector3(position[i * 3], position[i * 3 + 1], position[i * 3 + 2]);
      const [p, q, r] = [at(a), at(b), at(c)];
      const out = q.sub(p).cross(r.sub(p));
      const n = (i: number) => out.x * normal[i * 3] + out.y * normal[i * 3 + 1] + out.z * normal[i * 3 + 2];
      if (n(a) + n(b) + n(c) >= 0) index.push(a, b, c);
      else index.push(a, c, b);
    },
    build() {
      const g = new BufferGeometry();
      const set = (name: string, list: number[], size: number) => g.setAttribute(name, new BufferAttribute(new Float32Array(list), size));
      set('position', position, 3);
      set('normal', normal, 3);
      set('color', color, 3);
      set('own', own, 4);
      set('puff', puff, 1);
      set('skinWeight', weight, 4);
      g.setAttribute('skinIndex', new Uint16BufferAttribute(joint, 4));
      g.setIndex(index);
      if (strand.length) {
        while (strand.length < position.length / 3 * 4) strand.push(0);
        set('strand', strand, 4);
        slim(g, { normal: 'signed', color: 'unit', own: 'half', skinWeight: 'shares', skinIndex: 'whole', strand: 'half' });
      }
      return g;
    },
  };
}
type Skin = ReturnType<typeof createSkin>;

const BACK = new Color('#b97131');
const FLANK = new Color('#dda45f');
const LOW = new Color('#ecc794');
const PALE = new Color('#faead0');

/** The ground colour of the coat: tawny above, paler below and inside the legs. */
function coat(x: number, y: number, z: number, n: V3, zone: Zone, into: Color) {
  const h = new Vector3(x, y, z).applyMatrix4(TO_HEAD);
  into.copy(FLANK).lerp(BACK, smooth(0.2, 0.95, n[1]) * smooth(0.12, 0.3, y));
  const low = smooth(0.16, 0.0, y);
  into.lerp(LOW, low * 0.55);
  // The side of a limb that faces the branch.
  const inner = smooth(0.1, 0.8, -n[2] * Math.sign(z || 1));
  if (zone === 'trunk') into.lerp(PALE, smooth(-0.05, -0.6, n[1]) * 0.95);
  if (zone === 'arm' || zone === 'shin' || zone === 'thigh' || zone === 'shoulder') into.lerp(PALE, inner * low * 0.85);
  if (zone === 'paw') into.lerp(PALE, 0.25);
  if (zone === 'neck') into.lerp(PALE, smooth(0.05, -0.55, n[1]));
  if (zone === 'head') into.copy(FLANK).lerp(BACK, smooth(0.3, 0.9, n[1]) * 0.75).lerp(PALE, smooth(-0.015, -0.06, h.y) * smooth(-0.05, 0.03, h.x));
  return into;
}
const TO_HEAD = HEAD.clone().invert();

interface Patch {
  frame: Matrix4;
  from: V3;
  to: V3;
  cell: number;
  /** Whether this patch covers a point, given in its own frame and in the group. */
  covers(own: Vector3, group: Vector3): boolean;
}

/** Stretches a skin over the lumps, one patch of the cat at a time: fine over the face and paws, coarser over the back. */
function stretch(skin: Skin, { frame, from, to, cell, covers }: Patch) {
  const size = from.map((f, i) => Math.ceil((to[i] - f) / cell) + 1);
  const [nx, ny, nz] = size;
  const e = frame.elements;
  const values = new Float32Array(nx * ny * nz);
  const id = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; ) {
        const [a, b, c] = [from[0] + i * cell, from[1] + j * cell, from[2] + k * cell];
        const d = bodyFar(e[0] * a + e[4] * b + e[8] * c + e[12], e[1] * a + e[5] * b + e[9] * c + e[13], e[2] * a + e[6] * b + e[10] * c + e[14]);
        // Far from the skin, the next few cells can't hold any of it.
        const skip = max(1, Math.floor((abs(d) * 0.55) / cell));
        for (let s = 0; s < skip && i < nx; s++, i++) values[id(i, j, k)] = d;
      }

  const made = new Map<number, number>();
  const p = new Vector3();
  const g = new Vector3();
  const slope = (at: Vector3, h: number) =>
    g.set(bodyFar(at.x + h, at.y, at.z) - bodyFar(at.x - h, at.y, at.z), bodyFar(at.x, at.y + h, at.z) - bodyFar(at.x, at.y - h, at.z), bodyFar(at.x, at.y, at.z + h) - bodyFar(at.x, at.y, at.z - h)).divideScalar(2 * h);
  const paint = new Color();
  /** The corner inside one cell: the middle of where the skin cuts its edges, then pulled onto the skin. */
  const cornerOf = (i: number, j: number, k: number) => {
    const key = id(i, j, k);
    const had = made.get(key);
    if (had !== undefined) return had;
    let count = 0;
    p.set(0, 0, 0);
    for (let axis = 0; axis < 3; axis++)
      for (let u = 0; u < 2; u++)
        for (let v = 0; v < 2; v++) {
          const o = axis === 0 ? [0, u, v] : axis === 1 ? [u, 0, v] : [u, v, 0];
          const q = [o[0], o[1], o[2]];
          q[axis] = 1;
          const [a, b] = [values[id(i + o[0], j + o[1], k + o[2])], values[id(i + q[0], j + q[1], k + q[2])]];
          if (a < 0 === b < 0) continue;
          const t = a / (a - b);
          p.x += i + mix(o[0], q[0], t);
          p.y += j + mix(o[1], q[1], t);
          p.z += k + mix(o[2], q[2], t);
          count++;
        }
    p.divideScalar(count).multiplyScalar(cell);
    p.set(p.x + from[0], p.y + from[1], p.z + from[2]).applyMatrix4(frame);
    for (let s = 0; s < 3; s++) {
      slope(p, 0.002);
      p.addScaledVector(g, clamp(-bodyFar(p.x, p.y, p.z) / max(0.3, g.lengthSq()), -cell / 2, cell / 2));
    }
    slope(p, cell * 0.25).normalize();
    const n: V3 = [g.x, g.y, g.z];
    // Hollows and the places where the cat lies on the branch see less light.
    let open = 0;
    for (const h of [0.03, 0.08, 0.17]) {
      const [x, y, z] = [p.x + n[0] * h, p.y + n[1] * h, p.z + n[2] * h];
      open += clamp(min(bodyFar(x, y, z), limbFar(x, y, z) + 0.01) / h) / 3;
    }
    const { zone, bones } = belongs(p.x, p.y, p.z);
    const flank = zone === 'trunk' || zone === 'shoulder' ? exp(-(((p.x - 0.14) / 0.2) ** 2)) * smooth(-0.03, 0.08, p.y) : 0;
    const head = zone === 'head' ? 1 : 0;
    const foot = zone === 'paw' ? 1 : 0;
    const corner = skin.corner([p.x, p.y, p.z], n, coat(p.x, p.y, p.z, n, zone, paint), [KIND.fur, head, foot, open], bones, flank);
    made.set(key, corner);
    return corner;
  };

  const own = new Vector3();
  const group = new Vector3();
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const a = values[id(i, j, k)] < 0;
        for (let axis = 0; axis < 3; axis++) {
          const b = values[id(i + +(axis === 0), j + +(axis === 1), k + +(axis === 2))] < 0;
          if (a === b) continue;
          own.set(i + 0.5 * +(axis === 0), j + 0.5 * +(axis === 1), k + 0.5 * +(axis === 2)).multiplyScalar(cell);
          own.set(own.x + from[0], own.y + from[1], own.z + from[2]);
          group.copy(own).applyMatrix4(frame);
          // Nobody sees what's pressed into the bark.
          if (!covers(own, group) || limbFar(group.x, group.y, group.z) < -0.035) continue;
          const c = axis === 0
            ? [cornerOf(i, j - 1, k - 1), cornerOf(i, j, k - 1), cornerOf(i, j, k), cornerOf(i, j - 1, k)]
            : axis === 1
              ? [cornerOf(i - 1, j, k - 1), cornerOf(i, j, k - 1), cornerOf(i, j, k), cornerOf(i - 1, j, k)]
              : [cornerOf(i - 1, j - 1, k), cornerOf(i, j - 1, k), cornerOf(i, j, k), cornerOf(i - 1, j, k)];
          skin.face(c[0], c[1], c[2]);
          skin.face(c[0], c[2], c[3]);
        }
      }
}

const local = new Vector3();
/** The fine patches, and the coarse one over the rest. They overlap by a finger, where both lie on the very same surface. */
const inHead = (h: Vector3, grow: number) => h.x > -0.05 - grow && h.y > -0.092 - grow && h.length() < 0.25;
const inPaw = (p: Vector3, grow: number) => p.x > 0.02 - grow && p.x < 0.15 && abs(p.y) < 0.07 && abs(p.z) < 0.08;
const patchesOf = (rich: boolean): Patch[] => [
  { frame: HEAD, from: [-0.11, -0.15, -0.14], to: [0.19, 0.14, 0.14], cell: rich ? 0.0066 : 0.0128, covers: (h) => inHead(h, 0.03) },
  ...PAWS.map(({ frame }): Patch => ({ frame, from: [-0.04, -0.07, -0.08], to: [0.16, 0.07, 0.08], cell: rich ? 0.0074 : 0.0145, covers: (p) => inPaw(p, 0.028) })),
  {
    frame: new Matrix4(),
    from: [-0.62, -0.46, -0.45],
    to: [0.9, 0.5, 0.45],
    cell: rich ? 0.0168 : 0.0325,
    covers: (_, g) => !inHead(local.copy(g).applyMatrix4(TO_HEAD), 0) && !CLUMPS.slice(2).some((c) => inPaw(local.copy(g).applyMatrix4(c.into), 0)) && g.x < 0.8,
  },
];

/** The tail's path from rump to tip, with a slight curl at the end. */
const TAIL: V3[] = [[0.7, 0.195, 0.005], [0.79, 0.135, 0.065], [0.84, 0.03, 0.17], [0.86, -0.1, 0.25], [0.865, -0.24, 0.298], [0.855, -0.36, 0.313], [0.825, -0.455, 0.32], [0.775, -0.495, 0.327], [0.735, -0.475, 0.333]];
function alongTail(t: number) {
  const s = clamp(t) * (TAIL.length - 1);
  const i = min(TAIL.length - 2, Math.floor(s));
  const f = s - i;
  const [a, b, c, d] = [TAIL[max(0, i - 1)], TAIL[i], TAIL[i + 1], TAIL[min(TAIL.length - 1, i + 2)]];
  return new Vector3(...([0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f ** 3)) as [number, number, number]));
}

function addTail(skin: Skin, rich: boolean) {
  const [rings, sides] = rich ? [64, 20] : [22, 9];
  const first = skin.corners;
  const paint = new Color();
  const across = new Vector3(0, 0, 1);
  for (let i = 0; i <= rings; i++) {
    const t = mix(0.1, 1, i / rings);
    const at = alongTail(t);
    const along = alongTail(min(1, t + 0.01)).sub(alongTail(max(0, t - 0.01))).normalize();
    // Carried along from ring to ring, so that the tail doesn't twist.
    across.addScaledVector(along, -across.dot(along)).normalize();
    const up = new Vector3().crossVectors(across, along);
    const r = mix(0.0455, 0.0355, smooth(0, 0.9, t)) * sqrt(max(0, 1 - smooth(0.93, 1.02, t) ** 2));
    const bone = clamp((t - 0.06) / 0.94) * 5.6;
    const b = min(5, Math.floor(bone));
    const k = smooth(0.25, 1, bone - b);
    const bones: [BoneName, number][] = b < 5 ? [[`tail${b}` as BoneName, 1 - k], [`tail${b + 1}` as BoneName, k]] : [['tail5', 1]];
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * PI * 2;
      const n = new Vector3().addScaledVector(across, cos(a)).addScaledVector(up, sin(a));
      const open = 0.55 + 0.45 * clamp(limbFar(at.x + n.x * 0.1, at.y + n.y * 0.1, at.z + n.z * 0.1) / 0.1);
      paint.copy(FLANK).lerp(BACK, 0.35 * smooth(-0.2, 0.8, n.z + n.y)).lerp(PALE, smooth(0.2, -0.9, n.z + n.y) * 0.9);
      skin.corner([at.x + n.x * r, at.y + n.y * r, at.z + n.z * r], [n.x, n.y, n.z], paint, [KIND.tail, t, 0, open], bones);
      if (i && s) {
        const q = first + i * (sides + 1) + s;
        skin.face(q, q - 1, q - sides - 2);
        skin.face(q, q - sides - 2, q - sides - 1);
      }
    }
  }
}

/** A grid of corners from a formula, for the thin and the small things. */
function sheet(skin: Skin, columns: number, rows: number, at: (u: number, v: number) => { p: Vector3; n: Vector3; own: [number, number, number, number] }, bone: BoneName, paint: Color) {
  const first = skin.corners;
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= columns; i++) {
      const { p, n, own } = at(i / columns, j / rows);
      skin.corner([p.x, p.y, p.z], [n.x, n.y, n.z], paint, own, [[bone, 1]]);
      if (i && j) {
        const q = first + j * (columns + 1) + i;
        skin.face(q, q - 1, q - columns - 2);
        skin.face(q, q - columns - 2, q - columns - 1);
      }
    }
}

/** The way an eye faces when it looks nowhere in particular, as a frame on the head. z points to the outer corner on both sides. */
const eyeFrame = (side: 1 | -1) => {
  const out = new Vector3(cos(20 * RAD), 0.06, side * sin(20 * RAD)).normalize();
  // The inner corner sits lower than the outer one.
  const across = new Vector3(-0.35, 0.2, side).normalize();
  across.addScaledVector(out, -across.dot(out)).normalize();
  const up = new Vector3().crossVectors(across, out).multiplyScalar(side);
  return { out, up, across };
};

function addFace(skin: Skin, random: Random, rich: boolean) {
  const white = new Color('#ffffff');
  const turned = new Matrix4().extractRotation(HEAD);
  const place = (v: Vector3) => v.applyMatrix4(HEAD);
  for (const side of [1, -1] as const) {
    const { out, up, across } = eyeFrame(side);
    sheet(
      skin, rich ? 30 : 12, rich ? 22 : 9,
      (u, v) => {
        const [az, el] = [(u - 0.5) * 2.9, (v - 0.5) * 2.5];
        const d = new Vector3(cos(el) * cos(az), sin(el), cos(el) * sin(az));
        const n = new Vector3().addScaledVector(out, d.x).addScaledVector(up, d.y).addScaledVector(across, d.z);
        const p = place(new Vector3(EYE.at[0], EYE.at[1], side * EYE.at[2]).addScaledVector(n, EYE.r));
        return { p, n: n.clone().applyMatrix4(turned), own: [side > 0 ? KIND.eyeR : KIND.eyeL, d.x, d.y, d.z] };
      },
      'head', white,
    );
    // Small round ears: a cup, and its back.
    const root = new Vector3(-0.03, 0.078, side * 0.066);
    const tall = new Vector3(-0.15, 0.85, side * 0.55).normalize();
    const front = new Vector3(0.88, 0.06, side * 0.42);
    front.addScaledVector(tall, -front.dot(tall)).normalize();
    const wide = new Vector3().crossVectors(tall, front);
    const surface = (u: number, v: number, back: number) => {
      const half = 0.035 * sqrt(max(0, 1 - max(0, v) ** 2.3)) * mix(1, 0.9, smooth(0.2, -0.4, v));
      const cup = (1 - u * u) * (0.0175 - 0.006 * v) + back * 0.005 * (1 - u * u) * (1 - max(0, v) ** 3);
      return root.clone().addScaledVector(wide, u * half).addScaledVector(tall, v * 0.046).addScaledVector(front, -cup + 0.004 * abs(u) + 0.006 * v * v);
    };
    for (const back of [0, 1])
      sheet(
        skin, rich ? 16 : 7, rich ? 14 : 6,
        (i, j) => {
          const [u, v] = [(i * 2 - 1) * 0.999, mix(-0.45, 0.995, sin((j * PI) / 2))];
          const p = surface(u, v, back);
          const [du, dv] = [surface(min(0.999, u + 0.03), v, back).sub(surface(max(-0.999, u - 0.03), v, back)), surface(u, min(0.995, v + 0.03), back).sub(surface(u, v - 0.03, back))];
          const n = du.cross(dv).normalize();
          if (n.dot(front) < 0 === (back === 0)) n.negate();
          return { p: place(p), n: n.applyMatrix4(turned), own: [KIND.ear, u, v, back] };
        },
        side > 0 ? 'earR' : 'earL', white,
      );
    // Fur on the ears: short on their backs, longer at the rims, and a few long hairs across the hollow.
    if (rich)
      for (let i = 0; i < 2400; i++) {
        const back = i % 3 ? 1 : 0;
        const [u, v] = [(random() * 2 - 1) * 0.985, mix(-0.4, 0.98, random() ** 0.7)];
        const rim = max(abs(u), v);
        if (!back && rim < 0.62 && random() < 0.75) continue;
        const p = surface(u, v, back);
        const n = front.clone().multiplyScalar(back ? -1 : 1).addScaledVector(wide, u * 0.7).addScaledVector(tall, max(0, v) * 0.5).normalize();
        const way = tall.clone().addScaledVector(wide, back ? u * 0.7 : -u * 0.5).addScaledVector(n, 0.28 + 0.2 * random()).normalize().multiplyScalar((back ? 0.0075 : mix(0.015, 0.008, rim)) * random.between(0.7, 1.3));
        const like = skin.corners - 1 - Math.floor(random() * 40);
        skin.hair(place(p), n.applyMatrix4(turned), way.applyMatrix4(turned), like, 0.00042, random.between(0.9, 1.1), [KIND.ear, u, v, back]);
      }
    // Whiskers, thin and a little uneven.
    for (let i = 0; i < 7; i++) {
      const brow = i > 4;
      const from = brow ? new Vector3(0.06, 0.07, side * (0.034 + (i - 5) * 0.012)) : new Vector3(0.124 - i * 0.006, -0.01 - (i % 3) * 0.009, side * (0.045 + i * 0.0014));
      const way = brow ? new Vector3(0.25, 0.9, side * 0.5) : new Vector3(0.12 - i * 0.14, 0.12 - (i % 3) * 0.16, side);
      way.normalize();
      const long = brow ? 0.05 : random.between(0.1, 0.145);
      const droop = random.between(0.18, 0.42);
      sheet(
        skin, 1, 4,
        (u, v) => {
          const p = from.clone().addScaledVector(way, v * long);
          p.y -= v * v * long * droop + (u - 0.5) * 0.0016 * (1 - v * 0.85);
          p.x -= v * v * long * 0.25;
          return { p: place(p), n: new Vector3(0.5, 0.8, side * 0.2).normalize().applyMatrix4(turned), own: [KIND.whisker, v, 0, 1] };
        },
        'head', white,
      );
    }
  }
  sheet(
    skin, 6, 6,
    (u, v) => {
      const a = u * PI * 2;
      const w = sin(v * PI);
      const p = new Vector3(mix(-0.03, 0.035, v), cos(a) * 0.0045 * w, sin(a) * 0.0155 * sqrt(w));
      return { p: place(p.add(new Vector3(0.105, -0.036, 0))), n: new Vector3(0.1, cos(a), sin(a) * 0.4).normalize().applyMatrix4(turned), own: [KIND.tongue, v, 0, 1] };
    },
    'tongue', white,
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Markings. Every spot has a place of its own on the skin. The shader draws it there, so none is ever stretched, and looks up
// which ones are near in a coarse grid.
// ---------------------------------------------------------------------------------------------------------------------

/** The way the hair lies: back from the nose, along the sides to the tail, and down the legs to the toes. */
function lies(p: Vector3, n: Vector3, into: Vector3) {
  into.set(0, 0, 0);
  let near = 9;
  const found: { d: number; way: Vector3 }[] = [];
  for (const { into: inside, out, reach, scale, lumps } of CLUMPS) {
    const q = p.clone().applyMatrix4(inside);
    if (q.length() > reach) continue;
    for (const lump of lumps) {
      if (lump.melt < 0) continue;
      const d = lump.far(q.x, q.y, q.z) * scale;
      near = min(near, d);
      const way = new Vector3();
      if (lump.zone === 'head') way.set(q.x - 0.16, q.y - 0.012, q.z * 1.2).transformDirection(out);
      else if (lump.zone === 'paw') way.set(1, 0, 0).transformDirection(out);
      else if ((lump.zone === 'arm' || lump.zone === 'shin') && lump.way) way.set(...lump.way).normalize();
      else if (lump.zone === 'thigh') way.set(0.75, -0.66, 0);
      else if (lump.zone === 'shoulder') way.set(0.8, -0.6, 0);
      else way.set(1, -0.28, 0);
      found.push({ d, way });
    }
  }
  for (const { d, way } of found) into.addScaledVector(way, exp((near - d) / 0.03));
  return into.addScaledVector(n, -into.dot(n)).normalize();
}

/** Its coat: short close hair, everywhere but on the nose, the lips and the lids. */
function addCoat(skin: Skin, random: Random, count: number) {
  const { index, position, normal, own } = skin;
  const total = index.length / 3;
  const [a, b, c, n, p, h, way, side] = Array.from({ length: 8 }, () => new Vector3());
  const at = (list: number[], i: number, into: Vector3) => into.set(list[i * 3], list[i * 3 + 1], list[i * 3 + 2]);
  /** Shorter hair stands closer together. */
  const close = (i: number) => 1 + 3.4 * own[i * 4 + 1] * +(own[i * 4] === KIND.fur) + 2 * own[i * 4 + 2];
  const sums = new Float32Array(total);
  let sum = 0;
  for (let f = 0; f < total; f++) {
    at(position, index[f * 3], a);
    sums[f] = sum += b.subVectors(at(position, index[f * 3 + 1], b), a).cross(c.subVectors(at(position, index[f * 3 + 2], c), a)).length() * close(index[f * 3]);
  }
  for (let i = 0, f = 0; i < count; i++) {
    // One in every equal share of the skin, so that there's nowhere bare.
    const want = ((i + random()) / count) * sum;
    while (f < total - 1 && sums[f] < want) f++;
    const k = sqrt(random());
    const w = random();
    const three = [1 - k, k * (1 - w), k * w];
    const like = index[f * 3 + three.indexOf(max(...three))];
    p.set(0, 0, 0);
    n.set(0, 0, 0);
    three.forEach((share, j) => {
      p.addScaledVector(at(position, index[f * 3 + j], a), share);
      n.addScaledVector(at(normal, index[f * 3 + j], a), share);
    });
    n.normalize();
    const bark = limbFar(p.x, p.y, p.z);
    if (bark < 0.002) continue;
    const isTail = own[like * 4] === KIND.tail;
    const [head, paw] = [isTail ? 0 : own[like * 4 + 1], own[like * 4 + 2]];
    let long = mix(mix(0.0155, 0.0064, head), 0.0075, paw);
    if (isTail) {
      const t = own[like * 4 + 1];
      way.subVectors(alongTail(min(1, t + 0.02)), alongTail(max(0, t - 0.02))).normalize();
      way.addScaledVector(n, -way.dot(n)).normalize();
      long = 0.0135;
    } else {
      lies(p, n, way);
      if (head > 0.5) {
        h.copy(p).applyMatrix4(TO_HEAD);
        const z = abs(h.z);
        // The nose, the eyes and the line of the lips stay bare.
        if (h.x > 0.139 && h.y > -0.012 && z < 0.021) continue;
        if (hypot((h.x - EYE.at[0]) * 0.55, h.y - EYE.at[1], (z - EYE.at[2]) * 0.9) < 0.0175) continue;
        // Longer on the cheeks and behind them, very short on the bridge of the nose.
        long *= mix(0.55, 1.75, smooth(0.11, -0.02, h.x));
      } else long *= 1 + 0.75 * smooth(-0.2, -0.75, n.y) + 0.35 * smooth(-0.16, -0.3, p.x);
    }
    long *= random.between(0.72, 1.28);
    side.crossVectors(n, way);
    way.addScaledVector(side, random.between(-0.2, 0.2)).addScaledVector(n, mix(0.2, 0.34, random())).normalize();
    // Where the cat lies on the bark, the hair is pressed flat.
    if (bark < 0.03 && limbFar(p.x + way.x * long, p.y + way.y * long, p.z + way.z * long) < 0.002) continue;
    skin.hair(p, n, way.multiplyScalar(long), like, mix(0.00095, 0.00048, max(head, paw * 0.7)) * random.between(0.8, 1.25), random.between(0.9, 1.1));
  }
}

interface Mark {
  at: Vector3;
  out: Vector3;
  along: Vector3;
  r: number;
  /** How much longer than wide. */
  long: number;
  /** 1 for a ring, 0 for a plain spot. */
  ring: number;
  /** Room it needs to the next one. */
  gap: number;
}

function markAt(p: Vector3, n: Vector3, zone: Zone, random: Random): Omit<Mark, 'at' | 'out'> | null {
  const any = random.between(0.86, 1.14);
  const limb = new Vector3(0.3, 1, 0);
  const body = new Vector3(1, random.between(-0.5, 0.5), 0);
  const plain = (r: number, gap: number, long: number, along: Vector3) => ({ r: r * any, gap: gap * any, long, along, ring: 0 });
  const ring = (r: number, gap: number, along = body) => ({ r: r * any, gap: gap * any, long: random.between(1, 1.25), along, ring: 1 });
  switch (zone) {
    case 'head': {
      const h = p.clone().applyMatrix4(TO_HEAD);
      const eye = hypot(h.x - EYE.at[0], h.y - EYE.at[1], abs(h.z) - EYE.at[2]);
      if (h.x > 0.085 || eye < 0.034 || (h.y < -0.06 && h.x > 0.02)) return null;
      // Rows that run back from the eyes and over the crown.
      return plain(h.x > 0.02 ? 0.0052 : 0.0072, h.x > 0.02 ? 0.0165 : 0.021, 1.35, new Vector3(1, 0.1, 0.3));
    }
    case 'neck':
      return n.y < -0.25 ? plain(0.013, 0.045, 1.7, new Vector3(0, 0, 1)) : n.y > 0.85 ? plain(0.0125, 0.036, 1.7, new Vector3(1, 0, 0)) : ring(0.0235, 0.044, new Vector3(1, -0.3, 0));
    case 'trunk':
      if (p.x < -0.17 && n.x < -0.35) return plain(0.0125, 0.045, 2.1, new Vector3(0, 0, 1));
      if (n.y > 0.93 && abs(p.z) < 0.03) return plain(0.0135, 0.046, 1.6, new Vector3(1, 0, 0));
      if (n.y < -0.25) return plain(0.0165, 0.05, 1.3, body);
      if (p.x > 0.68) return plain(0.014, 0.036, 1.3, body);
      return ring(0.0465, 0.083);
    case 'shoulder':
      return p.y < 0.07 ? plain(0.0165, 0.04, 1.25, limb) : ring(0.034, 0.061);
    case 'thigh':
      return p.y < 0.06 ? ring(0.025, 0.048) : ring(0.04, 0.071);
    case 'arm':
    case 'shin':
      return plain(0.0125, 0.0335, 1.35, new Vector3(1, 0.2, 0.3));
    case 'paw':
      return plain(0.0062, 0.0185, 1.2, limb);
  }
}

/** Throws spots at the skin, and keeps each one that has room. */
function scatter(skin: Skin, random: Random) {
  const { index, position, normal } = skin;
  const total = index.length / 3;
  const sums = new Float32Array(total);
  const v = [new Vector3(), new Vector3(), new Vector3()];
  const read = (list: number[], f: number) => v.forEach((c, i) => c.set(list[index[f * 3 + i] * 3], list[index[f * 3 + i] * 3 + 1], list[index[f * 3 + i] * 3 + 2]));
  let sum = 0;
  for (let f = 0; f < total; f++) {
    read(position, f);
    sums[f] = sum += v[1].sub(v[0]).cross(v[2].sub(v[0])).length();
  }
  const marks: Mark[] = [];
  const throws = (count: number, keep: (m: { ring: number }) => boolean) => {
    for (let i = 0; i < count; i++) {
      const want = random() * sum;
      let [lo, hi] = [0, total - 1];
      while (lo < hi) {
        const half = (lo + hi) >> 1;
        if (sums[half] < want) lo = half + 1;
        else hi = half;
      }
      const a = sqrt(random());
      const b = random();
      const blend = () => new Vector3().addScaledVector(v[0], 1 - a).addScaledVector(v[1], a * (1 - b)).addScaledVector(v[2], a * b);
      read(position, lo);
      const at = blend();
      read(normal, lo);
      const out = blend().normalize();
      const mark = markAt(at, out, belongs(at.x, at.y, at.z).zone, random);
      if (!mark || !keep(mark)) continue;
      if (marks.some((m) => m.at.distanceTo(at) < (m.gap + mark.gap) / 2)) continue;
      mark.along.addScaledVector(out, -mark.along.dot(out)).normalize();
      marks.push({ ...mark, at, out });
    }
  };
  // Large rings first, so that they pack closely, then small spots in what's left.
  throws(5000, (m) => m.ring > 0);
  throws(7000, (m) => m.ring === 0);
  // Rows of dark dots at the roots of the whiskers.
  for (const side of [1, -1])
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < 4; i++) {
        const h = new Vector3(0.136 - i * 0.0115, -0.008 - row * 0.0095 - i * 0.001, side * (0.032 + i * 0.006));
        const at = h.clone().applyMatrix4(HEAD);
        const out = new Vector3(0.5, 0, side).normalize().transformDirection(HEAD);
        marks.push({ at, out, along: new Vector3(0, 1, 0), r: 0.0021, long: 1, ring: 0, gap: 0.01 });
      }
  return marks;
}

const CELL = 0.03;
const FROM: V3 = [-0.66, -0.54, -0.42];
const GRID = [54, 34, 28] as const;

/** The list of spots, and a grid that says which eight are nearest to each place. */
function pattern(marks: readonly Mark[], random: Random) {
  const list = new Float32Array(marks.length * 12);
  marks.forEach(({ at, out, along, r, long, ring }, i) => list.set([at.x, at.y, at.z, r, out.x, out.y, out.z, ring * 2 + random() * 0.99, along.x, along.y, along.z, long], i * 12));
  const [w, h, d] = GRID;
  const cells = new Uint16Array(w * 2 * h * d * 4);
  const near: { i: number; d: number }[][] = Array.from({ length: w * h * d }, () => []);
  marks.forEach(({ at, r, long }, i) => {
    const reach = r * long + (r > 0.02 ? 0.03 : 0.006) + CELL * 0.6;
    const lo = [at.x, at.y, at.z].map((v, k) => max(0, Math.floor((v - reach - FROM[k]) / CELL)));
    const hi = [at.x, at.y, at.z].map((v, k) => min(GRID[k] - 1, Math.floor((v + reach - FROM[k]) / CELL)));
    for (let z = lo[2]; z <= hi[2]; z++)
      for (let y = lo[1]; y <= hi[1]; y++)
        for (let x = lo[0]; x <= hi[0]; x++) {
          const far = hypot(FROM[0] + (x + 0.5) * CELL - at.x, FROM[1] + (y + 0.5) * CELL - at.y, FROM[2] + (z + 0.5) * CELL - at.z);
          near[x + w * (y + h * z)].push({ i, d: far - r * 0.8 });
        }
  });
  near.forEach((all, c) => {
    all.sort((a, b) => a.d - b.d);
    all.slice(0, 8).forEach(({ i }, k) => (cells[(c % w) * 8 + k + Math.floor(c / w) * w * 8] = i + 1));
  });
  return { list, cells };
}
/** The same two lists, as the graphics card reads them. */
function asTextures({ list, cells }: { list: Float32Array; cells: Uint16Array }) {
  const [w, h, d] = GRID;
  const spots = new DataTexture(list as Float32Array<ArrayBuffer>, 3, list.length / 12, RGBAFormat, FloatType);
  spots.needsUpdate = true;
  const grid = new Data3DTexture(cells as Uint16Array<ArrayBuffer>, w * 2, h, d);
  grid.format = RGBAIntegerFormat;
  grid.type = UnsignedShortType;
  grid.needsUpdate = true;
  return { spots, grid };
}

const f = (v: number) => v.toFixed(5);

const DECLARE = /* glsl */ `
varying vec4 vOwn;
varying vec3 vRest;
/** How far along a hair, or -1 on the skin. */
varying float vHair;
uniform mat4 uToHead, uToPaw[3];
uniform highp sampler2D uSpots;
uniform highp usampler3D uCells;
uniform float uBreath;
uniform vec3 uGaze[2];
uniform vec2 uLids;
`;

const BEND = /* glsl */ `
vOwn = own;
vRest = normal;
p += n * puff * uBreath;
vec3 transformed = p, objectNormal = n;
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <skinning_vertex>
p = transformed;
n = objectNormal;
vHair = -1.0;
#ifdef RICH
if (dot(strand.xyz, strand.xyz) > 0.0) {
  vHair = strand.w == 0.0 ? 1.0 : 0.0;
  vec3 hair = (skinMatrix * vec4(strand.xyz, 0.0)).xyz;
  p += hair * vHair;
  // It shows its width to the eye, and from far away it's never much thinner than a pixel, or it would glitter.
  vec3 toEye = (uEye - (modelMatrix * vec4(p, 1.0)).xyz) * mat3(modelMatrix);
  vec3 over = cross(normalize(hair), normalize(toEye) + n * 0.25);
  float pixel = length(toEye) / (projectionMatrix[1][1] * uScreen.y * 0.5);
  p += over / max(length(over), 0.25) * sign(strand.w) * max(abs(strand.w), pixel * 0.42);
}
#endif
`;

const PAINT = /* glsl */ `
float px = length(fwidth(vLocal));
#ifdef RICH
  // A hair has one colour all along, so how fast that changes has to come from how far off it is.
  px = max(px, distance(uEye, vWorld) / uScreen.y);
#endif
vec3 ink = vec3(0.105, 0.068, 0.048);
vec3 toEye = normalize(uEye - vWorld);
if (vOwn.x < 0.5 || vOwn.x > 4.5 && vOwn.x < 5.5) {
  bool isTail = vOwn.x > 1.0;
  shade = mix(0.12, 1.0, smoothstep(0.05, 0.95, vOwn.w));
  // Fur: short strokes, and here and there a warmer or a greyer patch.
  float fine = 1.0 - smoothstep(0.002, 0.006, px);
  float stroke = noise3(vLocal * vec3(120.0, 420.0, 420.0)) * 0.6 + noise3(vLocal * vec3(60.0, 200.0, 200.0)) * 0.4 - 0.5;
  base *= 1.0 + 0.16 * stroke * fine + 0.16 * (noise3(vLocal * 9.0) - 0.5);
  // The edges of a marking are hairs, so they're never quite even.
  float small = isTail ? 0.0 : vOwn.y;
  vec3 warp = vec3(noise3(vLocal * 95.0), noise3(vLocal * 95.0 + 31.0), noise3(vLocal * 95.0 + 77.0)) - 0.5;
  vec3 warp2 = vec3(noise3(vLocal * 30.0 + 5.0), noise3(vLocal * 30.0 + 41.0), noise3(vLocal * 30.0 + 87.0)) - 0.5;
  vec3 q = vLocal + warp * mix(0.007, 0.0025, small) + warp2 * mix(0.014, 0.003, small);
  ivec3 cell = ivec3(floor((vLocal - vec3(${FROM.map(f).join(',')})) / ${f(CELL)}));
  float d1 = 9.0, d2 = 9.0, r1 = 0.0, kind = 0.0;
  vec2 uv1 = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    uvec4 ids = texelFetch(uCells, ivec3(cell.x * 2 + k, cell.yz), 0);
    for (int j = 0; j < 4; j++) {
      if (ids[j] == 0u) break;
      int id = int(ids[j]) - 1;
      vec4 s = texelFetch(uSpots, ivec2(0, id), 0);
      vec3 o = q - s.xyz;
      if (dot(o, o) > s.w * s.w * 9.0) continue;
      vec4 up = texelFetch(uSpots, ivec2(1, id), 0);
      if (dot(up.xyz, vRest) < 0.1) continue;
      vec4 along = texelFetch(uSpots, ivec2(2, id), 0);
      vec2 uv = vec2(dot(o, along.xyz) / along.w, dot(o, cross(up.xyz, along.xyz))) / s.w;
      float d = length(uv);
      if (d < d1) { d2 = d1; d1 = d; uv1 = uv; r1 = s.w; kind = up.w; }
      else if (d < d2) d2 = d;
    }
  }
  float soft = max(0.0016, px * 0.75);
  float mark = 0.0;
  if (d1 < 8.0) {
    float seed = fract(kind) * 91.0;
    vec2 way = uv1 / max(d1, 0.001);
    if (kind < 1.5) {
      float lobes = 1.0 + 0.22 * (noise(way * 1.1 + seed) - 0.5) * 2.0;
      mark = smoothstep(-soft, soft, (lobes - d1) * r1);
    } else {
      // A ring that fills the room between its neighbours, made of dabs that thin out and break here and there, with a dot or two inside.
      float e = min(1.0 - d1, (d2 - d1) * 0.5) * r1 - 0.003;
      float dabs = noise(uv1 * 2.1 + seed);
      float wide = r1 * clamp(0.9 * dabs - 0.14, 0.0, 0.4) + 0.001;
      float band = smoothstep(-soft, soft, e) * smoothstep(soft, -soft, e - wide);
      float within = smoothstep(0.0, 0.006, e - wide * 0.4);
      base = mix(base, base * vec3(0.84, 0.7, 0.54), within * 0.7);
      mark = band * smoothstep(0.2, 0.28, dabs);
      if (r1 > 0.03) {
        for (int i = 0; i < 3; i++) {
          vec2 c = vec2(hash(vec2(seed, float(i) + 0.3)), hash(vec2(float(i) + 7.1, seed))) - 0.5;
          if (i > 0 && hash(vec2(seed + 3.0, float(i))) < 0.45) continue;
          float size = 0.1 + 0.09 * hash(vec2(float(i), seed + 9.0));
          mark = max(mark, smoothstep(soft, -soft, (length(uv1 - c * 0.75) - size) * r1));
        }
      }
    }
  }
  if (isTail) {
    float t = vOwn.y + (noise3(vLocal * 40.0) - 0.5) * 0.02;
    float bands = smoothstep(0.1, 0.25, sin((t - 0.6) * 62.0) + 0.1) * smoothstep(0.6, 0.66, t);
    mark = max(mark * smoothstep(0.66, 0.6, t), bands);
    mark = max(mark, smoothstep(0.93, 0.95, t));
  }
  if (small > 0.01) {
    vec3 h = (uToHead * vec4(vLocal, 1.0)).xyz;
    float side = abs(h.z);
    vec3 pale = vec3(0.975, 0.93, 0.84);
    vec3 r = vec3(h.x, h.y, side);
    float rough = (noise3(vLocal * 120.0) - 0.5) * 0.008;
    // Pale lips and chin, and a pale patch over each eye and under it.
    float lips = smoothstep(0.0, 0.016, 0.047 - length((r - vec3(0.122, -0.032, 0.02)) * vec3(0.72, 1.15, 1.0)) + rough);
    float brow = smoothstep(0.006, -0.006, length((r - vec3(0.066, 0.06, 0.04)) * vec3(0.7, 1.5, 0.75)) - 0.011 + rough);
    float under = smoothstep(0.006, -0.006, length((r - vec3(0.075, 0.013, 0.05)) * vec3(0.7, 1.5, 0.75)) - 0.011 + rough);
    base = mix(base, pale, max(lips, max(brow * 0.6, under * 0.7)));
    mark *= 1.0 - max(brow, under);
    // Dark lids, and the dark line that runs from the inner corner down beside the nose.
    vec3 e = r - vec3(${f(EYE.at[0])}, ${f(EYE.at[1])}, ${f(EYE.at[2])});
    float lid = smoothstep(0.022, 0.0185, length(e * vec3(0.5, 1.3, 0.95)));
    vec3 a = r - vec3(0.081, 0.026, 0.0325), b = vec3(0.022, -0.016, -0.006);
    float tear = smoothstep(0.005, 0.0015, length(a - b * clamp(dot(a, b) / dot(b, b), 0.0, 1.0)) + rough * 0.15);
    mark = max(mark, max(lid, tear * 0.85));
    // The upper lips meet under the nose and hang a little over the chin.
    float front = -0.029 - 0.0135 * smoothstep(0.0, 0.032, side);
    float line = mix(front, -0.0425 - 0.07 * (0.12 - h.x), smoothstep(0.022, 0.036, side));
    float back = smoothstep(0.066, 0.088, h.x);
    float thick = mix(0.0022, 0.0013, smoothstep(0.06, 0.12, h.x));
    float lip = smoothstep(thick + 0.0015 + px, thick * 0.5, abs(h.y - line)) * back;
    shade *= 1.0 - 0.5 * smoothstep(0.014, 0.0, line - h.y) * step(h.y, line) * back;
    float split = smoothstep(0.0016 + px * 0.5, 0.0004, side) * step(0.13, h.x) * smoothstep(0.006, 0.0, h.y) * step(-0.03, h.y);
    mark = max(mark, max(lip * 0.9, split * 0.7));
    // The nose: pink-brown, darker at its edge, with two nostrils.
    vec2 m = vec2(side, h.y - 0.0105);
    float nose = smoothstep(0.002, -0.002, max(m.y - 0.0105 + side * side * 14.0, side * 0.92 - 0.0195 - m.y * 0.75) ) * smoothstep(0.134, 0.142, h.x) * step(-0.017, m.y);
    vec3 skin = mix(vec3(0.66, 0.4, 0.34), vec3(0.3, 0.18, 0.15), smoothstep(0.0095, 0.018, side + max(0.0, -m.y) * 0.5));
    base = mix(base, skin, nose);
    mark = mix(mark, smoothstep(0.0054, 0.003, length(vec2(side - 0.0108, (m.y + 0.0035) * 1.6 - (side - 0.0108) * 0.6))), nose);
  }
  if (!isTail && vOwn.z > 0.01) {
    // Dark lines between the toes.
    for (int i = 0; i < 3; i++) {
      vec3 t = (uToPaw[i] * vec4(vLocal, 1.0)).xyz;
      if (length(t - vec3(0.07, 0.0, 0.0)) > 0.085) continue;
      float side = abs(t.z);
      float between = min(side, abs(side - 0.0275 - (t.x - 0.1) * 0.05));
      float from = mix(0.088, 0.078, smoothstep(0.01, 0.02, side));
      float crease = smoothstep(0.0042 + px, 0.0008, between) * smoothstep(from - 0.008, from + 0.014, t.x) * smoothstep(-0.03, -0.01, t.y);
      base = mix(base, ink, crease * 0.75);
      shade *= 1.0 - 0.45 * smoothstep(0.012, 0.0, between) * smoothstep(from, from + 0.02, t.x);
    }
  }
  base = mix(base, ink, mark * 0.94);
  #ifdef RICH
    // Dark between the hairs, and light on their tips.
    base *= vHair < 0.0 ? 0.74 : mix(0.66, 1.16, vHair);
  #endif
  // Living things keep some colour even where little light comes down.
  base *= 1.0 + 0.55 * (1.0 - smoothstep(2.0, 36.0, vWorld.y)) + 0.35 * uNight;
  // Short hair catches the light where the body turns away.
  float rim = pow(1.0 - abs(dot(n, toEye)), 3.0);
  base += vec3(0.5, 0.42, 0.3) * rim * 0.45 * shade;
} else if (vOwn.x < 2.5) {
  vec3 e = normalize(vOwn.yzw);
  vec3 gaze = vOwn.x < 1.5 ? uGaze[0] : uGaze[1];
  float open = vOwn.x < 1.5 ? uLids.x : uLids.y;
  float a = atan(e.z, e.x) / 0.8;
  float arch = sqrt(max(0.0, 1.0 - a * a));
  float el = asin(clamp(e.y, -1.0, 1.0));
  // The upper lid is flatter towards the nose, which gives a big cat its stern look.
  float top = mix(-0.17, 0.47, open) * arch * mix(1.0, 1.0 - 0.3 * open, smoothstep(0.3, -0.8, a)), low = mix(-0.2, -0.43, open) * (1.0 - a * a);
  float inside = min(top - el, el - low);
  float turn = acos(clamp(dot(e, gaze), -1.0, 1.0));
  // Amber towards the edge, green round the pupil, which stays round in a big cat.
  float rays = noise(vec2(atan(e.y - gaze.y, e.z - gaze.z) * 7.0, 3.0));
  vec3 iris = mix(vec3(0.7, 0.72, 0.36), vec3(0.95, 0.66, 0.22), smoothstep(0.22, 0.55, turn + rays * 0.1));
  iris *= 1.2 + 0.3 * rays;
  iris = mix(iris, vec3(0.16, 0.1, 0.05), smoothstep(0.6, 0.76, turn));
  base = mix(vec3(0.02, 0.018, 0.016), iris, smoothstep(0.19, 0.235, turn));
  // The upper lid throws a little shade.
  base *= mix(0.45, 1.0, smoothstep(0.0, 0.2, top - el));
  base += vec3(1.5, 1.6, 1.5) * smoothstep(0.991, 0.996, dot(e, normalize(gaze + vec3(0.1, 0.34, 0.16))));
  vec3 fur = mix(vec3(0.8, 0.58, 0.34), vec3(0.88, 0.76, 0.58), smoothstep(0.0, -0.3, el));
  base = mix(mix(fur, ink, smoothstep(-0.26, -0.12, inside)), base, smoothstep(-0.02, 0.03, inside));
  n = normalize(mix(n, normalize(toEye + vec3(0.0, 0.5, 0.0)), 0.5));
} else if (vOwn.x < 3.5) {
  base = vec3(1.0, 0.98, 0.92) * 1.1;
} else if (vOwn.x < 4.5) {
  float edge = max(abs(vOwn.y), vOwn.z);
  float rough = (noise3(vLocal * 150.0) - 0.5) * 0.25;
  #ifdef RICH
    if (vHair >= 0.0) shade *= mix(0.7, 1.15, vHair);
  #endif
  if (vOwn.w > 0.5) base = mix(ink, vec3(0.93, 0.84, 0.66), smoothstep(0.5, 0.3, length(vec2(vOwn.y, vOwn.z - 0.42)) + rough * 0.6));
  else {
    base = mix(vec3(0.3, 0.2, 0.16), vec3(0.93, 0.85, 0.72), smoothstep(0.15, 0.75, edge + rough + (noise(vec2(vOwn.y * 14.0, vOwn.z * 2.0)) - 0.5) * 0.5));
    shade = mix(0.35, 1.0, smoothstep(-0.1, 0.8, edge));
  }
  through = vec3(0.9, 0.5, 0.35);
  leafy = 0.5;
} else {
  base = vec3(0.86, 0.45, 0.42);
}
`;

// ---------------------------------------------------------------------------------------------------------------------
// The branch
// ---------------------------------------------------------------------------------------------------------------------

/** The bark at x, `a` round from the side you see (0) over the top (a quarter turn). */
function barkOf(random: Random) {
  const waves = Array.from({ length: 7 }, () => [random.between(0.8, 5), Math.round(random.between(1, 4)), random() * 6, random.between(0.006, 0.02)] as const);
  /** The bark, a little lumpy, with a cushion of moss on top that the cat has pressed flat. */
  return (x: number, a: number) => {
    const m = limbMiddle(x);
    const lumps = waves.reduce((s, [fx, fa, phase, size]) => s + sin(x * fx + a * fa + phase) * size, 0);
    const lain = smooth(1.25, 0.95, abs(x - 0.1));
    const moss = smooth(-0.1, 0.9, sin(a)) * (0.018 + 0.028 * (0.5 + 0.5 * sin(x * 7.3 + a * 2)) * (0.5 + 0.5 * sin(x * 3.1 + 1)));
    const r = limbRadius(x) * (1 + 0.3 * smooth(3.3, TREE, x) ** 2) + lumps * (1 - 0.75 * lain) + moss * (1 - lain);
    return new Vector3(x, m[1] + sin(a) * r, m[2] + cos(a) * r);
  };
}

/** The middle of that trunk, as high as the branch. */
export const TRUNK: V3 = [TREE + 0.1, limbMiddle(TREE)[1], limbMiddle(TREE)[2]];

/** The ants' road along the jaguar's limb: over the top from behind, along the side you see, down under its paws and its tail, and back again. */
export function antRoad(seed: number) {
  const surface = barkOf(createRandom(seed));
  return (u: number, at: Vector3, up: Vector3) => {
    const x = mix(3.3, -3.3, u);
    const a = 0.34 + 0.1 * sin(x * 2.3) + 0.07 * sin(x * 5.1 + 1) - 0.98 * smooth(1.75, 1.0, x) * smooth(-0.95, -0.3, x) + 2 * smooth(2.75, 3.3, abs(x));
    at.copy(surface(x, a));
    const along = surface(x + 0.02, a).sub(surface(x - 0.02, a));
    up.copy(surface(x, a + 0.05).sub(surface(x, a - 0.05)).cross(along)).normalize();
    if (up.y * sin(a) + up.z * cos(a) < 0) up.negate();
  };
}

function createLimb(random: Random, rich: boolean) {
  const mould = createMould();
  const twigs: Twig[] = [];
  const bark = new Color();
  const surface = barkOf(random);
  const rows: number[] = [];
  for (let x = -3.5; x < TREE; x += (abs(x - 0.1) < 1.2 ? 0.2 : 0.35) * (rich ? 0.25 : 1)) rows.push(x);
  rows.push(TREE);
  const sides = rich ? 40 : 12;
  const first = mould.corners;
  rows.forEach((x, i) => {
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * PI * 2;
      const p = surface(x, a);
      const n = surface(x, a + 0.05).sub(surface(x, a - 0.05)).cross(surface(x + 0.03, a).sub(surface(x - 0.03, a))).normalize();
      if (n.y * sin(a) + n.z * cos(a) < 0) n.negate();
      mould.corner([p.x, p.y, p.z], [n.x, n.y, n.z], bark.set('#ffffff'));
      if (i && s) {
        const q = first + i * (sides + 1) + s;
        mould.face(q, q - sides - 2, q - 1);
        mould.face(q, q - sides - 1, q - sides - 2);
      }
    }
  });
  const grow = (path: Vector3[], from: number, to: number, round: number) =>
    mould.loft(path.map((p, i) => ({ at: [p.x, p.y, p.z] as V3, wide: mix(from, to, (i / (path.length - 1)) ** 0.7), paint: '#ffffff' })), round, [0.1, 1, 0.2]);
  /** A side branch that bends upwards as it grows. */
  const shoot = (at: Vector3, way: Vector3, long: number, from: number, round: number, steps = 5) => {
    const path: Vector3[] = [];
    const go = way.clone().normalize();
    const p = at.clone();
    for (let i = 0; i <= steps; i++) {
      path.push(p.clone());
      go.add(new Vector3(random.between(-0.2, 0.2), random.between(-0.05, 0.28), random.between(-0.2, 0.2))).normalize();
      p.addScaledVector(go, long / steps);
    }
    grow(path, from, from * 0.22, round);
    twigs.push({ at: path[steps].clone(), out: go.clone() });
    const k = Math.ceil(steps / 2);
    twigs.push({ at: path[k].clone(), out: path[k].clone().sub(path[k - 1]).add(new Vector3(0, random.between(-0.05, 0.12), random.between(-0.15, 0.15))).normalize() });
  };
  // The thin end divides in two, as boughs do.
  const end = new Vector3(...limbMiddle(-3.42));
  shoot(end, new Vector3(-1, 0.1, 0.28), 1.25, 0.185, 8, 6);
  shoot(end.clone().add(new Vector3(0.06, 0.02, -0.02)), new Vector3(-0.8, 0.5, -0.55), 1, 0.13, 7, 5);
  // A few shoots, well away from the cat.
  for (const [x, a, long] of [[-2.35, 1.0, 0.55], [-1.6, 2.5, 0.42], [1.75, 2.2, 0.5], [2.6, 0.9, 0.7], [-2.9, 4.0, 0.35]] as const) {
    const m = new Vector3(...limbMiddle(x));
    const out = new Vector3(random.between(-0.6, -0.1), sin(a), cos(a));
    shoot(m.addScaledVector(new Vector3(0, sin(a), cos(a)), limbRadius(x) * 0.8), out, long, 0.026, 5, 4);
  }
  // Beards of moss under the limb: a few threads from one place, of uneven length.
  for (let i = 0; i < 17; i++) {
    const x = random.between(-3.4, 3.4);
    const a = PI * 1.5 + random.between(-0.7, 0.7);
    const long = random.between(0.08, 0.26);
    for (let j = 0; j < (rich ? 7 : 4); j++) {
      const p = surface(x + random.between(-0.07, 0.07), a + random.between(-0.15, 0.15));
      const [l, w, lean] = [long * random.between(0.3, 1), random.between(0.004, 0.008), random.between(-0.02, 0.02)];
      const n: V3 = [0, 0.3, a > PI * 1.5 ? 0.95 : -0.95];
      const corner = (dx: number, dy: number) => mould.corner([p.x + dx, p.y + 0.015 - dy, p.z], n, '#000000');
      const [q0, q1, q2, q3] = [corner(-w, 0), corner(w, 0), corner(lean + w * 1.2, l * 0.5), corner(lean - w * 1.2, l * 0.5)];
      mould.face(q0, q1, q2, q3);
      mould.face(q3, q2, corner(lean * 1.4, l));
    }
  }
  // Places for leaves along the limb itself, on top and on the side, but not where the cat lies.
  for (const [x, a] of [[-3.1, 1.3], [-2.55, 2.2], [-2.0, 0.9], [-1.45, 1.9], [1.45, 1.2], [2.0, 2.4], [2.3, 0.6], [3.0, 1.6], [3.3, 0.9]] as const) {
    const at = surface(x, a);
    twigs.push({ at, out: new Vector3(random.between(-0.3, 0.3), sin(a), cos(a)).normalize() });
  }
  return { geometry: mould.build(), twigs };
}

const BARK = /* glsl */ `
float strand = 1.0 - vColor.r;
float up = n.y;
float px = length(fwidth(vLocal));
// Bark runs along the limb in ridges, with dark cracks between them.
vec3 q = vLocal + (vec3(noise3(vLocal * 4.0), noise3(vLocal * 4.0 + 7.0), noise3(vLocal * 4.0 + 15.0)) - 0.5) * 0.09;
float grain = noise3(q * vec3(6.0, 38.0, 38.0)) * 0.6 + noise3(q * vec3(16.0, 95.0, 95.0)) * 0.4;
float ridge = abs(noise3(q * vec3(3.0, 17.0, 17.0) + 4.0) - 0.5) * 2.0;
float crack = smoothstep(0.2, 0.03, ridge + (grain - 0.5) * 0.12);
base = mix(vec3(0.43, 0.35, 0.29), vec3(0.67, 0.58, 0.48), grain);
base = mix(base, vec3(0.19, 0.145, 0.125), crack * 0.8);
// Pale lichen in small round patches.
float lichen = smoothstep(0.66, 0.72, noise3(q * 9.0 + 11.0) + (grain - 0.5) * 0.2);
base = mix(base, vec3(0.72, 0.74, 0.62), lichen * 0.55);
float cushion = noise3(vLocal * 6.0) * 0.55 + noise3(vLocal * 19.0) * 0.3 + noise3(vLocal * 55.0) * 0.25;
float worn = smoothstep(1.15, 0.8, abs(vLocal.x - 0.12)) * smoothstep(-0.3, -0.05, vLocal.y);
float moss = smoothstep(0.43, 0.58, cushion + up * 0.36 - 0.1 - worn * 0.2);
vec3 green = mix(vec3(0.25, 0.35, 0.2), vec3(0.58, 0.64, 0.3), smoothstep(0.3, 0.85, cushion + (noise3(vLocal * 130.0) - 0.5) * 0.3 * smoothstep(0.012, 0.004, px)));
base = mix(base, green, max(moss * 0.92, strand));
shade *= mix(0.5, 1.0, smoothstep(0.25, 0.6, max(cushion, strand * 0.5)));
// The cat's own shade: under its body, and behind the two legs on this side.
float under = smoothstep(0.84, 0.6, abs(vLocal.x - 0.16)) * smoothstep(0.36, 0.2, abs(vLocal.z)) * smoothstep(-0.26, -0.06, vLocal.y);
float legs = exp(-pow((vLocal.x + 0.085) / 0.075, 2.0)) * smoothstep(-0.42, -0.3, vLocal.y) + exp(-pow((vLocal.x - 0.46) / 0.085, 2.0)) * smoothstep(-0.44, -0.32, vLocal.y);
float tail = exp(-pow((vLocal.x - 0.86) / 0.05, 2.0));
float dark = max(under, step(0.0, vLocal.z) * max(legs * 0.9, tail * 0.6));
shade *= 1.0 - 0.8 * dark * (1.0 - strand);
base *= 1.0 - 0.45 * dark * (1.0 - strand);
`;

// ---------------------------------------------------------------------------------------------------------------------
// Life
// ---------------------------------------------------------------------------------------------------------------------

/** A value that eases to where it should be without ever swinging past it. */
function ease(at: number) {
  let speed = 0;
  return {
    at,
    to(target: number, rate: number, dt: number) {
      const gap = this.at - target;
      const k = (speed + rate * gap) * dt;
      const e = exp(-rate * dt);
      this.at = target + (gap + k) * e;
      speed = (speed - rate * k) * e;
    },
    set(target: number) {
      this.at = target;
      speed = 0;
    },
  };
}

export interface Jaguar extends Creature {
  /** Places on the branch where leaves may grow. */
  twigs: Twig[];
  /** Puts on a finer coat of the same shape. */
  wear(coat: BufferGeometry): void;
}

/**
 * A jaguar that rests on a mossy limb. The limb runs about 7 m along x with its thin end at -x, and the cat lies along its top with its
 * head towards -x, turned a little to +z, where the camera should be. The origin is the top of the limb under its chest.
 */
export function sculptJaguar(seed: number, quality: Quality = 'plain') {
  const random = createRandom(seed + 50);
  const rich = quality === 'rich';
  const shape = (fine: boolean) => {
    const skin = createSkin();
    patchesOf(fine).forEach((patch) => stretch(skin, patch));
    addTail(skin, fine);
    return skin;
  };
  const plain = shape(false);
  // Its spots are where they'd be on the plain one, so nobody sees them move when it puts on its fine coat.
  const marks = scatter(plain, random);
  const skin = rich ? shape(true) : plain;
  if (rich) addCoat(skin, createRandom(seed + 51), 64000);
  addFace(skin, random, rich);
  return { geometry: skin.build(), ...pattern(marks, random) };
}

/** `made` is a body that was shaped beforehand, because that takes a while. */
export function createJaguar(air: Air, { seed, made = sculptJaguar(seed) }: { seed: number; made?: ReturnType<typeof sculptJaguar> }): Jaguar {
  const random = createRandom(seed);
  const group = new Group();

  const limb = createLimb(random, air.quality === 'rich');
  const wood = new Mesh(limb.geometry, createPaint(air, { paint: BARK }));
  group.add(wood);

  const { spots, grid } = asTextures(made);
  const uniforms = {
    uToHead: { value: TO_HEAD },
    uToPaw: { value: CLUMPS.slice(2).map((c) => c.into) },
    uSpots: { value: spots },
    uCells: { value: grid },
    uBreath: { value: 0 },
    uGaze: { value: [new Vector3(1, 0, 0), new Vector3(1, 0, 0)] },
    uLids: { value: [0.4, 0.4] as [number, number] },
  };
  const fur = createPaint(air, { paint: PAINT, bend: BEND, declare: `${air.quality === 'rich' ? '#define RICH' : ''}${DECLARE}`, attributes: 'attribute vec4 own, strand;\nattribute float puff;\n#include <skinning_pars_vertex>\n', uniforms });

  const bones = new Map<BoneName, Bone>();
  for (const name of BONES) {
    const { at, parent } = JOINTS[name];
    const bone = new Bone();
    bone.position.set(...at);
    if (parent) {
      bone.position.sub(new Vector3(...JOINTS[parent].at));
      bones.get(parent)!.add(bone);
    }
    bones.set(name, bone);
  }
  const bone = (name: BoneName) => bones.get(name)!;
  const cat = new SkinnedMesh(made.geometry, fur);
  cat.add(bone('root'));
  cat.updateMatrixWorld(true);
  const skeleton = new Skeleton(BONES.map(bone));
  cat.bind(skeleton);
  // Its size is known, so it needn't be measured again in every pose.
  cat.boundingSphere = new Sphere(new Vector3(0.1, 0, 0.1), 1.25);
  group.add(cat);

  const bodies = [
    { x: 0.14, y: 0.17, z: 0, r: 0.34 },
    { x: -0.5, y: 0.2, z: 0.08, r: 0.2 },
    { x: 0.52, y: 0.06, z: 0.12, r: 0.3 },
  ];

  let clock = 0;
  let moving = false;
  /** Until when it watches you, and whether it does so while Motion is off. */
  let until = -1;
  let raised = false;
  let begun = false;
  const alert = ease(0);
  const wake = ease(0);
  const turn = { yaw: ease(0.9), pitch: ease(0) };
  const rest = { yaw: ease(0), pitch: ease(0), roll: ease(0), lid: ease(0.38) };
  const gaze = { side: ease(0), up: ease(0) };
  const ears = [0, 1].map(() => ({ swivel: ease(0), fold: ease(0), want: 0, next: random.between(2, 6), back: 0 }));
  const want = { yaw: 0, pitch: 0, roll: 0, lid: 0.38, side: 0, up: 0 };
  let nextShift = random.between(4, 9);
  let nextBlink = random.between(2, 5);
  let blinkFrom = -9;
  let blinkLong = 0.6;
  let nextFlick = random.between(1.5, 4);
  let flickFrom = -99;
  let flickSize = 1;
  let nextLick = random.between(14, 24);
  let lickFrom = -99;
  let breath = random() * 6;

  const euler = new Euler(0, 0, 0, 'YZX');
  const [qNeck, qNape, qHead, qTurn, built] = [new Quaternion(), new Quaternion(), new Quaternion(), new Quaternion(), new Quaternion()];
  const basis = new Matrix4();
  const [forward, up, side, at, look, seen] = Array.from({ length: 6 }, () => new Vector3());
  const headFacing = (yaw: number, pitch: number, roll: number, into: Quaternion) => {
    facing(yaw, pitch, forward);
    side.crossVectors(forward, up.set(0, 1, 0)).normalize();
    up.crossVectors(side, forward);
    into.setFromRotationMatrix(basis.makeBasis(forward, up, side));
    return into.multiply(qTurn.setFromAxisAngle(at.set(1, 0, 0), roll));
  };
  headFacing(BUILT_YAW, 0, 0, built).invert();
  const toNape = bone('nape').position.clone();
  const toHead = bone('head').position.clone();
  const neckAt = new Vector3(...JOINTS.neck.at);
  const headAt = new Vector3(-0.46, 0.24, 0.1);
  const eyes = ([1, -1] as const).map((s) => eyeFrame(s));
  const earFolds = ([1, -1] as const).map((s) => ({ tall: new Vector3(-0.15, 0.85, s * 0.55).normalize().transformDirection(HEAD), ahead: new Vector3(1, 0, 0).transformDirection(HEAD), s }));
  const tongueAt = bone('tongue').position.clone();
  const tongueWay = new Vector3(0.9, -0.5, 0).normalize().transformDirection(HEAD);

  /** Something like a shiver that dies away, `since` seconds after it began. */
  const shiver = (since: number, rate: number) => (since <= 0 ? 0 : sin(since * rate) * exp(-since * 1.7) * smooth(0, 0.25, since));

  function plan() {
    const watching = alert.at > 0.3;
    if (clock > nextShift) {
      nextShift = clock + random.between(6, 15);
      want.yaw = random.between(-10, 13) * RAD;
      want.pitch = random.between(-3, 4) * RAD;
      want.roll = random.between(-5, 6) * RAD;
      want.lid = random.between(0.2, 0.5);
      want.side = random.between(-0.25, 0.3);
      want.up = random.between(-0.12, 0.05);
    }
    if (clock > nextBlink) {
      blinkFrom = clock;
      blinkLong = watching ? 0.28 : random.between(0.7, 1.5);
      nextBlink = clock + blinkLong + (watching ? random.between(3, 5) : random.between(2.5, 7));
    }
    if (clock > nextFlick) {
      flickFrom = clock;
      flickSize = random.between(0.55, 1.15) * random.pick([1, 1, -1]);
      nextFlick = clock + random.between(5.5, 12);
    }
    if (clock > nextLick) {
      // Not while it's watching you.
      if (!watching && until < clock) lickFrom = clock;
      nextLick = clock + random.between(20, 42);
    }
    for (const ear of ears) {
      if (clock > ear.next) {
        ear.want = random.between(0.35, 0.8) * random.pick([1, 1, -0.5]);
        ear.back = clock + random.between(0.25, 1.4);
        ear.next = ear.back + random.between(2.5, 9);
      }
      if (clock > ear.back) ear.want = 0;
    }
  }

  function step({ dt, eye, scare }: Frame) {
    const still = dt === 0;
    moving = !still;
    clock += dt;
    if (!still) plan();

    // The pointer close to its face is worth half an open eye.
    at.copy(headAt).sub(eye);
    const away = at.length();
    look.set(scare.x, scare.y, scare.z).normalize();
    const miss = at.cross(look).length() / max(0.1, away);
    const notice = scare.w * smooth(0.09, 0.025, miss);
    const up01 = still ? +raised : +(clock < until);

    // Where you are, seen from its head.
    at.copy(eye).sub(headAt);
    const far = max(0.3, at.length());
    const yaw = clamp(Math.atan2(at.z, -at.x), -70 * RAD, 125 * RAD);
    const pitch = clamp(Math.asin(clamp(at.y / far, -1, 1)), -45 * RAD, 40 * RAD);

    const quick = still || !begun;
    const go = (value: ReturnType<typeof ease>, target: number, rate: number) => (quick ? value.set(target) : value.to(target, rate, dt));
    begun = true;
    go(alert, up01, up01 > alert.at ? 4.6 : 2.3);
    go(wake, max(up01, notice * 0.7), up01 > 0 || notice > wake.at ? 9 : 2.2);
    go(turn.yaw, yaw, 7);
    go(turn.pitch, pitch, 7);
    if (!still) {
      rest.yaw.to(want.yaw, 1.6, dt);
      rest.pitch.to(want.pitch, 1.5, dt);
      rest.roll.to(want.roll, 1.3, dt);
      rest.lid.to(want.lid, 1.2, dt);
    }

    // Breathing: in a little faster than out, and a pause.
    breath += dt * mix(1.55, 2.0, alert.at);
    const air01 = 0.5 - 0.5 * cos(breath + 0.45 * sin(breath));
    uniforms.uBreath.value = 0.013 * air01;

    // A lick of the paw: the head dips, and the tongue goes out on every stroke.
    const since = clock - lickFrom;
    const licking = smooth(0, 0.8, since) * smooth(4.6, 3.7, since) * (1 - alert.at);
    const strokes = since * 2 * PI * 1.25;
    const lap = licking * max(0, sin(strokes)) ** 0.8;

    const a = alert.at;
    const lowered = 1 - a;
    const breathe = (air01 - 0.5) * 0.02;
    bone('chest').quaternion.setFromEuler(euler.set(0, 0, -0.05 * a - breathe * 0.35));
    const lean = turn.yaw.at - 15 * RAD;
    qNeck.setFromEuler(euler.set(0, mix(0.08 + rest.yaw.at * 0.3, lean * 0.3, a), mix(0.47, -0.16, a) + breathe - licking * 0.12));
    qNape.setFromEuler(euler.set(0, mix(0.1 + rest.yaw.at * 0.3, lean * 0.3, a), mix(0.16, -0.12, a) - licking * 0.1));
    bone('neck').quaternion.copy(qNeck);
    bone('nape').quaternion.copy(qNape);
    // Where that puts the head, then the turn that makes it face the right way whatever the neck does.
    qNape.premultiply(qNeck);
    headAt.copy(toNape).applyQuaternion(qNeck).add(neckAt).add(at.copy(toHead).applyQuaternion(qNape));
    const faceYaw = mix(34 * RAD + rest.yaw.at - licking * 0.1, turn.yaw.at, a);
    const facePitch = mix(-0.03 + rest.pitch.at - licking * (0.42 - 0.16 * sin(strokes - 0.6)), turn.pitch.at * 0.92, a);
    headFacing(faceYaw, facePitch, mix(0.05 + rest.roll.at, -0.05, a), qHead);
    // Eyes are quicker than the head, and arrive first.
    look.copy(eye).sub(headAt).normalize().applyQuaternion(qTurn.copy(qHead).invert());
    go(gaze.side, mix(want.side, clamp(look.z / max(0.25, look.x), -0.55, 0.55), wake.at), 11);
    go(gaze.up, mix(want.up, clamp(look.y / max(0.25, look.x), -0.35, 0.35), wake.at), 11);
    for (let i = 0; i < 2; i++) {
      seen.set(1, gaze.up.at, gaze.side.at).normalize();
      uniforms.uGaze.value[i].set(seen.dot(eyes[i].out), seen.dot(eyes[i].up), seen.dot(eyes[i].across)).normalize();
    }
    qHead.multiply(built);
    bone('head').quaternion.copy(qHead).premultiply(qNape.invert());

    const blinking = clock - blinkFrom;
    const shut = blinking < blinkLong ? sin((PI * blinking) / blinkLong) ** 0.7 : 0;
    const lids = mix(rest.lid.at * (1 - 0.5 * licking), 0.9, wake.at) * (1 - shut);
    uniforms.uLids.value[0] = uniforms.uLids.value[1] = lids;

    ears.forEach((ear, i) => {
      const { tall, ahead, s } = earFolds[i];
      go(ear.swivel, mix(-0.35, 0.28, wake.at) + (still ? 0 : ear.want) * (1 - 0.7 * wake.at), 15);
      go(ear.fold, mix(0.16, -0.06, wake.at), 8);
      bone(i ? 'earL' : 'earR').quaternion.setFromAxisAngle(tall, ear.swivel.at * s).premultiply(qTurn.setFromAxisAngle(ahead, ear.fold.at * s));
    });
    bone('tongue').position.copy(tongueAt).addScaledVector(tongueWay, 0.04 * lap);

    // The tail hangs and sways a little. Now and then a flick runs down it, strongest at the tip.
    for (let i = 1; i < 6; i++) {
      const k = i / 5;
      const sway = sin(clock * 0.7 - i * 0.5) * 0.02 * k;
      const flick = shiver(clock - flickFrom - i * 0.07, 6.2) * flickSize * (0.05 + 0.5 * k * k);
      bone(`tail${i}` as BoneName).quaternion.setFromEuler(euler.set(sway * 0.6 - max(0, flick) * 0.35, 0, sway + flick));
    }
    bone('arm').quaternion.setFromEuler(euler.set(0, 0, sin(clock * 0.43) * 0.012));
    bone('shin').quaternion.setFromEuler(euler.set(0, 0, sin(clock * 0.37 + 2) * 0.012));

    facing(faceYaw, facePitch, forward);
    bodies[1].x = headAt.x + forward.x * 0.07;
    bodies[1].y = headAt.y + forward.y * 0.07;
    bodies[1].z = headAt.z + forward.z * 0.07;
  }

  return {
    name: 'Jaguar',
    latin: 'Panthera onca',
    group,
    bodies,
    twigs: limb.twigs,
    /** It lifts its head and looks at you. */
    poke() {
      if (moving) until = clock + 5;
      else raised = !raised;
    },
    wear(coat) {
      cat.geometry.dispose();
      cat.geometry = coat;
    },
    step,
    dispose() {
      limb.geometry.dispose();
      wood.material.dispose();
      cat.geometry.dispose();
      fur.dispose();
      spots.dispose();
      grid.dispose();
      skeleton.dispose();
    },
  };
}

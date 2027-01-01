import { BufferAttribute, BufferGeometry, Color, Euler, Mesh, Quaternion, ShaderMaterial, Vector3 } from 'three';
import type { Kind, Planting } from '../foliage';
import { type Air, clamp, COMMON, createMould, createRandom, LIGHT, mix, type Part, type Random, smooth } from '../kit';
import { blade, ovalWithDrip, sheet, stem } from './fig';
import { oval, plane, swell as quilt, veined } from './leafwork';
import { carve, WATER } from './stream';

/** A smooth random field, the same on every visit. About -1 to 1. */
function swell(x: number, z: number, seed: number) {
  const value = (i: number, j: number) => {
    let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(seed, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (((h ^ (h >>> 16)) >>> 0) / 4294967295) * 2 - 1;
  };
  const [i, j] = [Math.floor(x), Math.floor(z)];
  const [u, v] = [smooth(0, 1, x - i), smooth(0, 1, z - j)];
  return mix(mix(value(i, j), value(i + 1, j), u), mix(value(i, j + 1), value(i + 1, j + 1), u), v);
}

/** How high the ground is at a place, in metres. Nearly level round the shaft, and in long swells further out, with a creek cut into it. */
export function floorAt(x: number, z: number) {
  const away = Math.hypot(x, z);
  const near = swell(x / 6.5 + 3.3, z / 6.5 - 1.7, 1) * 0.16 + swell(x / 2.9, z / 2.9, 2) * 0.055;
  const far = swell(x / 13 - 5.1, z / 13 + 2.4, 3) * 0.66;
  return carve(near + far * smooth(10, 24, away), x, z);
}
/** How much water stands over a place, in metres. Below 0 it's dry. */
export const waterAt = (x: number, z: number) => WATER - floorAt(x, z);

/** Something that stands or lies on the ground: leaves drift up against it, and it keeps the light off. Round, or as long as from here to `to`. */
export interface Thing {
  x: number;
  z: number;
  radius: number;
  to?: { x: number; z: number };
}
/** How far it is to the nearest of them, from its edge. */
function besides(things: readonly Thing[], x: number, z: number) {
  let near = 9;
  for (const t of things) {
    let [px, pz] = [t.x, t.z];
    if (t.to) {
      const [dx, dz] = [t.to.x - t.x, t.to.z - t.z];
      const k = clamp(((x - px) * dx + (z - pz) * dz) / (dx * dx + dz * dz));
      px += dx * k;
      pz += dz * k;
    }
    near = Math.min(near, Math.hypot(x - px, z - pz) - t.radius);
  }
  return Math.max(0, near);
}

const RADIUS = 60;

/** The forest floor. Its middle is the foot of the shaft, and it lies round y = 0. */
export function createGround(air: Air, things: readonly Thing[] = []): Part {
  const rich = air.quality === 'rich';
  const around = rich ? 288 : 80;
  const rings = rich ? 128 : 30;
  const position: number[] = [];
  /** How much light gets there, and how deep the leaves lie. */
  const own: number[] = [];
  const lay = (x: number, z: number) => {
    const away = Math.hypot(x, z);
    const off = away < 27 ? besides(things, x, z) : 9;
    let y = floorAt(x, z);
    const wet = y < WATER + 0.02;
    const drift = wet ? 0 : Math.exp(-off / 0.42) * (0.75 + 0.5 * swell(x * 1.3, z * 1.3, 7));
    if (rich && !wet) y += 0.13 * drift + away * 0.0006 * swell(x * 2.6, z * 2.6, 5) + 0.018 * swell(x * 3.1, z * 3.1, 6) - 0.006;
    position.push(x, y, z);
    own.push(1 - 0.62 * Math.exp(-off / 0.6), clamp(drift));
  };
  lay(0, 0);
  const index: number[] = [];
  for (let r = 1; r <= rings; r++) {
    // Rings half a metre apart near the middle, and four metres apart at the edge.
    const k = r / rings;
    const away = RADIUS * (rich ? 0.3 * k + 0.7 * Math.pow(k, 4.2) : 0.24 * k + 0.76 * Math.pow(k, 2.3));
    for (let s = 0; s < around; s++) {
      const turn = ((s + (r % 2) * 0.5) / around) * Math.PI * 2;
      const [x, z] = [Math.cos(turn) * away, Math.sin(turn) * away];
      lay(x, z);
      const here = 1 + (r - 1) * around + s;
      const next = 1 + (r - 1) * around + ((s + 1) % around);
      if (r === 1) index.push(0, next, here);
      else {
        // Every other ring is turned by half a step, so the long edges don't line up.
        const [a, b] = [here - around, next - around];
        if (r % 2) index.push(a, next - around, here, b, next, here);
        else index.push(a, next, here, a, b, next);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('own', new BufferAttribute(new Float32Array(own), 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();

  const material = new ShaderMaterial({
    uniforms: air.uniforms,
    defines: rich ? { RICH: 1 } : {},
    vertexShader: /* glsl */ `${COMMON}
attribute vec2 own;
varying vec2 vOwn;
varying vec3 vWorld, vNormalW;
void main() {
  vOwn = own;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormalW = mat3(modelMatrix) * normal;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: /* glsl */ `${COMMON}${LIGHT}
varying vec2 vOwn;
varying vec3 vWorld, vNormalW;
/** How far inside the edge of a leaf a spot is: broad below the middle, pointed, and bent along its length. */
float inLeaf(vec2 f, float reach, float wide, float bent) {
  float u = f.x / reach;
  return abs(u) > 1.0 ? -1.0 : wide * (1.0 - u * u) * (1.0 - 0.3 * u) - abs(f.y + bent * u * u);
}
/** One fallen leaf in each square of a turned grid. rgb is its colour, and a is how much of it covers this spot; ink darkens what lies under its edge. */
vec4 fallen(vec2 p, float turn, float size, float seed, float px, inout float ink, inout vec2 tilt) {
  float c = cos(turn), s = sin(turn);
  vec2 q = mat2(c, s, -s, c) * p / size + seed * 7.3;
  vec2 id = floor(q), f = fract(q) - 0.5;
  float r1 = hash(id + seed), r2 = hash(id * 1.7 + seed + 4.1), r3 = hash(id.yx * 1.3 + seed + 9.7);
  float a = r1 * 6.283;
  f -= (vec2(r2, r3) - 0.5) * 0.24;
  f = mat2(cos(a), sin(a), -sin(a), cos(a)) * f;
  float reach = mix(0.2, 0.42, r2 * r2 * 0.6 + r2 * 0.4), wide = reach * mix(0.28, 0.54, r3), bent = (fract(r1 * 7.0) - 0.5) * 0.2;
  // The edge is nibbled here and there.
  float nibble = noise(f * 17.0 + r1 * 60.0);
  float d = inLeaf(f, reach, wide, bent) - 0.03 * smoothstep(0.62, 0.9, nibble);
  // Its shadow falls to one side.
  float under = inLeaf(f + vec2(cos(a) * 0.045 + sin(a) * 0.03, cos(a) * 0.03 - sin(a) * 0.045), reach, wide, bent);
  float u = f.x / reach;
  f.y += bent * u * u;
  float soft = px / size + 0.012;
  float there = step(0.22, r3 * 0.6 + r1 * 0.5), here = smoothstep(-soft, soft, d) * there;
  ink = 1.0 - 0.4 * smoothstep(-0.05, 0.03, under) * (1.0 - here) * there;
  vec3 k = mix(vec3(0.60, 0.43, 0.29), vec3(0.72, 0.57, 0.34), smoothstep(0.35, 0.8, r2));
  k = mix(k, vec3(0.50, 0.37, 0.42), smoothstep(0.6, 0.7, r3) * 0.85);
  k = mix(k, vec3(0.70, 0.63, 0.52), smoothstep(0.84, 0.9, r1) * 0.8);
  float side = sign(f.y);
  float near = smoothstep(0.02, 0.004, px);
  k *= 1.0 + near * (side * 0.08 + 0.12 * smoothstep(0.02, 0.0, abs(f.y)) - 0.06 * smoothstep(0.3, 0.5, abs(fract((u - abs(f.y) / wide * 0.5) * 4.0) - 0.5)));
  k *= 0.76 + 0.34 * r1 + 0.2 * nibble;
  tilt = mix(tilt, vec2(cos(a + 1.57), sin(a + 1.57)) * side * 0.3, here);
  return vec4(k, here);
}
void main() {
  vec2 p = vWorld.xz;
  float px = length(fwidth(p));
  float broad = noise(p * 0.21 + 11.0), mid = noise(p * 0.83 - 5.0), fine = mix(noise(p * 4.7), 0.5, smoothstep(0.07, 0.24, px)), grain = mix(noise(p * 31.0), 0.5, smoothstep(0.01, 0.035, px));
  // Humus: brown, going to violet in the damp places.
  vec3 humus = mix(vec3(0.44, 0.33, 0.28), vec3(0.42, 0.33, 0.39), smoothstep(0.3, 0.75, broad * 0.6 + mid * 0.5));
  humus *= 0.72 + 0.28 * fine + 0.3 * grain;
  // Crumbs.
  humus = mix(humus, vec3(0.6, 0.5, 0.4), smoothstep(0.68, 0.8, noise(p * 74.0) * 0.8 + 0.2 * grain) * smoothstep(0.012, 0.004, px) * 0.45);
  vec3 base = humus;
  float ink = 1.0;
  vec2 tilt = vec2(0.0);
  // From far off, leaves are only a warmer, lighter patch.
  float seen = smoothstep(0.09, 0.03, px);
  vec3 many = mix(vec3(0.53, 0.41, 0.31), vec3(0.49, 0.39, 0.38), mid) * (0.86 + 0.28 * fine);
  float strewn = smoothstep(0.2, 0.55, mid * 0.55 + fine * 0.3 + (1.0 - broad) * 0.3 + vOwn.y * 0.4);
  // Close to the water the leaves have rotted to mud, and there are none on the bed.
  float over = vWorld.y - (${WATER.toFixed(3)}), damp = smoothstep(0.16, 0.02, over + (fine - 0.5) * 0.06);
  strewn *= 1.0 - 0.75 * damp;
  if (seen > 0.0) {
    vec3 near = base;
    vec4 l = fallen(p, 0.4, 0.3, 1.0, px, ink, tilt); near = mix(near, l.rgb * 0.72, l.a);
    l = fallen(p, 1.3, 0.22, 2.0, px, ink, tilt); near = mix(near * ink, l.rgb * 0.84, l.a * strewn); ink = 1.0;
    l = fallen(p, 2.5, 0.27, 3.0, px, ink, tilt); near = mix(near * ink, l.rgb * 0.95, l.a * strewn); ink = 1.0;
    l = fallen(p, 3.7, 0.19, 4.0, px, ink, tilt); near = mix(near * ink, l.rgb, l.a * strewn);
    base = mix(mix(base, many, strewn * 0.75), near, seen);
  } else base = mix(base, many, strewn * 0.75);
  // The light down here is green and weak, so the browns are mixed warm and pale.
  base *= vec3(1.64, 1.36, 1.4);
  // Moss, in soft cushions.
  float cushion = smoothstep(0.55, 0.72, noise(p * 0.47 + 31.0) * 0.72 + fine * 0.22 + 0.1 * grain);
  // It likes the foot of a tree and the edge of the water.
  cushion = max(cushion, smoothstep(0.5, 0.7, fine * 0.5 + mid * 0.3 + 0.35 * smoothstep(0.3, 0.05, abs(over - 0.1)) + 0.25 * (1.0 - vOwn.x)) * 0.9) * smoothstep(0.0, 0.05, over);
  vec3 moss = mix(vec3(0.42, 0.5, 0.33), vec3(0.74, 0.76, 0.42), smoothstep(0.25, 0.85, fine * 0.6 + grain * 0.45));
  #ifdef RICH
    // Each cushion is made of small tufts, lit on one side.
    float tuft = mix(noise(p * 62.0), 0.5, smoothstep(0.006, 0.02, px)), lit_ = mix(noise(p * 62.0 + vec2(0.35, 0.2)), 0.5, smoothstep(0.006, 0.02, px));
    moss *= 0.74 + 0.5 * tuft + 0.5 * (tuft - lit_);
  #endif
  base = mix(base, moss, cushion * 0.85);
  // Wet mud is dark, and so is the bed, where pale leaves have sunk.
  base *= mix(vec3(1.0), vec3(0.56, 0.52, 0.5), damp * (1.0 - 0.5 * cushion));
  vec3 n = normalize(normalize(vNormalW) + vec3(tilt.x, 0.0, tilt.y) * seen * (1.0 - cushion) + vec3(fine - 0.5, 0.0, mid - 0.5) * 0.35);
  float shade = clamp(0.55 + 0.35 * mid + 0.2 * (fine - 0.5), 0.0, 1.0) * vOwn.x;
  // The steps in the mist follow the lie of the land, not a pair of compasses.
  float mist = mistFor(vWorld + vec3(broad - 0.5, 0.0, mid - 0.5) * 7.0, vWorld);
  // The ground is gone in mist before it ends.
  mist = max(mist, smoothstep(${(RADIUS * 0.6).toFixed(1)}, ${(RADIUS * 0.96).toFixed(1)}, length(p)));
  vec3 colour = lit(base, base, n, shade, 0.0, vWorld);
  // Mud shines where it's wettest.
  vec3 look = normalize(vWorld - uEye);
  colour = mix(colour, byHeight(uMist, 12.0), smoothstep(0.06, 0.0, abs(over - 0.02)) * pow(1.0 - clamp(-look.y, 0.0, 1.0), 2.0) * 0.4 * (1.0 - cushion) * smoothstep(0.3, 0.7, mid));
  gl_FragColor = air(colour, mist, vWorld);
}`,
  });
  const mesh = new Mesh(geometry, material);
  return {
    group: mesh,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

const DEAD = ['#94704f', '#b3905a', '#7d6164', '#a98f72', '#866048', '#bf9c58', '#876a6d', '#94765a', '#73585f', '#a97e56'].map((c) => new Color(c));

/** The same patch for a good graphics card: more leaves, of three kinds, each rolled up and cracked in its own way. */
function fineLitter() {
  const m = createMould();
  const random = createRandom(19);
  const many = 11;
  for (let i = 0; i < many; i++) {
    const round = i * 2.4 + random.between(-0.4, 0.4);
    const away = 0.38 * Math.sqrt((i + 0.25) / many) + random.between(-0.03, 0.03);
    const heading = random() * Math.PI * 2;
    const sort = i % 3;
    const long = [random.between(0.17, 0.26), random.between(0.22, 0.34), random.between(0.1, 0.15)][sort];
    const wide = long * [random.between(0.26, 0.33), random.between(0.13, 0.17), random.between(0.36, 0.42)][sort];
    const over = random() < 0.34;
    const tone = DEAD[i % DEAD.length].clone().multiplyScalar(random.between(0.9, 1.12));
    const along = new Vector3(Math.cos(heading), random.between(-0.05, 0.16), Math.sin(heading));
    const middle = new Vector3(Math.cos(round) * away, 0.006 + 0.004 * i, Math.sin(round) * away);
    const foot = middle.clone().addScaledVector(along, -long / 2);
    const [curl, bow, lean, wrinkle] = [random.between(0.1, 0.42), random.between(0.1, 0.5), random.between(-0.25, 0.25), random.between(0, 6)];
    const face = new Vector3(lean * Math.sin(heading), 1, -lean * Math.cos(heading));
    const put = plane(foot, along, face, { long, droop: -bow, curl });
    const shape = oval({ long, wide, full: sort === 2 ? 0.55 : 0.45, tip: sort === 1 ? 0.3 : 0.18 });
    const top = over ? wide * (0.45 + curl) + long * bow * 0.25 : 0;
    const place = (x: number, y: number, h: number) => {
      const p = put(x, y, h);
      // One that lies face down is a little roof.
      if (over) p.y = middle.y + Math.max(0, top - Math.max(0, p.y - middle.y));
      p.y = Math.max(0.002, p.y);
      return p;
    };
    veined(m, {
      ...shape, veins: 5, rows: 1, across: [0, 0.25, 0.65, 1], sweep: 0.2, place,
      lift: (u, s, side, x) => 0.1 * x + 0.02 * long * quilt(u * 5) * smooth(0, 0.2, s) * smooth(1, 0.7, s) + 0.032 * long * s * s * Math.sin(u * 13 + side * 2 + wrinkle),
      own: (_, s, side, __, y) => [clamp(y / long), side * s, 0, clamp(0.44 + 0.34 * s + 0.018 * i - (over ? 0.1 : 0))],
      paint: tone,
    });
    // Its stalk.
    if (over) continue;
    const end = foot.clone().addScaledVector(along, -long * 0.16).setY(0.004);
    const from = place(0, 0.004, 0);
    stem(m, (t) => from.clone().lerp(end, t), () => 0.0016, 1, 3, () => [0.5, 0, 0, 0.6], () => tone);
  }
  return m.build();
}

/** A loose patch of dead leaves, 0.8 m across. They lie on y = 0 and look up along +y. */
export const LITTER: Kind = {
  geometry(level) {
    if (!level) return fineLitter();
    const detail = (level - 1) as 0 | 1 | 2;
    const m = createMould();
    const random = createRandom(19);
    for (let i = 0; i < 10; i++) {
      const round = i * 2.4 + random.between(-0.4, 0.4);
      const away = 0.3 * Math.sqrt((i + 0.25) / 10) + random.between(-0.03, 0.03);
      const heading = random() * Math.PI * 2;
      const long = random.between(0.19, 0.31);
      const wide = long * random.between(0.24, 0.34);
      // Dry leaves roll in along their length, and their ends lift.
      const roll = random.between(0.6, 1.7);
      const [foot, tip] = [random.between(0.04, 0.22), random.between(0.1, 0.42)];
      const sway = random.between(-0.25, 0.25);
      const over = random() < 0.3;
      const tone = DEAD[i].clone().multiplyScalar(random.between(0.94, 1.1));
      const lift = 0.004 + 0.0055 * i;
      const lean = random.between(-0.1, 0.1);
      if (detail === 2 && i === 0) continue;
      const along = new Vector3(Math.cos(heading), 0, Math.sin(heading));
      const side = new Vector3(Math.sin(heading), 0, -Math.cos(heading)).multiplyScalar(-1);
      const middle = new Vector3(Math.cos(round) * away, lift, Math.sin(round) * away);
      const outline = ovalWithDrip(0.2, 0.92, 0.84);
      const at = (t: number, s: number) => {
        const w = detail === 2 ? (t > 0 && t < 1 ? wide * 1.05 : 0) : outline(t) * wide;
        const bend = (Math.abs(s) * roll * (1 + 0.25 * Math.sin(t * 9 + i))) / 1.2;
        const across = bend > 0.05 ? Math.sin(bend) / bend : 1;
        let up = w * Math.abs(s) * (bend > 0.05 ? (1 - Math.cos(bend)) / bend : 0) * 1.3;
        const ends = (t - 0.45) * 2;
        up += long * (ends > 0 ? tip : foot) * ends * ends * 0.7;
        // Some lie face down, arched over like a little roof.
        if (over) up = wide * 0.75 + long * 0.12 - up * 0.9;
        return middle
          .clone()
          .addScaledVector(along, (t - 0.5) * long)
          .addScaledVector(side, s * w * across + sway * long * (t - 0.5) * (t - 0.5))
          .add(new Vector3(0, Math.max(0, up) + s * w * lean, 0));
      };
      sheet(
        m,
        [[0, 0.08, 0.22, 0.42, 0.62, 0.8, 0.91, 1], [0, 0.18, 0.5, 0.82, 1], [0, 0.45, 1]][detail],
        [[-1, -0.55, 0, 0.55, 1], [-1, 0, 1], [-1, 0, 1]][detail],
        at,
        (t, s) => [t, s, 0, clamp(0.5 + 0.35 * Math.abs(s) + 0.03 * i - (over ? 0.1 : 0))],
        () => tone,
      );
    }
    return m.build();
  },
  colours: { lit: '#ffffff', shade: '#8f7f90', through: '#ffd9a0' },
  coloured: true,
  leafy: 0.4,
  paint: /* glsl */ `
  float y = abs(vA.y);
  float rib = smoothstep(0.1, 0.03, y) * smoothstep(1.0, 0.8, vA.x);
  float k = (vA.x - y * 0.26) * 9.0;
  float soft = clamp(fwidth(k) * 1.5, 0.0, 1.0);
  vein = smoothstep(0.16 + soft, 0.04, abs(fract(k) - 0.5)) * (1.0 - soft);
  float blotch = noise(vLocal.xz * 46.0), speck = noise(vLocal.zx * 170.0);
  // The light down here is green, and would turn them olive.
  base *= vec3(1.85, 1.46, 1.5) * (0.84 + 0.32 * blotch);
  base = mix(base, base * vec3(0.66, 0.58, 0.68), smoothstep(0.58, 0.78, blotch * 0.65 + speck * 0.4) * 0.7);
  base = mix(base, base * vec3(1.3, 1.24, 1.12), rib * 0.6 + vein * 0.2);
  base = mix(base, base * vec3(0.72, 0.66, 0.68), smoothstep(0.86, 1.0, y + 0.1 * speck) * 0.6);
  if (!gl_FrontFacing) base = mix(base, vec3(0.6, 0.53, 0.47) * (0.5 + 0.5 * shade), 0.35);
  vein = max(vein * 0.6, rib);
  wax = 0.3 * step(0.6, fract(vVary.z * 13.0 + vColor.r * 7.0));
  // Here and there only a net of veins is left.
  gone = eaten(vLocal.xz, y, 1.0 + step(0.7, fract(vColor.g * 31.0)));`,
  bitten: true,
};

/** A tree that has only just begun: a thin stem, as high as a knee, with six big soft leaves in pairs. */
export const SEEDLING: Kind = {
  geometry(level) {
    const detail = Math.max(0, level - 1) as 0 | 1 | 2;
    const m = createMould();
    const random = createRandom(8);
    const path = (t: number) => new Vector3(0.016 * Math.sin(t * 5), 0.36 * t, 0.03 * t * t);
    const brown = new Color(0, 0.5, 0);
    const held = (t: number): [number, number, number, number] => [0, 0, 0.35 * t, 0.25 + 0.4 * t];
    const sides = [6, 3, 0][detail];
    if (sides) stem(m, path, (t) => mix(0.0062, 0.003, t) * (level ? 1 : 1 + 0.35 * Math.max(0, Math.cos(t * 24)) ** 8), level ? [6, 2, 0][detail] : 18, sides, held, () => brown);
    else sheet(m, [0, 1], [-1, 1], (t, s) => path(t).add(new Vector3(s * 0.005, 0, 0)), held, () => brown);
    const pairs = [
      { t: 0.5, turn: 0.35, long: 0.25, rise: 0.4 },
      { t: 0.77, turn: 1.85, long: 0.29, rise: 0.5 },
      { t: 1, turn: 0.1, long: 0.2, rise: 0.95 },
    ];
    pairs.forEach(({ t, turn, long: full, rise }, which) => {
      for (const half of [0, 1]) {
        const yaw = turn + half * Math.PI + random.between(-0.2, 0.2);
        const out = new Vector3(Math.cos(yaw), 0, Math.sin(yaw));
        const climb = rise + random.between(-0.12, 0.12);
        const along = out.clone().multiplyScalar(Math.cos(climb)).add(new Vector3(0, Math.sin(climb), 0));
        const face = new Vector3(0, 1, 0).addScaledVector(out, -0.3).add(new Vector3(random.between(-0.2, 0.2), 0, random.between(-0.2, 0.2)));
        const long = full * random.between(0.9, 1.08);
        const from = path(t);
        const stalk = long * 0.14;
        const foot = from.clone().addScaledVector(along, stalk);
        const paint = new Color(1, which / 2, random());
        if (!level) {
          stem(m, (k) => from.clone().lerp(foot, k), () => 0.0024, 2, 5, () => [0, 0, 0.35 * t, 0.5], () => brown);
          const wave = random.between(0, 6);
          veined(m, {
            ...oval({ long, wide: long * 0.29, full: 0.5, tip: 0.2 }), veins: 8, rows: 2, across: [0, 0.14, 0.42, 0.75, 1], sweep: 0.18,
            place: plane(foot, along, face, { long, droop: mix(0.95, 0.5, which / 2), curl: 0.03 }),
            lift: (u, s, side, x, y) => 0.32 * x - (0.9 * x * x) / long + 0.028 * long * (quilt((y / long - s * (0.3 - 0.12 * s)) * 9 + 9) - 0.3) * smooth(0, 0.16, s) * smooth(1, 0.75, s) + 0.02 * long * s * Math.sin(u * 14 + side + wave),
            own: (u, s, side, _, y) => [clamp(y / long), side * s, 0.35 * t + 0.6 * Math.pow(u, 1.2), clamp(0.4 + 0.3 * u + 0.2 * s + 0.1 * which)],
            paint,
          });
          continue;
        }
        if (detail < 2) {
          const go = (k: number) => from.clone().lerp(foot, k);
          stem(m, go, () => 0.0026, 1, 3, () => [0, 0, 0.35 * t, 0.5], () => brown);
        }
        blade(m, {
          from: detail === 2 ? from : foot,
          along,
          face,
          long: detail === 2 ? long + stalk : long,
          wide: long * 0.3,
          outline: detail === 2 ? (u) => (u > 0 && u < 1 ? 1 : 0) : ovalWithDrip(0.19, 0.8, 0.8),
          rows: [[0, 0.07, 0.18, 0.32, 0.47, 0.62, 0.74, 0.84, 0.92, 1], [0, 0.17, 0.45, 0.78, 1], [0, 0.5, 1]][detail],
          across: detail === 0 ? [-1, -0.5, 0, 0.5, 1] : [-1, 0, 1],
          fold: 0.3,
          droop: mix(0.62, 0.34, which / 2) + random.between(-0.06, 0.06),
          wave: detail ? 0 : 0.07,
          own: (u, s) => [u, s, 0.35 * t + 0.6 * Math.pow(u, 1.2), clamp(0.42 + 0.3 * u + 0.16 * Math.abs(s) + 0.1 * which)],
          paint: () => paint,
        });
      }
    });
    return m.build();
  },
  colours: { lit: '#82a860', shade: '#3b6654', through: '#bddc58' },
  paint: /* glsl */ `
  float y = abs(vA.y), leaf = step(0.5, vColor.r);
  float rib = smoothstep(0.07, 0.02, y) * smoothstep(1.0, 0.75, vA.x);
  float k = (vA.x - y * (0.3 - 0.12 * y)) * 9.0;
  float soft = clamp(fwidth(k) * 1.5, 0.0, 1.0);
  float line = abs(fract(k) - 0.5);
  vein = smoothstep(0.09 + soft, 0.03, line) * smoothstep(1.0, 0.8, y) * (1.0 - soft);
  // The leaf swells between its veins, as soft leaves do.
  float quilt = (1.0 - 2.0 * line) * (1.0 - soft);
  float patchy = noise(vLocal.xz * 30.0 + vColor.b * 20.0);
  vec3 green = base * (0.9 + 0.18 * patchy) * (1.06 - 0.2 * quilt);
  green = mix(green, vec3(0.72, 0.66, 0.38) * (0.5 + 0.5 * shade), smoothstep(0.6, 1.0, vColor.g) * 0.42);
  green = mix(green, vec3(0.72, 0.82, 0.52) * (0.5 + 0.5 * shade), rib * 0.7 + vein * 0.34);
  if (!gl_FrontFacing) green = mix(green, vec3(0.56, 0.68, 0.5) * (0.5 + 0.5 * shade), 0.4);
  base = mix(vec3(1.1, 0.84, 0.64) * (0.7 + 0.3 * shade), green * 1.25, leaf);
  through = mix(through, vec3(0.58, 0.7, 0.25), rib * 0.6 + vein * 0.5) * (0.9 + 0.2 * patchy);
  vein = max(vein, rib) * leaf;
  wax = 0.7 * leaf;
  gone = eaten(vLocal.xz + vColor.b, y, 1.0 - vColor.g) * leaf;
  leafy *= leaf;`,
  bitten: true,
};

/**
 * A few pleated parachute mushrooms (Marasmius) on one bit of dead wood: thin dark stems and thin pale caps that let the light through.
 * About 0.15 m high. A hue below 0 makes them rose-violet, and above 0 rust-orange.
 * a.x runs from the middle of a cap to its rim, a.y is which side of a pleat, and color says what it is: r for a cap, g for its gills.
 */
export const MUSHROOM: Kind = {
  geometry(level) {
    const detail = Math.max(0, level - 1) as 0 | 1 | 2;
    const m = createMould();
    const random = createRandom(23);
    const all = [
      { x: 0, z: 0, high: 0.125, cap: 0.034, lean: 0.12, yaw: 0.4 },
      { x: 0.03, z: 0.014, high: 0.095, cap: 0.028, lean: 0.34, yaw: 1.3 },
      { x: -0.026, z: 0.016, high: 0.074, cap: 0.025, lean: 0.38, yaw: 5.2 },
      { x: 0.006, z: 0.034, high: 0.05, cap: 0.018, lean: 0.36, yaw: 0.1 },
      { x: -0.012, z: -0.026, high: 0.1, cap: 0.021, lean: 0.3, yaw: 3.6 },
    ].slice(0, [5, 5, 4][detail]);
    for (const { x, z, high, cap, lean, yaw } of all) {
      const over = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      const path = (t: number) => new Vector3(x, high * t, z).addScaledVector(over, high * lean * t * (1.35 - 0.6 * t));
      const wood = new Color(0, 0, random());
      const held = (t: number): [number, number, number, number] => [t, 0, 0.1 * t, 0.3 + 0.5 * t];
      if (detail < 2) stem(m, path, () => 0.0015, [3, 1][detail], 3, held, () => wood);
      else sheet(m, [0, 1], [-1, 1], (t, s) => path(t).add(new Vector3(s * 0.0018, 0, 0)), held, () => wood);

      const pleats = [cap > 0.027 ? 10 : 7, 7, 5][detail];
      const up = path(1).sub(path(0.9)).normalize();
      const u = new Vector3().crossVectors(up, new Vector3(0, 0, 1)).normalize();
      const v = new Vector3().crossVectors(u, up);
      const top = path(1);
      const tone = random();
      const young = smooth(0.03, 0.018, cap);
      // Across the cap from its dimple to the rim: how far out, and how far down.
      const rings = [
        [[0.48, 0.09], [0.84, 0.35], [1, 0.62]],
        [[0.5, 0.06], [1, 0.58]],
        [[1, 0.5]],
      ][detail];
      const steps = pleats * (detail ? 1 : 2);
      const middle = top.clone().addScaledVector(up, cap * (detail === 2 ? 0.16 : 0.02));
      const layer = (inside: boolean) => {
        const sink = inside ? 0.0012 : 0;
        const paint = new Color(inside ? 0.0 : 1, inside ? 1 : 0, tone);
        const n = inside ? up.clone().negate() : up;
        const hub = middle.clone().addScaledVector(up, -sink);
        const first = m.corner([hub.x, hub.y, hub.z], [n.x, n.y, n.z], paint, [0, 0, 0.1, inside ? 0.35 : 0.8]);
        const used = inside ? [rings[rings.length - 1]] : rings;
        used.forEach(([out, down], r) => {
          for (let s = 0; s < steps; s++) {
            const turn = (s / steps) * Math.PI * 2;
            const ridge = detail ? 0 : s % 2 ? -1 : 1;
            const far = cap * out * (1 + ridge * 0.035 * out) * (1 - 0.12 * young);
            const low = cap * (down * (1 + 0.5 * young) + ridge * -0.05 * out);
            const dir = new Vector3().addScaledVector(u, Math.cos(turn)).addScaledVector(v, Math.sin(turn));
            const p = top.clone().addScaledVector(dir, far).addScaledVector(up, -low - sink);
            const slope = 0.25 + 0.95 * out * out;
            const face = up.clone().addScaledVector(dir, inside ? -0.4 : slope).multiplyScalar(inside ? -1 : 1);
            if (inside) face.addScaledVector(dir, -0.5);
            face.normalize();
            m.corner([p.x, p.y, p.z], [face.x, face.y, face.z], paint, [out, ridge, 0.1, inside ? 0.55 : clamp(0.62 + 0.3 * out + ridge * 0.14 * out)]);
            const [a, b] = [s, (s + 1) % steps];
            const row = first + 1 + r * steps;
            const quad = r ? [row - steps + a, row + a, row + b, row - steps + b] : [first, row + a, row + b];
            m.face(...(inside ? quad.reverse() : quad));
          }
        });
      };
      layer(false);
      if (detail < 2) layer(true);
    }
    return m.build();
  },
  colours: { lit: '#f0dcb4', shade: '#b08f7c', through: '#ffdf9e' },
  leafy: 0.9,
  paint: /* glsl */ `
  float cap = vColor.r, gills = vColor.g;
  vec3 kind = vVary.x > 0.0 ? mix(vec3(1.0), vec3(1.0, 0.68, 0.4), vVary.x) : mix(vec3(1.0), vec3(0.93, 0.62, 0.72), -vVary.x);
  base *= kind;
  through *= mix(vec3(1.0), kind, 0.8);
  // Darker in the dimple and along the furrows, palest at the rim.
  float furrow = 0.5 - 0.5 * vA.y;
  base = mix(base, base * vec3(0.74, 0.58, 0.48), cap * smoothstep(0.34, 0.0, vA.x) * 0.8);
  base = mix(base, base * vec3(0.8, 0.7, 0.62), cap * furrow * smoothstep(0.1, 0.5, vA.x) * 0.6);
  through *= 1.0 - 0.3 * cap * furrow;
  base = mix(base, vec3(0.97, 0.92, 0.8) * (0.55 + 0.45 * shade), cap * smoothstep(0.86, 1.0, vA.x) * 0.5);
  base = mix(base, mix(vec3(0.9, 0.82, 0.68), kind, 0.2) * (0.72 + 0.28 * abs(vA.y)) * (0.6 + 0.4 * shade), gills);
  float stalk = 1.0 - max(cap, gills);
  base = mix(base, mix(vec3(0.5, 0.34, 0.3), vec3(0.86, 0.7, 0.54), smoothstep(0.3, 1.0, vA.x)) * (0.55 + 0.45 * shade), stalk);
  leafy *= 1.0 - 0.8 * stalk;
  // So thin that they seem to hold the little light there is.
  base *= vec3(1.75, 1.5, 1.5);
  through *= 1.5;`,
};

/**
 * A root that runs along the top of the ground, 3.5 m long. It starts thick at the origin and runs along +z, wandering, with +y up.
 * Only the half above ground is there, with a skirt that goes 0.1 m below.
 */
export const ROOT: Kind = {
  geometry(level) {
    const detail = Math.max(0, level - 1) as 0 | 1 | 2;
    const m = createMould();
    const wander = (z: number) => 0.13 * Math.sin(z * 1.9 + 0.4) + 0.05 * Math.sin(z * 4.3 + 1.2) - 0.1;
    const main = (t: number) => new Vector3(wander(t * 3.5) * smooth(0, 0.16, t), 0, t * 3.5);
    const limbs = [
      { path: main, thick: (t: number) => mix(0.15, 0.016, Math.pow(t, 0.72)), high: (t: number) => mix(0.24, 0.022, Math.pow(t, 0.55)), rows: level ? [20, 11, 6][detail] : 46 },
      {
        path: (t: number) => main(0.3).add(new Vector3(0.8 * t + 0.08 * Math.sin(t * 6), 0, 1.05 * t + 0.07 * Math.sin(t * 5))),
        thick: (t: number) => mix(0.068, 0.012, t),
        high: (t: number) => mix(0.085, 0.016, t),
        rows: level ? [9, 5, 2][detail] : 22,
      },
      {
        path: (t: number) => main(0.56).add(new Vector3(-0.55 * t - 0.05 * Math.sin(t * 5), 0, 0.72 * t)),
        thick: (t: number) => mix(0.045, 0.009, t),
        high: (t: number) => mix(0.05, 0.012, t),
        rows: level ? [6, 3, 0][detail] : 15,
      },
      ...(level ? [] : [
        { path: (t: number) => main(0.16).add(new Vector3(-0.5 * t - 0.06 * Math.sin(t * 7), 0, 0.5 * t + 0.05 * Math.sin(t * 9))), thick: (t: number) => mix(0.05, 0.008, t), high: (t: number) => mix(0.06, 0.01, t), rows: 14 },
        { path: (t: number) => main(0.44).add(new Vector3(0.36 * t + 0.05 * Math.sin(t * 8), 0, 0.34 * t)), thick: (t: number) => mix(0.03, 0.006, t), high: (t: number) => mix(0.034, 0.008, t), rows: 11 },
        { path: (t: number) => main(0.74).add(new Vector3(0.3 * t, 0, 0.42 * t + 0.03 * Math.sin(t * 9))), thick: (t: number) => mix(0.024, 0.005, t), high: (t: number) => mix(0.026, 0.007, t), rows: 10 },
      ]),
    ];
    const around = !level ? [-1.35, -1.1, -0.85, -0.6, -0.36, -0.12, 0.12, 0.36, 0.6, 0.85, 1.1, 1.35] : [[-1.35, -0.95, -0.55, -0.2, 0.2, 0.55, 0.95, 1.35], [-1.3, -0.65, 0, 0.65, 1.3], [-1.2, 0, 1.2]][detail];
    limbs.forEach(({ path, thick, high, rows }, which) => {
      if (!rows) return;
      const at = (t: number, s: number) => {
        const p = path(t);
        const heading = path(Math.min(1, t + 0.01)).sub(path(Math.max(0, t - 0.01))).normalize();
        const side = new Vector3(-heading.z, 0, heading.x);
        const a = s * (Math.PI / 2);
        // Lumps and flutes, which run along it.
        const lump = 1 + 0.12 * Math.sin(t * 23 + which * 2 + s) + 0.07 * Math.sin(s * 7 + t * 6) + (level ? 0 : 0.06 * Math.sin(s * 13 - t * 11) + 0.05 * Math.sin(t * 61 + s * 3));
        // It dips and rises, and goes under at its end.
        const sunk = (0.012 + 0.03 * smooth(0.5, 1, t)) * Math.sin(t * 15 + which) * smooth(1, 0.9, t) - 0.045 * smooth(0.8, 1, t);
        const up = Math.cos(a) * high(t) * lump + sunk;
        return p.addScaledVector(side, Math.sin(Math.max(-1.45, Math.min(1.45, a))) * thick(t) * lump * (1 + 0.35 * Math.abs(s) * smooth(0.7, 1.2, Math.abs(s)))).add(new Vector3(0, Math.abs(s) > 1.15 ? Math.min(-0.1, up) : up, 0));
      };
      sheet(
        m,
        Array.from({ length: rows + 1 }, (_, i) => i / rows),
        around,
        at,
        (t, s) => [t, clamp(s, -1, 1), 0, clamp(0.95 - 0.55 * s * s + (which ? -0.08 : 0))],
        (t) => new Color(high(t) / 0.24, which / 2, 0),
      );
    });
    return m.build();
  },
  colours: { lit: '#a38c74', shade: '#5c4a50', through: '#a38c74' },
  leafy: 0,
  paint: /* glsl */ `
  float run = vLocal.z * 3.0 + vLocal.x * 2.0;
  float grain = noise(vec2(vA.y * 9.0 + 3.0, run * 1.6)) * 0.6 + noise(vec2(vA.y * 26.0, run * 4.0)) * 0.4;
  base *= vec3(1.4, 1.26, 1.3) * (0.74 + 0.5 * grain);
  base = mix(base, vec3(0.62, 0.48, 0.56) * (0.5 + 0.5 * shade), smoothstep(0.5, 0.8, noise(vec2(run * 0.9, vA.y * 2.0 + 8.0))) * 0.55);
  // Pale lichen here and there, and moss where the rain stays.
  base = mix(base, vec3(0.68, 0.68, 0.57), smoothstep(0.7, 0.78, noise(vec2(run * 2.3 + 5.0, vA.y * 3.2))) * 0.5);
  float tuft = noise(vWorld.xz * 31.0);
  float moss = smoothstep(0.42, 0.66, noise(vWorld.xz * 2.6) * 0.55 + n.y * 0.42 + (tuft - 0.5) * 0.3 - 0.08);
  base = mix(base, mix(vec3(0.42, 0.5, 0.33), vec3(0.74, 0.76, 0.42), tuft) * (0.55 + 0.45 * shade), moss * 0.88);
  n = normalize(n + vec3(grain - 0.5, 0.0, tuft - 0.5) * 0.5);`,
};

/** Lays something on the ground at a place: litter, a seedling, mushrooms or a root. `follow` is how closely it leans with the slope. */
export function lay(
  random: Random,
  { x, z, size = 1, yaw = random() * Math.PI * 2, follow = 1, hue = random.between(-0.12, 0.35), value = random.between(0.86, 1.12) }: { x: number; z: number; size?: number; yaw?: number; follow?: number; hue?: number; value?: number },
): Planting {
  const e = 0.35 * size;
  const up = new Vector3((floorAt(x - e, z) - floorAt(x + e, z)) / (2 * e), 1, (floorAt(x, z - e) - floorAt(x, z + e)) / (2 * e)).normalize();
  const turn = new Quaternion().slerp(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), up), follow).multiply(new Quaternion().setFromEuler(new Euler(0, yaw, 0)));
  return { at: [x, floorAt(x, z), z], turn, size, hue, value };
}

/** A root on the ground, from a trunk outwards: `yaw` 0 runs along +z. It leans with the ground from one end to the other. */
export function layRoot(random: Random, { x, z, yaw, size = 1, hue = 0, value = 1 }: { x: number; z: number; yaw: number; size?: number; hue?: number; value?: number }): Planting {
  const long = 3 * size;
  const [from, to] = [floorAt(x, z), floorAt(x + Math.sin(yaw) * long, z + Math.cos(yaw) * long)];
  return {
    at: [x, from, z],
    turn: new Quaternion().setFromEuler(new Euler(-Math.atan2(to - from, long), yaw, 0, 'YXZ')),
    size,
    hue: clamp(hue + random.between(-0.15, 0.15), -1, 1),
    value: clamp(value * random.between(0.9, 1.1), 0.7, 1.3),
  };
}

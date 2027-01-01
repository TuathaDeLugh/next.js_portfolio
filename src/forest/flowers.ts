import { AdditiveBlending, type BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, Sphere, Vector3 } from 'three';
import { type Air, COMMON, createMould, createRandom, LIGHT, type Part } from './kit';
import { type Ease, settle } from './pods';

/** Flowers of the Amazon moonflower, Selenicereus wittii: a cactus of the flooded forest that blooms for one night. */
export interface Flowers extends Part {
  /** `at` is the middle of the open flower. Its stem climbs down behind it. It can be called on every frame. */
  place(which: number, at: Vector3, size: number): void;
  /** 0 is a bud and 1 is in full bloom. It eases there. */
  open(which: number, amount: number): void;
  /** Where its middle is. Only for reading. */
  at(which: number): Vector3;
}

/** What a corner belongs to. */
const KIND = { stem: 0, petal: 1, stamen: 2, style: 3, star: 4, tube: 5 } as const;

/** Where the tube of the flower grows out of the stem, seen from the middle of the flower. */
const ROOT = [0.02, -0.66, -0.44] as const;

/** From the outside in: how many petals, how long, how wide at their widest. */
const WHORLS = [
  { count: 11, long: 0.53, half: 0.026 },
  { count: 10, long: 0.51, half: 0.039 },
  { count: 9, long: 0.45, half: 0.043 },
] as const;

/**
 * One flower with its stem. Only the stem has real places. Everything else is rolled out in the shader, from
 * position = (angle round the flower, length, half width) and normal = (whorl, chance, 0).
 * `a` is how far along, how far across, what it is, and for the stem how much it's in the open.
 */
function flowerShape() {
  const m = createMould();
  const random = createRandom(23);

  /** One flat joint of the stem, like a leaf with a thick middle and blunt teeth along its edges. */
  const joint = (from: Vector3, way: Vector3, face: Vector3, long: number, half: number, bow: number) => {
    const first = m.corners;
    const side = new Vector3().crossVectors(way, face).normalize();
    const out = new Vector3().crossVectors(side, way).normalize();
    const rows = 11;
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      const wide = half * (0.16 + 0.84 * Math.sin(Math.PI * Math.min(1, t * 0.94 + 0.03)) ** 0.55) * (j % 2 ? 1.06 : 0.9);
      for (const v of [-1, 0, 1]) {
        const p = from.clone().addScaledVector(way, long * t).addScaledVector(out, bow * Math.sin(Math.PI * t) + (v ? 0 : half * 0.22)).addScaledVector(side, v * wide);
        const n = out.clone().addScaledVector(side, v * 0.5).addScaledVector(way, -bow * 2 * Math.cos(Math.PI * t)).normalize();
        m.corner([p.x, p.y, p.z], [n.x, n.y, n.z], '#ffffff', [t, v, KIND.stem, random()]);
      }
      if (j) for (const o of [0, 1]) m.face(...[0, 1, 4, 3].map((k) => first + (j - 1) * 3 + o + k));
    }
    return from.clone().addScaledVector(way, long * 0.985);
  };
  const way = (x: number, y: number, z: number) => new Vector3(x, y, z).normalize();
  // The climbing stem, joint after joint, down out of sight.
  let at = new Vector3(-0.1, -0.3, -0.5);
  const ways = [way(0.16, -1, 0.05), way(-0.2, -1, -0.1), way(0.14, -1, 0.1), way(-0.1, -1, 0), way(0.1, -1, 0)];
  const waists = ways.map((w, i) => (at = joint(at, w, way([0.25, -0.35, 0.3, -0.2, 0.3][i], 0, 1), [0.56, 0.5, 0.54, 0.5, 0.56][i], [0.062, 0.07, 0.066, 0.072, 0.068][i], i % 2 ? 0.03 : -0.02)));
  // Side joints, which lean out like leaves.
  joint(waists[0], way(0.52, 0.8, 0.25), way(-0.2, 0.2, 1), 0.42, 0.058, 0.06);
  joint(waists[1], way(-0.66, 0.62, 0.3), way(0.3, 0.2, 1), 0.5, 0.062, 0.07);
  joint(waists[2], way(0.74, 0.36, 0.2), way(-0.3, 0.3, 1), 0.38, 0.06, 0.06);

  const ribbon = (kind: number, rows: readonly number[], turn: number, long: number, half: number, whorl: number, chance: number, shape: (u: number) => number) => {
    const first = m.corners;
    const across = kind === KIND.petal ? [-1, 0, 1] : [-1, 1];
    const n = across.length;
    rows.forEach((u, j) => {
      for (const v of across) m.corner([turn, long, half * shape(u)], [whorl, chance, 0], '#ffffff', [u, v, kind, 0]);
      if (j) for (let o = 0; o < n - 1; o++) m.face(...[0, 1, n + 1, n].map((k) => first + (j - 1) * n + o + k));
    });
  };
  WHORLS.forEach(({ count, long, half }, whorl) => {
    for (let i = 0; i < count; i++) {
      const turn = ((i + whorl * 0.5 + random.between(-0.16, 0.16)) / count) * Math.PI * 2;
      // Narrow, widest a little before the middle, and drawn out to a fine point.
      ribbon(KIND.petal, [0, 0.13, 0.3, 0.5, 0.7, 0.87, 1], turn, long * random.between(0.93, 1.05), half * random.between(0.88, 1.1), whorl, random(), (u) => Math.max(0.3 * (1 - u), 1.62 * u ** 0.62 * (1 - u) ** 0.78));
    }
  });
  for (let i = 0; i < 34; i++) ribbon(KIND.stamen, [0, 0.45, 0.925, 0.96, 1], i * 2.39996, random.between(0.2, 0.28), 1, Math.sqrt((i + 0.5) / 34), random(), (u) => (u === 1 ? 0.5 : u > 0.95 ? 2.5 : 1 - 0.35 * u));
  for (let i = 0; i < 9; i++) ribbon(KIND.star, [0, 1], (i / 9) * Math.PI * 2, 0.042, 1, 0, random(), (u) => 1.1 - 0.6 * u);

  const pipe = (kind: number, rows: readonly number[], sides: number) => {
    const first = m.corners;
    rows.forEach((u, j) => {
      for (let k = 0; k <= sides; k++) {
        m.corner([(k / sides) * Math.PI * 2, 0, 0], [0, 0, 0], '#ffffff', [u, k / sides, kind, 0]);
        if (j && k) m.face(...[0, -1, -sides - 2, -sides - 1].map((o) => first + j * (sides + 1) + k + o));
      }
    });
  };
  pipe(KIND.style, [0, 0.4, 0.75, 1], 4);
  pipe(KIND.tube, [0, 0.06, 0.16, 0.3, 0.45, 0.6, 0.74, 0.86, 0.94, 1], 7);
  return m.build();
}

const SHARED = /* glsl */ `
varying vec4 vA;
varying vec3 vWorld, vNormalW, vFrom;
varying vec4 vSelf;
varying float vMist, vOpen, vFar, vGone;
`;

const VERTEX = /* glsl */ `${COMMON}${SHARED}
attribute vec4 a;
/** Where it is and its size; then how far open, which way the stem turns, how the petals are turned, and chance. */
attribute vec4 spot, own;
/** Which way the bud looks, and which way the flower looks. */
attribute vec3 bud, face;

/** Petals part at the tip first. The outer ones lead. */
float opened(float whorl, float chance, float u) {
  float k = smoothstep(0.0, 1.0, clamp((own.x - whorl * 0.17 - chance * 0.05) / 0.61, 0.0, 1.0));
  return smoothstep(0.26 * (1.0 - u), 0.74 + 0.26 * (1.0 - u), k);
}
/** Which way a petal runs, measured from the way the flower looks. */
float heading(float whorl, float chance, float u) {
  float shut = 0.221 - 0.53 * u;
  float wide = mix(0.72, 0.34, whorl * 0.5) + mix(0.66, 0.46, whorl * 0.5) * smoothstep(0.0, 0.34, u) + mix(0.78, 0.5, whorl * 0.5) * u * u;
  wide += (chance - 0.5) * 0.3 * u + (fract(chance * 7.0) - 0.5) * 0.2;
  return mix(shut, wide, opened(whorl, chance, u));
}
void main() {
  vec3 root = (modelMatrix * vec4(spot.xyz, 1.0)).xyz;
  float kind = a.z, u = a.x, v = a.y;
  // The whole plant leans with the wind, and the flower nods.
  vec3 push = wind(root, 0.75, own.w);
  vec3 f = normalize(mix(bud, face, smoothstep(0.0, 0.85, own.x)) + push * 0.35);
  vec3 x = normalize(cross(vec3(0.0, 1.0, 0.0), f)), y = cross(f, x);
  vec3 p = vec3(0.0), n = vec3(0.0, 0.0, 1.0);
  // Nothing gets thinner than a hair's breadth on screen, or it would flicker.
  float hair = distance(uEye, root) * 0.00052 / max(0.01, spot.w);
  vSelf = vec4(normal, 0.0);
  vFar = 0.0;
  if (kind == 0.0) {
    float c = cos(own.y), s = sin(own.y);
    vec3 hold = vec3(${ROOT.join(', ')});
    // It turns round the place where the flower grows, so the flower never comes off.
    // No two alike: some climb the other way round, and some are longer in the joint.
    float other = own.w > 0.5 ? -1.0 : 1.0;
    p = (position - hold) * vec3(other, 0.9 + 0.24 * fract(own.w * 5.0), 1.0);
    p.x += sin((p.y + 0.1) * 1.7 + own.w * 6.0) * 0.07 - sin(0.17 + own.w * 6.0) * 0.07;
    p = vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s) + hold;
    n = vec3(normal.x * other * c + normal.z * s, normal.y, normal.z * c - normal.x * other * s);
    vSelf.w = a.w;
  } else if (kind == 5.0) {
    vec3 hold = vec3(${ROOT.join(', ')});
    vec3 b = -f * 0.34, c = hold + vec3(0.0, 0.2, 0.06);
    float w = 1.0 - u;
    p = 3.0 * w * w * u * b + 3.0 * w * u * u * c + u * u * u * hold;
    vec3 t = normalize(3.0 * w * w * b + 6.0 * w * u * (c - b) + 3.0 * u * u * (hold - c));
    vec3 e = normalize(cross(t, vec3(0.94, 0.1, 0.33))), g = cross(t, e);
    n = e * cos(position.x) + g * sin(position.x);
    p += n * (0.0125 + 0.0115 * exp(-u * 16.0) + 0.009 * smoothstep(0.84, 0.97, u) + 0.0015 * sin(u * 40.0));
  } else {
    float turn = position.x + own.z;
    vec3 er = x * cos(turn) + y * sin(turn), et = y * cos(turn) - x * sin(turn);
    if (kind == 1.0) {
      float whorl = normal.x, chance = normal.y;
      vec2 at = vec2(0.022 + (2.0 - whorl) * 0.0025, 0.0);
      for (int i = 0; i < 10; i++) {
        float h = heading(whorl, chance, u * (float(i) + 0.5) * 0.1);
        at += vec2(sin(h), cos(h)) * position.y * u * 0.1;
      }
      float h = heading(whorl, chance, u), k = opened(whorl, chance, u);
      vec3 back = er * cos(h) - f * sin(h);
      // Shut, it's wrapped round the others. Open, it's a shallow gutter.
      float roll = mix(0.045, 0.06, k), bend = v * position.z / roll;
      p = er * at.x + f * at.y + et * sin(bend) * roll + back * (cos(bend) - 1.0) * roll;
      n = back * cos(bend) + et * sin(bend);
      vFar = at.x;
      vSelf.w = k;
    } else {
      // A long style and a spray of stamens, folded up in the bud.
      float k = smoothstep(0.28, 1.0, own.x);
      float lean = kind == 2.0 ? (0.16 + 0.72 * normal.x + (normal.y - 0.5) * 0.2) * k : 0.0;
      float curl = kind == 2.0 ? 0.55 * k * (normal.y - 0.25) : 0.0;
      float reach = kind == 2.0 ? position.y : 0.33;
      float s = kind == 4.0 ? 1.0 : u;
      vec3 droop = vec3(0.0, -0.10, 0.0) * k;
      float h = lean + curl * s * 0.5;
      p = (f * cos(h) + er * sin(h)) * reach * s * (0.72 + 0.28 * k) + er * 0.011 * (kind == 2.0 ? 1.0 : 0.0);
      p += kind == 2.0 ? droop * s * s * 0.35 - droop * s * 0.2 : droop * s * s;
      if (kind == 2.0) p += et * v * position.z * max(0.0021, hair);
      if (kind == 3.0) p += (er * (0.0042 - 0.0012 * s)) * max(1.0, hair / 0.004);
      if (kind == 4.0) p += (er * sin(0.35 + 0.95 * k) + f * cos(0.35 + 0.95 * k)) * u * position.y + et * v * position.z * max(0.0034, hair);
      n = kind == 3.0 ? er : normalize(f + er * 0.6);
    }
  }
  vFrom = p;
  vec3 w = root + (p + push * 0.4 * smoothstep(-2.9, 0.1, p.y)) * spot.w;
  vA = a;
  vOpen = own.x;
  vWorld = w;
  vNormalW = n;
  // Far down, the stem goes out of sight in the night.
  vGone = smoothstep(-1.5, -2.85, p.y);
  vMist = mix(mistFor(root, w), 1.0, vGone);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;

const FRAGMENT = /* glsl */ `${COMMON}${LIGHT}${SHARED}
void main() {
  float kind = floor(vA.z + 0.5), u = vA.x, v = vA.y;
  vec3 look = normalize(uEye - vWorld), n = normalize(vNormalW);
  bool behind = dot(n, look) > 0.0;
  if (!behind) n = -n;
  float shade = 1.0, leafy = 1.0, dark = 0.3 + 0.7 * uNight;
  vec3 base, through, glow = vec3(0.0);
  float far = length(vFrom);
  if (kind == 1.0) {
    float whorl = vSelf.x, chance = vSelf.y, k = vSelf.w;
    float heart = smoothstep(0.2, 0.0, vFar), nerve = smoothstep(0.22, 0.0, abs(v)), line = noise(vec2(v * 5.0 + chance * 40.0, u * 2.0));
    base = mix(vec3(0.92, 0.92, 0.86), vec3(1.0, 0.97, 0.90), line);
    base = mix(base, vec3(0.74, 0.78, 0.46), heart * 0.85);
    base *= 1.0 - 0.16 * nerve * (1.0 - u);
    // Petals further out lie in the shade of the ones in front of them.
    shade = mix(1.0, mix(0.3, 0.72, smoothstep(0.05, 0.42, vFar)), (2.0 - whorl) * 0.5) * mix(0.62, 1.0, smoothstep(0.03, 0.2, vFar));
    vec3 skin = mix(vec3(0.66, 0.40, 0.38), vec3(0.50, 0.56, 0.36), smoothstep(0.25, 0.75, line * 0.5 + 0.45 * u + 0.1 * nerve));
    float rosy = (whorl < 0.5 ? 1.0 : whorl < 1.5 ? 0.42 : 0.12) * (behind ? 1.0 : 0.2 * smoothstep(0.55, 1.0, u));
    rosy = mix(whorl < 1.5 ? 0.92 : 0.5, rosy, k);
    base = mix(base, skin, rosy);
    through = mix(vec3(0.56, 0.66, 0.60), skin * 0.9, rosy * 0.8) * (0.55 + 0.45 * shade);
    // Petals drink the moonlight and give it back from inside.
    vec3 moon = mix(vec3(0.52, 0.48, 0.41), vec3(0.36, 0.27, 0.10), heart);
    glow = moon * k * shade * (0.8 + 0.3 * line - 0.22 * nerve) * (1.0 - rosy * 0.55);
    glow += mix(vec3(0.33, 0.20, 0.17), vec3(0.27, 0.33, 0.19), u) * (1.0 - k) * (0.6 + 0.6 * smoothstep(0.55, 1.0, abs(v)));
  } else if (kind == 2.0 || kind == 3.0 || kind == 4.0) {
    float anther = kind == 2.0 ? smoothstep(0.93, 0.945, u) : 0.0;
    base = mix(vec3(0.97, 0.95, 0.78), vec3(0.98, 0.83, 0.48), anther);
    if (kind == 4.0) base = vec3(0.94, 0.97, 0.74);
    through = base;
    shade = 0.45 + 0.55 * u;
    leafy = 0.3;
    glow = base * vec3(0.56, 0.50, 0.36) * (0.3 + 0.7 * u) * smoothstep(0.2, 0.8, vOpen);
  } else if (kind == 5.0) {
    float scales = smoothstep(0.35, 0.6, noise(vec2(v * 8.0, u * 30.0)));
    base = mix(vec3(0.60, 0.42, 0.36), vec3(0.50, 0.55, 0.36), smoothstep(0.1, 0.9, u) * 0.6 + 0.3 * scales);
    through = vec3(0.7, 0.6, 0.4);
    leafy = 0.4;
    base = mix(base, vec3(0.66, 0.40, 0.38), exp(-u * 9.0) * (1.0 - vOpen));
    glow = mix(vec3(0.30, 0.18, 0.15), vec3(0.50, 0.44, 0.28), vOpen) * exp(-u * 7.0);
  } else {
    float edge = smoothstep(0.35, 1.0, abs(v)), mottle = noise(vec2(u * 7.0 + vSelf.w * 20.0, v * 2.0));
    base = mix(vec3(0.42, 0.56, 0.36), vec3(0.68, 0.38, 0.34), clamp(edge * 0.75 + mottle * 0.5 - 0.18, 0.0, 1.0));
    base *= 0.85 + 0.35 * smoothstep(0.16, 0.0, abs(v));
    // Small pale cushions sit in the notches of the edge.
    base = mix(base, vec3(0.80, 0.74, 0.60), smoothstep(0.84, 1.0, abs(v)) * smoothstep(0.3, 0.05, abs(fract(u * 5.5) - 0.5)) * 0.7);
    through = vec3(0.60, 0.50, 0.28);
    leafy = 0.35;
    shade = 0.85;
  }
  if (kind == 0.0 || kind == 5.0) {
    // The flower lights its own stem a little.
    float near = exp(-far * far * 2.6) * vOpen * (0.45 + 0.55 * max(0.0, dot(n, normalize(-vFrom + vec3(0.0, 0.0, 0.25)))));
    glow += base * vec3(0.95, 0.98, 0.80) * near * 0.85;
  }
  // What goes out of sight takes the colour of the night far behind it.
  gl_FragColor = air(lit(base, through, n, shade, leafy, vWorld) + glow * dark, vMist, mix(vWorld, uEye - look * 40.0, vGone));
}`;

/** How far the soft light round a flower reaches, in metres. */
const HALO = 1.15;

export function createFlowers(air: Air, count: number): Flowers {
  const random = createRandom(99);
  const each = (size: number, fill: (i: number) => readonly number[]) => new InstancedBufferAttribute(new Float32Array(Array.from({ length: count }, (_, i) => fill(i)).flat()), size);
  const spot = each(4, () => [0, 0, 0, 0]).setUsage(DynamicDrawUsage);
  const own = each(4, (i) => [0, random.between(-0.9, 0.9), random() * 6.28, (i * 0.618034) % 1]).setUsage(DynamicDrawUsage);
  const way = new Vector3();
  // A bud points up and to one side, and turns to you as it opens.
  const bud = each(3, (i) => way.set((i % 2 ? -1 : 1) * random.between(0.35, 0.75), 1, random.between(0.25, 0.5)).normalize().toArray());
  const face = each(3, (i) => way.set((i % 2 ? -1 : 1) * random.between(0.05, 0.42), random.between(0.1, 0.42), 1).normalize().toArray());

  const sphere = new Sphere();
  const instanced = (shape: BufferGeometry, names: readonly string[], extra: Record<string, InstancedBufferAttribute>) => {
    const geometry = new InstancedBufferGeometry();
    geometry.index = shape.index;
    for (const name of names) geometry.setAttribute(name, shape.getAttribute(name));
    for (const [name, attribute] of Object.entries(extra)) geometry.setAttribute(name, attribute);
    geometry.instanceCount = count;
    geometry.boundingSphere = sphere;
    return geometry;
  };
  const plants = instanced(flowerShape(), ['position', 'normal', 'a'], { spot, own, bud, face });
  const halos = instanced(new PlaneGeometry(2, 2), ['position'], { spot, own });
  const solid = new ShaderMaterial({ uniforms: air.uniforms, side: DoubleSide, vertexShader: VERTEX, fragmentShader: FRAGMENT });
  const soft = new ShaderMaterial({
    uniforms: { ...air.uniforms, uMoon: { value: new Color('#9cc7bd') } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `${COMMON}
attribute vec4 spot, own;
varying vec2 vAt;
varying vec3 vWorld;
varying float vMist, vOpen;
void main() {
  vec3 root = (modelMatrix * vec4(spot.xyz, 1.0)).xyz;
  // It lies just in front of the flower, and always looks at you.
  vec4 eye = viewMatrix * vec4(root + normalize(uEye - root) * 0.5 * spot.w, 1.0);
  eye.xy += position.xy * ${HALO.toFixed(2)} * spot.w;
  vAt = position.xy;
  vOpen = own.x;
  vWorld = root;
  vMist = mistFor(root, root);
  gl_Position = projectionMatrix * eye;
}`,
    fragmentShader: /* glsl */ `${COMMON}${LIGHT}
uniform vec3 uMoon;
varying vec2 vAt;
varying vec3 vWorld;
varying float vMist, vOpen;
void main() {
  float d = length(vAt), left = max(0.0, 1.0 - d);
  vec3 glow = (uMoon * 0.25 * exp(-d * d * 5.0) + vec3(0.12, 0.08, 0.02) * exp(-d * d * 40.0)) * left * left;
  glow *= (0.06 + 0.94 * smoothstep(0.05, 1.0, vOpen)) * uNight * (1.0 - uInk);
  // Only what the glow adds to the mist and to the calm behind the words.
  gl_FragColor = vec4(air(glow, vMist, vWorld).rgb - air(vec3(0.0), vMist, vWorld).rgb, 1.0);
}`,
  });
  const group = new Group();
  const light = new Mesh(halos, soft);
  light.renderOrder = 5;
  group.add(new Mesh(plants, solid), light);

  const blooms = Array.from({ length: count }, () => ({ at: new Vector3(), size: 0, ease: { amount: 0, target: 0, speed: 0 } as Ease }));
  return {
    group,
    place(which, at, size) {
      const bloom = blooms[which];
      bloom.at.copy(at);
      bloom.size = size;
      spot.setXYZW(which, at.x, at.y, at.z, size);
      spot.needsUpdate = true;
      sphere.center.set(0, 0, 0);
      for (const b of blooms) sphere.center.addScaledVector(b.at, 1 / count);
      sphere.radius = 0;
      // The stem is the longest part of it.
      for (const b of blooms) sphere.radius = Math.max(sphere.radius, b.at.distanceTo(sphere.center) + 3.4 * b.size);
    },
    open(which, amount) {
      blooms[which].ease.target = amount;
    },
    at: (which) => blooms[which].at,
    step({ dt }) {
      blooms.forEach(({ ease }, i) => {
        if (dt) settle(ease, dt, 1.6);
        else [ease.amount, ease.speed] = [ease.target, 0];
        own.setX(i, ease.amount);
      });
      own.needsUpdate = true;
    },
    dispose() {
      plants.dispose();
      halos.dispose();
      solid.dispose();
      soft.dispose();
    },
  };
}

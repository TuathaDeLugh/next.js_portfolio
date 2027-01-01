import { BufferAttribute, type DataTexture, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Sphere, Vector3 } from 'three';
import { type Air, COMMON, createRandom, LIGHT, mix, type Random } from '../kit';
import type { CrownItem, Detail } from '../trees';
import { BARK, FADE } from './bark';
import { shared } from './material';
import { TAPER } from './measure';
import { BARK_TILE, type LeafSort, TILES } from './pictures';
import { bake, CARD_TEXELS, CORE_TEXELS, type Moulds, SHARES, SPRAY_TEXELS, type Stock, STOCKS, TEXELS_WIDE, texelsOf, WOOD_TEXELS } from './shape';

// A crown is drawn in up to three parts: its wood, cards with sprays of leaves painted on them, and close by sprays of modelled leaves laid over the cards.
// The cards always turn towards the eye, with the tips of their leaves away from the heap they belong to, so the outline is made of leaves wherever you look from.

/** Numbers from a picture, and everything that's the same for the whole tree. Goes after COMMON in a vertex shader. */
const TREE = /* glsl */ `
// The end of its trunk and how wide it is; how it's turned, its hue, its value and its sort; how thick its stem is, how tall for its width, its bark and its leaf.
attribute vec4 place, vary, stem;
uniform highp sampler2D uShape;
varying vec4 vTree;
vec4 number(int i) { return texelFetch(uShape, ivec2(i % ${TEXELS_WIDE}, i / ${TEXELS_WIDE}), 0); }
float luck, flip;
mat3 turned;
vec3 root;
void stand() {
  luck = fract(sin(dot(place.xz, vec2(12.9898, 78.233))) * 43758.5453);
  flip = luck > 0.5 ? -1.0 : 1.0;
  float cs = cos(vary.x), sn = sin(vary.x);
  turned = mat3(cs, 0.0, -sn, 0.0, 1.0, 0.0, sn, 0.0, cs);
  root = (modelMatrix * vec4(place.xyz, 1.0)).xyz;
}
/** No two trees alike: some are mirrored, and all are drawn in a little here and there. In metres from the end of the trunk. */
vec3 shaped(vec3 p) {
  p.x *= flip;
  float a = atan(p.z, p.x + 1e-5), far = length(p.xz);
  p.xz *= mix(1.0, 0.91 + 0.06 * sin(a * 2.0 + luck * 40.0) + 0.03 * sin(a * 3.0 + luck * 90.0), smoothstep(0.06, 0.3, far));
  p.y = p.y * stem.y + 0.07 * smoothstep(0.15, 0.7, far) * sin(p.x * 4.2 + luck * 21.0) * cos(p.z * 3.7 + luck * 33.0);
  return turned * p * place.w;
}
/** How the whole tree gives to the wind. The trunk does the same sum at its top. */
vec3 swayed(vec3 p, vec3 w) {
  float free = smoothstep(0.1, 1.0, length(p));
  vec3 push = vec3(0.83, 0.0, 0.31) * sin(uTime * 0.31 + (root.x + root.z) * 0.05) * 0.05;
  return push + vec3(0.83, -0.2, 0.31) * (gust(w.xz) * 0.30 + 0.07 * sin(uTime * 0.5 + root.x)) * free;
}
/** Hue, value, how far towards the sun a place stands in its own crown (-1 to 1), and chance. */
vec4 treeAt(vec3 w) {
  vec3 within = (w - root) / place.w / vec3(1.0, stem.y, 1.0) - vec3(0.0, 0.4, 0.0);
  return vec4(vary.y, vary.z, dot(within * vec3(1.1, 1.8, 1.1), uSun), luck);
}
`;

/** Goes after LIGHT in a fragment shader. */
const GREENS = /* glsl */ `
varying vec4 vTree;
/**
 * Laid down like gouache: the shaded mass, then a middle green, then the lights, each leaf one dab.
 * bulk is the way the heap faces and leaf the way the leaf does, tone is the leaf's own, and thin is 1 on the outside of the crown where light comes through.
 */
vec3 foliage(vec3 bulk, vec3 leaf, float shade, float tone, float odd, float thin, vec3 world) {
  vec3 view = normalize(world - uEye), n = normalize(bulk + leaf * 0.55);
  // What the crown itself leaves of the sun on this side of it.
  float reach = smoothstep(-0.85, 0.4, dot(bulk, uSun) + vTree.z * 0.6);
  shade = clamp(shade * mix(0.4, 1.08, reach), 0.0, 1.0);
  float lay = shade + (tone - 0.45) * 0.62;
  vec3 deep = mix(vec3(0.08, 0.16, 0.18), vec3(0.21, 0.33, 0.25), tone);
  vec3 green = mix(vec3(0.21, 0.34, 0.22), vec3(0.31, 0.42, 0.23), odd);
  vec3 open = mix(vec3(0.34, 0.45, 0.24), vec3(0.50, 0.53, 0.28), odd);
  vec3 base = mix(deep, green, smoothstep(0.08, 0.40, lay));
  base = mix(base, open, smoothstep(0.44, 1.12, lay));
  base *= 0.82 + 0.36 * tone;
  vec3 hue = vTree.x > 0.0 ? vec3(1.20, 1.03, 0.74) : vec3(0.80, 0.97, 1.13);
  base *= mix(vec3(1.0), hue, min(1.0, abs(vTree.x))) * vTree.y;
  // A flush of young leaves, bronze before they turn green.
  float flush = max(0.0, abs(vTree.x) - 1.0);
  base = mix(base, base * vec3(1.75, 0.92, 0.62), flush * smoothstep(0.35, 0.8, shade + odd * 0.3));
  // The low sun is warm where it strikes.
  base *= mix(vec3(1.0), vec3(1.16, 1.08, 0.94), smoothstep(0.1, 0.75, dot(n, uSun)) * shade * (1.0 - uNight));
  vec3 through = mix(vec3(0.38, 0.49, 0.14), vec3(0.58, 0.58, 0.20), odd) * (0.75 + 0.5 * tone);
  // Thin outer sprays glow where the crown stands between the eye and the sun, and most of all along its edge.
  float towards = pow(max(0.0, dot(view, uSun)), 1.5), rim = pow(1.0 - abs(dot(bulk, view)), 1.4);
  float leafy = thin * smoothstep(0.1, 0.7, shade) * (0.25 + 0.75 * towards) * (0.35 + 0.65 * rim);
  vec3 c = lit(base, through, n, shade, leafy, world);
  c += through * byHeight(uBeam, world.y) * thin * rim * towards * smoothstep(0.05, 0.6, shade) * (1.0 - 0.75 * uNight) * 0.24;
  return c;
}
`;

const cardShaders = (texels: DataTexture, count: number) => ({
  soft: true,
  uniforms: { uShape: { value: texels } },
  vertexShader: /* glsl */ `${COMMON}${TREE}
varying vec3 vWorld, vBulk;
varying vec2 vUv;
varying vec4 vLeaf;
varying float vMist;
void main() {
  stand();
  int card = gl_VertexID >> 2, corner = gl_VertexID & 3, row = (int(vary.w + 0.5) * ${count} + card) * ${CARD_TEXELS};
  vec4 one = number(row), two = number(row + 1);
  vec3 p = shaped(one.xyz), n = turned * (two.xyz * vec3(flip, 1.0, 1.0));
  vec3 w = root + p;
  float chance = fract(float(card) * 0.61803 + luck), beat = chance * 40.0 + dot(w, vec3(0.9, 0.3, 0.7));
  w += swayed(one.xyz, w);
  float g = gust(w.xz);
  vec3 view = normalize(w - uEye), right = normalize(cross(view, vec3(0.0, 1.0, 0.0))), over = cross(right, view);
  // Its tips point away from the heap. Where it faces the eye squarely, anywhere will do.
  float spin = chance * 91.0;
  vec2 axis = vec2(dot(n, right), dot(n, over)) * 1.7 + vec2(cos(spin), sin(spin)) * 0.5;
  axis = normalize(axis + 1e-4);
  float flutter = sin(uTime * 1.3 + beat) * (0.02 + 0.06 * g);
  axis = normalize(axis + vec2(-axis.y, axis.x) * flutter);
  vec3 tipward = right * axis.x + over * axis.y, wide = right * axis.y - over * axis.x;
  // It leans out of the heap, so neighbours cross one another the way branchlets do.
  tipward = normalize(tipward - view * dot(n, -view) * 0.55);
  vec2 at = vec2(float(corner & 1) - 0.5, float(corner >> 1) - 0.5);
  float size = one.w * place.w * (chance > 0.5 ? 1.0 : 0.9);
  w += (wide * at.x + tipward * (at.y + 0.12)) * size;
  // Every corner faces its own way, as if the card were a ball.
  vBulk = n * 1.05 + (wide * at.x + tipward * at.y) * 1.15;
  // A small card is one branchlet and a large one a whole heap, so leaves are the same size on every tree.
  float mirror = fract(chance * 17.0) > 0.5 ? 1.0 - (at.x + 0.5) : at.x + 0.5;
  float tile = stem.w + ${TILES}.0 * (step(0.5, fract(chance * 7.0)) + (size > 1.45 ? 2.0 : 0.0));
  vUv = (vec2(mod(tile, ${TILES}.0), floor(tile / ${TILES}.0)) + vec2(mirror, at.y + 0.5)) / ${TILES}.0;
  vLeaf = vec4(floor(two.w) / 255.0, fract(two.w), chance, 0.0);
  vTree = treeAt(w);
  vWorld = w;
  vMist = mistFor(root, w);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`,
  fragmentShader: /* glsl */ `${COMMON}${LIGHT}${FADE}${GREENS}
uniform sampler2D uLeaves;
varying vec3 vWorld, vBulk;
varying vec2 vUv;
varying vec4 vLeaf;
varying float vMist;
void main() {
  // Red is the tone of each leaf, green how far in front it lies, blue its own hue, and alpha where there is any.
  vec4 dab = texture2D(uLeaves, vUv);
  float edge = (dab.a - 0.5) / max(fwidth(dab.a), 0.001) + 0.5;
  #ifdef RICH
  if (edge < 0.15) discard;
  #else
  if (edge * (1.0 - smoothstep(0.86, 0.95, vMist) * (1.0 - uAbove)) < 0.5) discard;
  #endif
  vec3 bulk = normalize(vBulk);
  float shade = vLeaf.x * mix(0.5, 1.1, dab.g);
  vec3 leaf = vec3(dab.b - 0.5, dab.r - 0.3, fract(dab.b * 7.0) - 0.5) * 1.1;
  // What the mist has swallowed lets the sky behind it through, or it would cut holes in the trunks that are painted there.
  edge *= 1.0 - smoothstep(0.80, 0.95, vMist) * (1.0 - uAbove);
  vec3 c = foliage(bulk, leaf, shade, dab.r, clamp(dab.b * 0.6 + vLeaf.z * 0.4, 0.0, 1.0), vLeaf.y * mix(0.55, 1.0, dab.g), vWorld);
  gl_FragColor = air(c, vMist, behind(vWorld));
  #ifdef RICH
  gl_FragColor.a = clamp(edge, 0.0, 1.0);
  #endif
}`,
});

/** The shade inside the heaps. */
const coreShaders = (texels: DataTexture, corners: number) => ({
  uniforms: { uShape: { value: texels } },
  vertexShader: /* glsl */ `${COMMON}${TREE}
varying vec3 vWorld, vBulk;
varying float vMist, vOpen;
void main() {
  stand();
  int row = (int(vary.w + 0.5) * ${corners} + gl_VertexID) * ${CORE_TEXELS};
  vec4 one = number(row), two = number(row + 1);
  vec3 w = root + shaped(one.xyz);
  w += swayed(one.xyz, w);
  vBulk = turned * (two.xyz * vec3(flip, 1.0, 1.0));
  vOpen = one.w;
  vTree = treeAt(w);
  vWorld = w;
  vMist = mistFor(root, w);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  // Where its leaves are gone in the mist, so is this.
  if (vMist > 0.84 && uAbove < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`,
  fragmentShader: /* glsl */ `${COMMON}${LIGHT}${FADE}${GREENS}
varying vec3 vWorld, vBulk;
varying float vMist, vOpen;
void main() {
  vec3 bulk = normalize(vBulk);
  gl_FragColor = air(foliage(bulk, bulk, vOpen, 0.3, 0.4, 0.0, vWorld), vMist, behind(vWorld));
}`,
});

const woodShaders = (texels: DataTexture, corners: number, stem: number) => ({
  soft: true,
  uniforms: { uShape: { value: texels } },
  vertexShader: /* glsl */ `${COMMON}${TREE}
varying vec3 vWorld, vRest, vNormalW, vAlong;
varying vec2 vUv;
varying vec3 vLimb;
varying float vMist;
void main() {
  stand();
  int row = (int(vary.w + 0.5) * ${corners} + gl_VertexID) * ${WOOD_TEXELS};
  vec4 one = number(row), two = number(row + 1), three = number(row + 2);
  vec3 off = turned * (two.xyz * vec3(flip, 1.0, 1.0)) * stem.x;
  vec3 w = root + shaped(one.xyz);
  // The stem goes on where the trunk ends, exactly as thick.
  vRest = w + off;
  w = vRest + swayed(one.xyz, w);
  vNormalW = turned * (three.xyz * vec3(flip, 1.0, 1.0));
  vAlong = normalize(cross(vNormalW, cross(vNormalW.y > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0), vNormalW)));
  float round_ = fract(three.w) / 0.9, along = floor(three.w) / 200.0 * place.w;
  // On the stem the picture goes on exactly where it ends on the trunk.
  bool trunk = gl_VertexID < ${stem};
  float tiles = trunk ? max(1.0, floor(6.2832 * stem.x / ${TAPER.toFixed(2)} / ${BARK_TILE[0].toFixed(3)} + 0.5)) : max(0.25, floor(6.2832 * stem.x * two.w / ${BARK_TILE[0].toFixed(3)} + 0.5));
  if (trunk) { round_ = 0.25 - vary.x / 6.2831853 - flip * round_; along = place.y + one.y * place.w + vary.x * ${BARK_TILE[1].toFixed(3)}; }
  // A thin twig has room for a part of the picture only.
  vUv = vec2(round_ * tiles, along / ${BARK_TILE[1].toFixed(3)});
  vLimb = vec3(one.w, clamp(1.0 - two.w * 2.0, 0.0, 1.0), 1.0);
  vTree = vec4(vary.yz, stem.z, luck);
  vWorld = w;
  vMist = mistFor(root, w);
  // Seen from above, trunks aren't drawn below the mist. The stem has to end in it, not in the air. And from below, what the mist has swallowed is gone.
  vLimb.z = min(1.0 - uAbove * step(place.y, 39.0) * (1.0 - smoothstep(0.1, 2.2, w.y - root.y)), 1.0 - smoothstep(0.80, 0.95, vMist) * (1.0 - uAbove));
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`,
  fragmentShader: /* glsl */ `${COMMON}${LIGHT}${FADE}${BARK}
varying vec4 vTree;
varying vec3 vWorld, vRest, vNormalW, vAlong;
varying vec2 vUv;
varying vec3 vLimb;
varying float vMist;
void main() {
  vec3 n = normalize(vNormalW), along = normalize(vAlong);
  // Moss lies on top of a limb. The foot of the stem has as much of it as the top of the trunk.
  float damp = mix(0.36 * dot(normalize(n.xz + 0.001), vec2(-0.72, 0.69)) - 0.02, 0.10 + 0.38 * smoothstep(0.2, 0.95, n.y), smoothstep(0.0, 0.3, vLimb.y));
  Wood w = barkAt(vUv, n, normalize(cross(along, n)), along, vTree.z, 1.0, damp, vLimb.x, vRest);
  #ifdef RICH
  if (vLimb.z < 0.1) discard;
  #else
  if (vLimb.z < 0.5) discard;
  #endif
  gl_FragColor = air(litWood(w, vWorld), vMist, behind(vWorld));
  #ifdef RICH
  gl_FragColor.a = vLimb.z;
  #endif
}`,
});

// Sprays of modelled leaves ------------------------------------------------------------------------------------------

const LEAVES = [11, 9] as const;
const LEAF_CORNERS = [8, 6] as const;
const LEAF_FACES = [
  [0, 1, 2, 0, 2, 3, 1, 4, 5, 1, 5, 2, 2, 5, 6, 2, 6, 3, 4, 7, 5, 5, 7, 6],
  [0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4],
] as const;

/** A branchlet of every sort of leaf, in metres, along +y with its face towards +z. Its first leaf is the twig itself. */
function mouldSprays(detail: 0 | 1) {
  const numbers: number[] = [];
  const many = LEAVES[detail];
  for (const sort of [0, 1, 2, 3] as LeafSort[]) {
    const random: Random = createRandom(sort * 19 + 3);
    const long = [0.155, 0.105, 0.135, 0.205][sort] * (detail ? 1.35 : 1);
    const half = [0.2, 0.17, 0.17, 0.27][sort];
    const reach = [0.62, 0.55, 0.5, 0.6][sort];
    const put = (p: Vector3, n: Vector3, along: number, across: number) => numbers.push(p.x, p.y, p.z, along, n.x, n.y, n.z, across);
    const leaf = (foot: Vector3, way: Vector3, face: Vector3, size: number, wide: number, droop: number, twig = false) => {
      const side = new Vector3().crossVectors(way, face).normalize();
      const n = new Vector3().crossVectors(side, way).normalize();
      const at = (t: number, s: number) => foot.clone().addScaledVector(way, size * t).addScaledVector(side, size * wide * s).addScaledVector(n, Math.abs(s) * size * wide * 0.32 - droop * size * t * t);
      const facing = (s: number) => n.clone().addScaledVector(side, -s * 0.4).normalize();
      const mark = (s: number) => (twig ? 9 : s);
      if (detail)
        for (const [t, s] of [[0, 0], [0.28, -0.9], [0.28, 0.9], [0.64, -0.85], [0.64, 0.85], [1, 0]] as const) put(at(t, s), facing(s), t, mark(s));
      else for (const [t, s] of [[0, 0], [0.3, -0.92], [0.3, 0], [0.3, 0.92], [0.68, -0.78], [0.68, 0], [0.68, 0.78], [1, 0]] as const) put(at(t, s), facing(s), t, mark(s));
    };
    const spine = (t: number) => new Vector3(Math.sin(t * 2.1 + sort) * 0.05, reach * (t - 0.3), -0.1 * t * t);
    leaf(spine(0), new Vector3(0.02, 1, -0.1).normalize(), new Vector3(0, 0, 1), reach, 0.012, 0.1, true);
    const wanted = Math.min(many - 1, [many, many, many, 8][sort]);
    for (let i = 0; i < many - 1; i++) {
      if (i >= wanted) {
        for (let c = 0; c < LEAF_CORNERS[detail]; c++) numbers.push(0, 0, 0, 0, 0, 1, 0, 0);
        continue;
      }
      const end = i === wanted - 1;
      const t = sort === 2 ? (i < wanted / 2 ? 0.62 : 1) : mix(0.16, 1, (i + 1) / wanted);
      const s = i % 2 ? 1 : -1;
      const out = sort === 2 ? ((i % (wanted / 2)) - (wanted / 2 - 1) / 2) * 0.72 + (i < wanted / 2 ? 0.9 : 0) : end ? 0.1 : s * random.between(0.65, 1.15);
      const way = new Vector3(Math.sin(out), Math.cos(out), random.between(-0.35, 0.3)).normalize();
      leaf(spine(t), way, new Vector3(random.between(-0.3, 0.3), random.between(-0.2, 0.2), 1).normalize(), long * random.between(0.8, 1.18), half, random.between(0.1, 0.35));
    }
  }
  return texelsOf(numbers);
}

const sprayShaders = (texels: DataTexture, count: number, detail: 0 | 1) => ({
  uniforms: { uShape: { value: texels }, uSpray: { value: mouldSprays(detail) } },
  vertexShader: /* glsl */ `${COMMON}${TREE}
uniform highp sampler2D uSpray;
varying vec3 vWorld, vBulk, vNormalW;
varying vec4 vLeaf;
varying vec2 vOn;
varying float vMist;
void main() {
  stand();
  const int EACH = ${LEAVES[detail] * LEAF_CORNERS[detail]};
  int spray = gl_VertexID / EACH, part = gl_VertexID % EACH, row = (int(vary.w + 0.5) * ${count} + spray) * ${SPRAY_TEXELS};
  vec4 one = number(row), two = number(row + 1), three = number(row + 2);
  int cell = (int(stem.w + 0.5) * EACH + part) * 2;
  vec4 corner = texelFetch(uSpray, ivec2(cell % ${TEXELS_WIDE}, cell / ${TEXELS_WIDE}), 0), faces = texelFetch(uSpray, ivec2((cell + 1) % ${TEXELS_WIDE}, (cell + 1) / ${TEXELS_WIDE}), 0);
  vec3 mirror = vec3(flip, 1.0, 1.0);
  vec3 bulk = turned * (three.xyz * mirror), y = normalize(turned * (two.xyz * mirror)), x = normalize(cross(y, bulk)), z = cross(x, y);
  vec3 w = root + shaped(one.xyz);
  float chance = fract(three.w + luck), beat = chance * 40.0 + dot(w, vec3(1.7, 0.6, 1.3)), leaf = float(part / ${LEAF_CORNERS[detail]});
  w += swayed(one.xyz, w);
  float g = gust(w.xz);
  vec3 p = corner.xyz * one.w;
  w += x * p.x + y * p.y + z * p.z;
  // Each leaf flutters after the branchlet it sits on.
  w += vec3(sin(uTime * 1.3 + beat), sin(uTime * 1.9 + beat * 1.3) * 0.8, cos(uTime * 1.1 + beat)) * (0.012 + 0.05 * g) * (0.4 + corner.y);
  w += z * sin(uTime * 2.3 + beat + leaf * 2.1) * corner.w * corner.w * (0.006 + 0.03 * g);
  vNormalW = x * faces.x + y * faces.y + z * faces.z;
  vBulk = bulk;
  vLeaf = vec4(floor(two.w) / 255.0, fract(two.w), fract(leaf * 0.618 + chance), fract(leaf * 0.377 + chance * 3.0));
  vOn = vec2(corner.w, faces.w);
  vTree = treeAt(w);
  vWorld = w;
  vMist = mistFor(root, w);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`,
  fragmentShader: /* glsl */ `${COMMON}${LIGHT}${FADE}${GREENS}
varying vec3 vWorld, vBulk, vNormalW;
varying vec4 vLeaf;
varying vec2 vOn;
varying float vMist;
void main() {
  vec3 bulk = normalize(vBulk), leaf = normalize(vNormalW), view = normalize(vWorld - uEye);
  // Whichever side is seen, the light on it is the light of that side.
  leaf *= dot(leaf, view) > 0.0 ? -1.0 : 1.0;
  float rib = 1.0 - smoothstep(0.03, 0.12, abs(vOn.y));
  float tone = mix(0.34, 0.86, vLeaf.z) + sign(vOn.y) * 0.05 + rib * 0.10 - 0.10 * (1.0 - vOn.x);
  float shade = vLeaf.x * mix(0.72, 1.12, vOn.x);
  vec3 c = foliage(bulk, leaf * 1.5, shade, tone, vLeaf.w, max(0.35, vLeaf.y), vWorld);
  c = mix(c, lit(vec3(0.27, 0.24, 0.18), vec3(0.0), bulk, shade, 0.0, vWorld), step(1.5, vOn.y));
  gl_FragColor = air(c, vMist, behind(vWorld));
}`,
});

// Putting them together ----------------------------------------------------------------------------------------------

const moulds = new Map<string, Moulds>();
const mouldOf = (air: Air, stock: Stock, detail: Detail) => {
  const name = `${air.quality} ${stock} ${detail}`;
  let mould = moulds.get(name);
  if (!mould) moulds.set(name, (mould = bake(stock, SHARES[air.quality][stock][detail])));
  return mould;
};

/** The same list of triangles over and over, for cards and for sprays. */
const lists = new Map<string, BufferAttribute>();
function repeated(name: string, times: number, corners: number, faces: readonly number[]) {
  let list = lists.get(name);
  if (!list) {
    const index = new Uint32Array(times * faces.length);
    for (let i = 0; i < times; i++) for (let k = 0; k < faces.length; k++) index[i * faces.length + k] = i * corners + faces[k];
    lists.set(name, (list = new BufferAttribute(index, 1)));
  }
  return list;
}

/** The great crowns that stand so far. */
const standing = new WeakMap<Air, CrownItem[]>();
export const crownsOf = (air: Air): readonly CrownItem[] => standing.get(air) ?? [];

/** Whole crowns, from a stock of six sorts of great trees or from the young ones. Three draw calls at most, whatever their sorts. */
export function createCrowns(air: Air, items: readonly CrownItem[], detail: Detail) {
  const stock: Stock = items[0]?.young ? 'young' : 'old';
  const sorts = STOCKS[stock];
  const { wood, cards, cores, sprays } = mouldOf(air, stock, detail);
  const share = SHARES[air.quality][stock][detail].wood.stem;
  const place = new Float32Array(items.length * 4);
  const vary = new Float32Array(items.length * 4);
  const stem = new Float32Array(items.length * 4);
  const low = new Vector3(Infinity, Infinity, Infinity);
  const high = new Vector3(-Infinity, -Infinity, -Infinity);
  // The camera never leaves the shaft in the middle, so what stands nearest to it is drawn first and hides the rest.
  [...items]
    .sort((p, q) => Math.hypot(p.at[0], p.at[2]) - Math.hypot(q.at[0], q.at[2]))
    .forEach((c, i) => {
      const which = Math.min(sorts.length - 1, Math.max(0, Math.round(c.shape)));
      const tall = c.tall ?? 1;
      place.set([...c.at, c.radius], i * 4);
      vary.set([c.turn, c.hue, c.value, which], i * 4);
      stem.set([c.stem ?? c.radius * 0.04, tall, c.bark ?? 1, sorts[which].leaf], i * 4);
      low.min(new Vector3(c.at[0] - c.radius - 1, c.at[1] - 1, c.at[2] - c.radius - 1));
      high.max(new Vector3(c.at[0] + c.radius + 1, c.at[1] + c.radius * tall * 1.5 + 1, c.at[2] + c.radius + 1));
    });
  // Lianas look for the nearest of these to hang from.
  if (stock === 'old') standing.set(air, [...(standing.get(air) ?? []), ...items]);
  const own = { place: new InstancedBufferAttribute(place, 4), vary: new InstancedBufferAttribute(vary, 4), stem: new InstancedBufferAttribute(stem, 4) };
  const ball = items.length ? new Sphere(low.clone().add(high).multiplyScalar(0.5), low.distanceTo(high) / 2) : new Sphere();
  const part = (index: BufferAttribute, name: string, make: Parameters<typeof shared>[2]) => {
    const geometry = new InstancedBufferGeometry();
    geometry.setIndex(index);
    for (const [key, list] of Object.entries(own)) geometry.setAttribute(key, list);
    geometry.instanceCount = items.length;
    geometry.boundingSphere = ball.clone();
    return new Mesh(geometry, shared(air, `${name} ${stock} ${detail}`, make));
  };
  // What's made first is drawn first: the dark insides, which are solid and quick, then the leaves, and the wood last, because leaves hide most of it.
  const parts: Mesh[] = [];
  if (cores.corners) parts.push(part(lists.get(`core ${cores.corners}`) ?? keep(`core ${cores.corners}`, cores.index), 'core', () => coreShaders(cores.texels, cores.corners)));
  if (sprays.count) {
    const near = detail as 0 | 1;
    const each = LEAVES[near];
    const faces = Array.from({ length: each }, (_, i) => LEAF_FACES[near].map((c) => c + i * LEAF_CORNERS[near])).flat();
    parts.push(part(repeated(`spray ${stock} ${detail}`, sprays.count, each * LEAF_CORNERS[near], faces), 'spray', () => sprayShaders(sprays.texels, sprays.count, near)));
  }
  parts.push(part(repeated(`card ${cards.count}`, cards.count, 4, [0, 1, 3, 0, 3, 2]), 'card', () => cardShaders(cards.texels, cards.count)));
  const list = `wood ${air.quality} ${stock} ${detail}`;
  parts.push(part(lists.get(list) ?? keep(list, wood.index), 'wood', () => woodShaders(wood.texels, wood.corners, (share[0] + 1) * (share[1] + 1))));
  const [whole, ...rest] = parts;
  whole.add(...rest);
  return whole;
}
function keep(name: string, index: Uint32Array) {
  const list = new BufferAttribute(index, 1);
  lists.set(name, list);
  return list;
}

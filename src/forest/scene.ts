import { Frustum, ImageBitmapLoader, LinearFilter, LinearMipmapLinearFilter, LinearSRGBColorSpace, Matrix4, type Mesh, NoToneMapping, type Object3D, PerspectiveCamera, Scene, Sphere, Texture, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget } from 'three';
import { PROJECTS } from '../content/live';
import type { StepId } from '../lib/loading';
import type { PageView } from '../lib/pilot';
import { visited } from '../lib/visit';
import { createFinish } from './finish';
import { type Flight, flightAt, secondsFor } from './flight';
import { createFrameMeter } from './frame-meter';
import { createGarden, type Item, type Zone, zonesFor } from './grow';
import { createHummingbird } from './hummingbird';
import { type Box, between, fitPose, focal, type Lens, lensFor, pointAt, project, turnTo } from './journey';
import { clamp, createAir, type Creature, type Frame, mix, smooth } from './kit';
import { createBrush, createDrops, createLantern, createMotes } from './motes';
import { FLOWERS_AWAY, GIANT, LEAVES, PERCH, type PlaceAt, type PlaceId, placeOf, PODS_AWAY, type Pose, PRINT } from './places';
import { chipOf, qualityFor } from './quality';
import { createSky, type Outlook } from './sky';

interface Options {
  canvas: HTMLCanvasElement;
  /** An empty box over the canvas, for names beside things. */
  names: HTMLElement;
  start: PlaceId;
  /** What the page in front looks like now, or null while there isn't one. */
  view(): PageView | null;
  still: boolean;
  onMood(mood: { height: number; night: number }): void;
  onSound(what: 'drop' | 'wings' | 'star'): void;
  /** How much of a flight is done, 0 to 1. */
  onProgress(share: number): void;
  onLost(): void;
  onFound(): void;
}

/** What somebody sees of the sky where they start. Under the crowns it's only the far mist. */
const outlookOf = ({ night, stops: [{ pose }] }: PlaceAt): Outlook => (pose.y < 40 ? 'below' : night > 0.2 ? 'night' : 'day');

/** What is drawn for each pixel on the screen, from the best to the quickest. */
const DENSITIES = [2, 1.75, 1.5, 1.25, 1, 0.85, 0.72, 0.6];
const KEYS = ['x', 'y', 'z', 'yaw', 'pitch'] as const;
const REST: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };

/** The picture of the whole forest. It's made once, and no page ever makes it again. */
export async function createWorld(options: Options) {
  const { canvas, names, view } = options;
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  // Colours are painted as they should appear, so the renderer leaves them alone.
  renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.toneMapping = NoToneMapping;
  renderer.info.autoReset = true;
  // three.js reads each shader's log as it's made, which waits for the driver. Leave that on: without it the whole wait lands in the first flight.
  const small = Math.min(window.innerWidth, window.innerHeight) < 620;

  // A check can ask for either with ?detail=rich or ?detail=plain.
  const air = createAir(qualityFor(chipOf(renderer.getContext()), { small, asked: new URLSearchParams(window.location.search).get('detail') }));
  const camera = new PerspectiveCamera(42, 1, 0.12, 320);
  camera.rotation.order = 'YXZ';
  const scene = new Scene();
  const garden = createGarden(air, camera, small);
  const sky = createSky(air, camera, outlookOf(placeOf(options.start)));
  const motes = createMotes(air, small);
  const brush = createBrush(air, camera);
  const drops = createDrops(air);
  const lantern = createLantern(air);
  const guide = createHummingbird(air);
  /** The last pass over the picture. Without it the forest is drawn straight to the screen. */
  const finish = air.quality === 'rich' ? createFinish(air, renderer) : null;
  scene.add(garden.group, sky.group, motes.group, brush.group, drops.group, lantern.group, guide.group);

  let still = options.still;
  let notes = false;
  /** How far the ink drawing has been drawn, 0 to 1. */
  let ink = 0;
  let running = false;
  let lost = false;
  let frameId = 0;
  let before = 0;
  let clock = 0;
  let lens: Lens = lensFor(window.innerWidth, window.innerHeight);

  // ---- the canvas ----

  let level = DENSITIES.findIndex((d) => d <= Math.min(window.devicePixelRatio, small ? 1.5 : 1.75));
  if (level < 0) level = 4;
  const best = level;
  function resize() {
    const [width, height] = [window.innerWidth, window.innerHeight];
    lens = lensFor(width, height);
    const density = Math.min(DENSITIES[level], window.devicePixelRatio * 1.0001 || 1);
    renderer.setPixelRatio(density);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = lens.fov;
    camera.updateProjectionMatrix();
    renderer.getDrawingBufferSize(air.uniforms.uScreen.value);
  }

  // ---- where the camera is ----

  let place: PlaceAt = placeOf(options.start);
  let to: PlaceId = place.id;
  let toStop = 0;
  const shown: Pose = { ...place.stops[0].pose };
  /** Metres and radians a second, from one frame to the next. */
  const speed: Pose = { ...REST };
  let flight: (Flight & { time: number; night: number; thick: number; from0: PlaceId }) | null = null;
  /** The pose the page asks for, and how far the camera has gone over to it from the one that was guessed. */
  let asked: Pose | null = null;
  let over = 1;
  let night = place.night;
  let thick = place.thick;
  let veil = 0;

  /** About where the page will put the empty box of a stop, for a page that hasn't been seen yet. */
  function guess(at: PlaceAt, i: number): Pose {
    const stop = at.stops[Math.min(i, at.stops.length - 1)];
    if (!stop.fit) return stop.pose;
    const { width: w, height: h } = lens;
    const tall = w < 960;
    const rings = stop.fit.what === 'rings';
    const wide = rings ? (tall ? w * 0.86 : h * 0.82) : tall ? w * 0.78 : Math.min(760, w * (at.id === 'work' ? 0.45 : 0.54));
    return fit(stop.fit, { x: tall ? w / 2 : stop.words === 'left' ? w * 0.94 - wide / 2 - 72 : w * 0.06 + wide / 2, y: tall ? 92 + wide * 0.32 : h / 2, width: wide, height: wide * 0.62 });
  }
  const fit = ({ what, which }: { what: 'leaf' | 'rings'; which: number }, box: Box) => (what === 'rings' ? fitPose(GIANT, GIANT.radius * 2, box, lens) : fitPose(LEAVES[which], PRINT.wide, box, lens));

  const parked = (at: PlaceAt, page: PageView, i: number, through: number): Pose => {
    const stop = at.stops[i];
    const box = stop.fit && page.slots.get(stop.fit.slot);
    if (stop.fit && box && box.width > 1) return fit(stop.fit, box);
    if (stop.fit) return guess(at, i);
    // A long read sinks a little as it goes, so the forest isn't a still behind it.
    return { ...stop.pose, y: stop.pose.y - 1.1 * through };
  };
  /** Where the page wants the camera. */
  function wanted(at: PlaceAt, page: PageView): Pose {
    const last = at.stops.length - 1;
    const i = Math.min(last, Math.floor(page.route));
    const k = page.route - i;
    if (k < 1e-4 || i === last) return parked(at, page, i, page.through[i] ?? 0);
    return between(parked(at, page, i, 1), parked(at, page, i + 1, 0), k);
  }
  const blend = (a: Pose, b: Pose, k: number): Pose => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), z: mix(a.z, b.z, k), yaw: a.yaw + turnTo(a.yaw, b.yaw) * k, pitch: mix(a.pitch, b.pitch, k) });
  let guessed: Pose = guess(place, 0);

  // ---- getting places ready ----

  const pictures = new Map<number, Promise<void>>();
  const loader = new ImageBitmapLoader();
  loader.setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none' });
  const textures: (Texture | undefined)[] = [];
  const inks: number[] = PROJECTS.map(() => 0);
  function picture(i: number) {
    let going = pictures.get(i);
    if (!going) {
      going = loader.loadAsync(PROJECTS[i].shot.src).then(
        (bitmap) => {
          const texture = new Texture(bitmap as unknown as HTMLImageElement);
          texture.flipY = false;
          texture.minFilter = LinearMipmapLinearFilter;
          texture.magFilter = LinearFilter;
          texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
          texture.needsUpdate = true;
          renderer.initTexture(texture);
          textures[i] = texture;
          garden.leaves[i]?.print(texture);
        },
        // The page still has the same picture, and its description, in its own words.
        (error: unknown) => console.warn(`The picture of ${PROJECTS[i].name} could not be fetched.`, error),
      );
      pictures.set(i, going);
    }
    return going;
  }
  const picturesFor = (id: PlaceId) => {
    const own = LEAVES.findIndex((leaf) => id === `work/${leaf.id}`);
    return own >= 0 ? [own] : id === 'work' ? [toStop < LEAVES.length ? toStop : 0] : [];
  };

  const tiny = new WebGLRenderTarget(8, 8);
  const stand = new Scene();
  /** What nobody is waiting for stands still while the camera flies. */
  async function rest(hurry: () => boolean) {
    while (flight && !hurry() && !lost) await new Promise((done) => setTimeout(done, 60));
  }
  /** Sends new things to the graphics card and draws each of them once where nobody sees it, so the first real frame has nothing left to do. */
  async function rehearse(fresh: readonly Object3D[], hurry: () => boolean, onShare?: (share: number) => void) {
    if (lost) return;
    const was = fresh.map((o) => o.visible);
    fresh.forEach((o) => (o.visible = true));
    const late = performance.now() + 9000;
    for (let i = 0; i < fresh.length; i++) {
      await rest(hurry);
      // One at a time in the background, and all that's left at once when somebody is waiting.
      const batch = hurry() ? fresh.slice(i) : [fresh[i]];
      await Promise.race([Promise.all(batch.map((o) => renderer.compileAsync(o, camera, scene))), new Promise((done) => setTimeout(done, Math.max(0, late - performance.now())))]);
      if (batch.length > 1) break;
    }
    fresh.forEach((o, i) => (o.visible = was[i]));
    await garden.painted;
    let began = performance.now();
    for (let i = 0; i < fresh.length; i++) {
      await rest(hurry);
      if (lost) return;
      const object = fresh[i];
      const parent = object.parent;
      const culled: Mesh[] = [];
      object.traverse((o) => {
        if (o.frustumCulled) culled.push(o as Mesh);
        o.frustumCulled = false;
      });
      object.visible = true;
      stand.add(object);
      renderer.setRenderTarget(tiny);
      renderer.render(stand, camera);
      renderer.setRenderTarget(null);
      if (parent) parent.add(object);
      else object.removeFromParent();
      object.visible = was[i];
      culled.forEach((o) => (o.frustumCulled = true));
      onShare?.((i + 1) / fresh.length);
      if (!hurry() || performance.now() - began > 30) {
        await new Promise((done) => setTimeout(done, hurry() ? 0 : 24));
        began = performance.now();
      }
    }
  }

  const done = new Set<Zone>();
  const hurried = new Set<Zone>();
  async function growZone(zone: Zone, hurry: boolean, onShare?: (share: number) => void) {
    if (hurry) hurried.add(zone);
    await garden.grow(zone, {
      hurry: () => hurried.has(zone),
      async ready(fresh) {
        await rehearse(fresh.map((item) => item.object), () => hurried.has(zone), onShare);
        garden.leaves.forEach((leaf, i) => textures[i] && leaf.print(textures[i]));
        done.add(zone);
      },
    });
  }
  /** The lowest stop that can be seen now, or is being flown to. */
  const stopIn = (id: PlaceId) => {
    const page = view();
    return page?.id === id ? Math.ceil(page.route - 0.05) : id === to ? toStop : 0;
  };
  const isReady = (id: PlaceId) => zonesFor(id, stopIn(id)).every((zone) => done.has(zone)) && picturesFor(id).every((i) => textures[i]);
  async function prepare(id: PlaceId, hurry: boolean) {
    await Promise.all([...picturesFor(id).map(picture), ...zonesFor(id, stopIn(id)).map((zone) => growZone(zone, hurry))]);
  }

  // ---- the guide ----

  const bird = { at: new Vector3(), velocity: new Vector3(), face: new Vector3(), rest: 0 };
  const perch = new Vector3(PERCH.x, PERCH.y, PERCH.z);
  const aim = new Vector3();
  let seated = false;
  /** Whether the firefly leads this flight, because the guide is asleep. */
  let byFirefly = false;
  const light = { at: new Vector3(), velocity: new Vector3(), glow: 0 };

  /** The guide's place on screen, in pixels, moved aside if words are there. */
  function seatOf(stop: PlaceAt['stops'][number], page: PageView | null) {
    const { width, height } = lens;
    const [x, y] = [((stop.seat.x + 1) / 2) * width, ((1 - stop.seat.y) / 2) * height];
    const room = Math.max(54, (0.3 * focal(lens)) / stop.seat.away);
    const covers = (px: number, py: number) => {
      const words = page?.words.some(([l, t, r, b]) => px > l - room && px < r + room && py > t - room && py < b + room);
      const box = stop.fit && page?.slots.get(stop.fit.slot);
      // A leaf's picture is as precious as words. He may hover over its edge, not over the picture.
      return words || (box && Math.abs(px - box.x) < box.width / 2 + room * 0.6 && Math.abs(py - box.y) < box.height / 2 + room * 0.6);
    };
    if (!covers(x, y)) return { x, y };
    for (let ring = 1; ring < 9; ring++)
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const [px, py] = [x + Math.cos(a) * ring * 56, y + Math.sin(a) * ring * 48];
        if (px > room && px < width - 90 - room && py > 84 + room && py < height - room && !covers(px, py)) return { x: px, y: py };
      }
    return { x: width * 1.2, y: height * 0.3 };
  }
  /** A spring, worked out exactly, so a slow frame can't upset it. */
  function chase(at: Vector3, velocity: Vector3, target: Vector3, stiff: number, dt: number) {
    if (!dt) {
      at.copy(target);
      velocity.set(0, 0, 0);
      return;
    }
    const e = Math.exp(-stiff * dt);
    for (const axis of ['x', 'y', 'z'] as const) {
      const off = at[axis] - target[axis];
      const k = velocity[axis] + stiff * off;
      at[axis] = target[axis] + (off + k * dt) * e;
      velocity[axis] = (velocity[axis] - k * stiff * dt) * e;
    }
  }

  function moveGuide(dt: number, page: PageView | null, end: Pose) {
    const narrow = lens.width < 760;
    const stop = place.stops[Math.min(place.stops.length - 1, Math.round(page?.route ?? toStop))];
    const asleep = place.id === 'contact' && (!flight || flight.time / flight.seconds > 0.72);
    let stiff = 7;
    if (flight && !byFirefly) {
      // He's off before the camera is, and stays ahead of it on the same way.
      const lead = Math.min(flight.seconds, flight.time + 0.5 + 0.25 * Math.exp(-flight.time * 3));
      const p = flightAt(flight, end, lead);
      const nearEnd = smooth(0.55, 0.95, flight.time / flight.seconds);
      const q = blend(shown, p, 0.8);
      const at = pointAt({ ...q, pitch: shown.pitch }, lens.width * (0.5 + 0.1 * Math.sin(flight.time * 4)), lens.height * (0.42 + 0.06 * Math.cos(flight.time * 5)), 4.4, lens);
      aim.set(at.x, at.y, at.z);
      if (nearEnd > 0 && !asleep) {
        const seat = seatOf(stop, page);
        const s = pointAt(shown, narrow ? lens.width * 1.3 : seat.x, narrow ? lens.height * 0.2 : seat.y, stop.seat.away, lens);
        aim.lerp(light.at.clone().set(s.x, s.y, s.z), nearEnd);
      }
      stiff = 11;
    } else if (!asleep && !(flight && byFirefly && flight.time / flight.seconds < 0.5)) {
      // On a phone there's no room beside the words, so he only shows up to lead the way.
      const seat = narrow ? { x: lens.width * 1.35, y: lens.height * 0.16 } : seatOf(stop, page);
      const s = pointAt(shown, seat.x, seat.y, stop.seat.away, lens);
      aim.set(s.x, s.y, s.z);
    }
    if (asleep || (flight && byFirefly && flight.time / flight.seconds < 0.5)) {
      aim.copy(perch);
      stiff = bird.at.distanceTo(perch) > 3 ? 5 : 3.2;
    }
    if (!seated || (byFirefly && flight && flight.time / flight.seconds >= 0.5 && bird.at.distanceTo(perch) < 0.6)) {
      // The first time he's seen, and the morning after a night, he comes in from above.
      if (seated) {
        const s = pointAt(shown, lens.width * 1.15, -lens.height * 0.25, 5, lens);
        bird.at.set(s.x, s.y, s.z);
      } else bird.at.copy(aim);
      bird.velocity.set(0, 0, 0);
      seated = true;
    }
    chase(bird.at, bird.velocity, aim, stiff, dt);
    const sleepy = asleep && bird.at.distanceTo(perch) < 0.35 ? 1 : 0;
    bird.rest = dt ? bird.rest + (sleepy - bird.rest) * (1 - Math.exp(-dt * 1.6)) : sleepy;
    // He looks towards what the page is about, and now and then at the visitor.
    const glance = Math.sin(clock * 0.37) > 0.55;
    const look = glance ? shown : pointAt(shown, lens.width * 0.5, lens.height * 0.5, 7, lens);
    bird.face.set(look.x, look.y, look.z);
    guide.set(bird);
    guide.group.visible = frustum.intersectsSphere(ball.set(bird.at, 0.9));
  }

  // ---- the firefly that leads the way at night, and the star it becomes ----

  let sent: { from: Vector3; time: number } | null = null;
  let star = false;
  const spot = new Vector3();
  function moveLight(dt: number, end: Pose) {
    let glow = 0;
    if (flight && byFirefly) {
      const p = flightAt(flight, end, Math.min(flight.seconds, flight.time + 0.45));
      const at = pointAt(blend(shown, p, 0.75), lens.width * (0.52 + 0.08 * Math.sin(flight.time * 5)), lens.height * (0.46 + 0.07 * Math.cos(flight.time * 4)), 4, lens);
      spot.set(at.x, at.y, at.z);
      chase(light.at, light.velocity, spot, 9, dt);
      glow = smooth(0, 0.08, flight.time / flight.seconds) * (1 - smooth(0.62, 0.9, flight.time / flight.seconds));
      lantern.star(0);
    } else if (sent || star) {
      // Up from the form in a long curve, and out among the stars.
      const k = sent ? clamp(sent.time / 4.6) : 1;
      if (sent) {
        sent.time += dt || 9;
        if (sent.time >= 4.6) {
          sent = null;
          star = true;
          options.onSound('star');
        }
      }
      const home = placeOf('contact').stops[0].pose;
      const top = pointAt(home, lens.width * (lens.width < 760 ? 0.72 : 0.63), lens.height * 0.15, 90, lens);
      if (k < 1) {
        const e = k * k * (3 - 2 * k);
        const from = sent?.from ?? spot;
        light.at.set(mix(from.x, top.x, e ** 2.4) + Math.sin(k * 7) * 0.3 * (1 - k), mix(from.y, top.y, e ** 1.5) + 1.4 * Math.sin(Math.PI * Math.min(1, k * 1.6)) * (1 - k), mix(from.z, top.z, e ** 2.4));
      } else light.at.set(top.x, top.y, top.z);
      lantern.star(smooth(0.7, 1, k));
      glow = smooth(0.35, 0.9, night);
    }
    light.glow = dt ? light.glow + (glow - light.glow) * (1 - Math.exp(-dt * 9)) : glow;
    lantern.set(light.at, light.glow);
    lantern.group.visible = light.glow > 0.01;
  }

  // ---- leaves, pods and flowers ----

  /** 0 is rolled up, 1 is open. A leaf rolls up again behind whoever moves on, so that it opens anew each time. */
  const openness: number[] = PROJECTS.map(() => 0);
  let held: number | null = null;
  let arrived = 0;

  function moveLeaves(dt: number, page: PageView | null) {
    PROJECTS.forEach(({ id }, i) => {
      const leaf = garden.leaves[i];
      if (!leaf) return;
      const route = page?.route ?? toStop;
      // The end of a project's page looks out on the next project's leaf.
      const before = i > 0 && place.id === `work/${PROJECTS[i - 1].id}`;
      const here = (place.id === 'work' && Math.abs(route - i) < 0.42) || (place.id === `work/${id}` && route < 0.5) || (before && route > 1.6);
      const landing = !flight || flight.time / flight.seconds > 0.5;
      if (here && landing) void picture(i);
      // On the way to a leaf that's already open, it stays open.
      const goal = here ? (landing ? 1 : openness[i]) : 0;
      if (openness[i] !== goal) {
        // It starts slowly, and the last of it settles. It rolls up faster than it opens.
        openness[i] = dt ? (goal ? Math.min(1, openness[i] + dt / 2.4) : Math.max(0, openness[i] - dt / 1.3)) : goal;
        leaf.open(openness[i] < 1 ? 1 - (1 - openness[i]) ** 1.7 * (1 + 0.7 * openness[i]) : 1);
      } else if (openness[i] === 1) leaf.open(1);
      const ink = textures[i] && openness[i] > 0.55 ? 1 : 0;
      inks[i] = dt ? clamp(inks[i] + (ink ? dt / 0.55 : -dt)) : ink;
      leaf.picture(inks[i]);
      if ((place.id === 'work' && Math.abs(route - i) < 1.5) || (before && route > 0.5)) void picture(i);
    });
  }

  const hung = new Vector3();
  let hungFor = '';
  function movePods(page: PageView | null) {
    const { pods } = garden.own;
    if (!pods || place.id !== 'about' || !page) return;
    const boxes = [0, 1, 2, 3].map((i) => page.slots.get(`pod-${i}`));
    const key = boxes.map((b) => b && `${b.x | 0},${b.y | 0},${b.height | 0}`).join() + lens.width + lens.height;
    if (key !== hungFor && boxes[0]) {
      hungFor = key;
      const pose = place.stops[2].pose;
      boxes.forEach((box, i) => {
        if (!box) return;
        const at = pointAt(pose, box.x, box.y, PODS_AWAY, lens);
        const size = (box.height * 0.84 * PODS_AWAY) / focal(lens) / 0.78;
        pods.place(i, hung.set(at.x, at.y, at.z), size, Math.max(36.1, at.y + 1));
      });
    }
    for (let i = 0; i < 4; i++) pods.open(i, held === i ? 1 : 0);
  }

  let bloomFor = '';
  /** How much of the night flowers' branch has grown. */
  let branched = 0;
  function moveFlowers(dt: number, page: PageView | null) {
    const { flowers } = garden.own;
    if (!flowers) return;
    if (place.id === 'contact' && page) {
      const boxes = PROJECTS.map((_, i) => page.slots.get(`flower-${i}`));
      const key = boxes.map((b) => b && `${b.x | 0},${b.y | 0},${b.height | 0}`).join() + lens.width + lens.height;
      if (key !== bloomFor && boxes[0]) {
        bloomFor = key;
        const pose = place.stops[0].pose;
        boxes.forEach((box, i) => {
          if (!box) return;
          const at = pointAt(pose, box.x, box.y, FLOWERS_AWAY, lens);
          flowers.place(i, hung.set(at.x, at.y, at.z), (box.height * 1.06 * FLOWERS_AWAY) / focal(lens) / 0.95);
        });
      }
    }
    // The branch grows out as night falls and draws back as day breaks. It was simply there or not once, and that showed.
    const due = bloomFor ? smooth(0.15, 0.8, night) : 0;
    branched = dt ? branched + (due - branched) * (1 - Math.exp(-dt * 4.5)) : due;
    flowers.grow(branched);
    flowers.group.visible &&= branched > 0.004;
    // They open one after another once somebody has arrived, for every project that was read.
    PROJECTS.forEach(({ id }, i) => flowers.open(i, place.id === 'contact' && visited().has(`work/${id}`) && (still || arrived > 0.5 + i * 0.35) ? 1 : 0));
  }

  // ---- names beside things ----

  const tags = new Map<string, { node: HTMLElement; seen: number }>();
  let round = 0;
  function tag(key: string, lines: readonly [string, string?], kind: string, x: number, y: number, strength = 1) {
    let it = tags.get(key);
    if (!it) {
      const node = document.createElement('span');
      node.className = kind;
      lines.forEach((line, i) => line && node.appendChild(document.createElement(i ? 'i' : 'b')).append(line));
      names.append(node);
      it = { node, seen: round };
      tags.set(key, it);
    }
    it.seen = round;
    it.node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    it.node.style.opacity = strength.toFixed(2);
  }
  const from = new Vector3();
  function writeNames(page: PageView | null) {
    round++;
    const settled = !flight && page && Math.abs(page.off) < 0.5;
    if (place.id === 'experience' && settled && garden.own.giant) {
      // Every ring has its year.
      for (const { year, at } of garden.own.giant.marks) {
        from.copy(at).applyMatrix4(garden.own.giant.group.matrixWorld);
        const p = project(shown, from, lens);
        // On a small screen longer words scroll up over the tree, and a year would lie on top of them.
        if (page.words.some(([l, t, r, bottom]) => p.x > l - 20 && p.x < r + 20 && p.y > t - 12 && p.y < bottom + 12)) continue;
        tag(`year-${year}`, [String(year)], 'year', p.x, p.y);
      }
    }
    if (notes && settled) {
      for (const { object, creature } of garden.items) {
        if (!creature || !object.visible || !creature.bodies.length) continue;
        const b = creature.bodies[0];
        from.set(b.x, b.y, b.z).applyMatrix4(creature.group.matrixWorld);
        const p = project(shown, from, lens);
        const inWords = page.words.some(([l, t, r, bottom]) => p.x > l - 120 && p.x < r + 10 && p.y > t - 10 && p.y < bottom + 50);
        if (p.away < 0.5 || p.away > 60 || p.x < 20 || p.x > lens.width - 190 || p.y < 90 || p.y > lens.height - 60 || inWords) continue;
        const r = clamp((b.r * focal(lens)) / p.away, 18, 130);
        tag(creature.latin, [creature.name, creature.latin], 'species', p.x + r * 0.75, p.y + r * 0.6);
      }
      if (guide.group.visible && place.id !== 'contact' && lens.width >= 760) {
        const p = project(shown, bird.at, lens);
        tag('guide', ['Crimson topaz', 'Topaza pella'], 'species', p.x + 44, p.y + 26);
      }
    }
    for (const [key, { node, seen }] of tags)
      if (seen !== round) {
        node.remove();
        tags.delete(key);
      }
  }

  // ---- one frame ----

  const frustum = new Frustum();
  const both = new Matrix4();
  const ball = new Sphere();
  const scare = new Vector4(0, 0, -1, 0);
  let pointer: { x: number; y: number } | null = null;
  let alarm = 0;
  const world: Frame = { time: 0, dt: 0, eye: new Vector3(), scare, balls: [], night: 0 };
  const own: Frame = { time: 0, dt: 0, eye: new Vector3(), scare: new Vector4(), balls: [], night: 0 };
  const guard = { x: 0, y: 0, z: 0, r: 0.45 };
  const ownGuard = { ...guard };
  const ownBalls = [ownGuard];
  const inverse = new Matrix4();
  const direction = new Vector3();

  /** Everything an animal is told is in the coordinates of its own home. */
  function local(creature: Creature): Frame {
    const home = creature.group.parent ?? creature.group;
    inverse.copy(home.matrixWorld).invert();
    own.time = world.time;
    own.dt = world.dt;
    own.night = world.night;
    own.eye.copy(world.eye).applyMatrix4(inverse);
    direction.set(scare.x, scare.y, scare.z).transformDirection(inverse);
    own.scare.set(direction.x, direction.y, direction.z, scare.w);
    direction.set(guard.x, guard.y, guard.z).applyMatrix4(inverse);
    ownGuard.x = direction.x;
    ownGuard.y = direction.y;
    ownGuard.z = direction.z;
    own.balls = ownBalls;
    return own;
  }

  function see() {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(both.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const eye = world.eye;
    const above = air.uniforms.uAbove.value;
    for (const item of garden.items) {
      const { center, radius } = item.ball;
      if (!done.has(item.zone)) {
        item.object.visible = false;
        continue;
      }
      // What is deep in the mist is the mist, so it needn't be drawn.
      const away = Math.hypot(Math.hypot(center.x - eye.x, center.z - eye.z), (center.y - eye.y) * 0.7) - radius;
      // From above, whatever doesn't reach out of the lake of mist is under it, and under the crowns as well.
      const sunk = above > 0.97 && (item.top ?? center.y + radius) < 39;
      item.object.visible = radius > 900 || (!sunk && Math.exp(-Math.max(0, away - 3) * thick) > 0.025 && frustum.intersectsSphere(item.ball));
      if (!item.object.visible) continue;
      // The nearest is painted first, so that what it hides costs nothing. The sky comes last, at 50.
      const turn = Math.round(clamp(away, 0, 45));
      for (const mesh of solids(item)) mesh.renderOrder = turn;
    }
  }
  const solid = new WeakMap<Item, Mesh[]>();
  /** The meshes of an item that hide what's behind them. */
  function solids(item: Item) {
    let found = solid.get(item);
    if (!found) {
      const list: Mesh[] = [];
      item.object.traverse((o) => {
        const mesh = o as Mesh;
        if (mesh.isMesh && ![mesh.material].flat().some((m) => m.transparent)) list.push(mesh);
      });
      solid.set(item, (found = list));
    }
    return found;
  }

  function draw(now: number) {
    const passed = before ? Math.min(0.05, Math.max(0, (now - before) / 1000)) : 1 / 60;
    before = now;
    const dt = still ? 0 : passed;
    clock += dt;
    const page = view();
    const here = page && page.id === to ? page : null;
    if (here) {
      asked = wanted(placeOf(to), here);
      over = Math.min(1, over + passed / 0.55);
    }
    const end = asked && over >= 1 ? asked : blend(guessed, asked ?? guessed, smooth(0, 1, over * (asked ? 1 : 0)));

    // ---- the camera ----
    let roll = 0;
    let next: Pose;
    if (flight) {
      flight.time += passed;
      const p = flightAt(flight, end, flight.time);
      roll = p.roll;
      next = p;
      const share = flight.time / flight.seconds;
      const k = smooth(0.08, 0.92, share);
      night = mix(flight.night, place.night, k);
      thick = mix(flight.thick, place.thick, k);
      options.onProgress(share);
      if (share >= 1) flight = null;
    } else {
      // The wheel moves the page in steps. The camera glides over them, but never far behind, because pictures hang on it.
      next = dt ? blend(shown, end, 1 - Math.exp(-passed * 17)) : { ...end };
      night = place.night;
      thick = place.thick;
    }
    for (const key of KEYS) speed[key] = passed ? (key === 'yaw' ? turnTo(shown.yaw, next.yaw) : next[key] - shown[key]) / passed : 0;
    for (const key of KEYS) shown[key] = next[key];
    arrived = place.id === 'contact' && !flight ? arrived + passed : flight && flight.time / flight.seconds > 0.8 ? arrived + passed : 0;
    camera.position.set(shown.x, shown.y, shown.z);
    camera.rotation.set(shown.pitch, shown.yaw, roll);

    // ---- light and weather ----
    const u = air.uniforms;
    u.uTime.value = clock;
    u.uEye.value.copy(camera.position);
    world.eye.copy(camera.position);
    if (Math.abs(u.uNight.value - night) > 1e-4 || !before) air.setNight(night);
    u.uAbove.value = smooth(40.5, 46, shown.y);
    // Going through the top of the mist is like going through a cloud.
    const surface = Math.exp(-(((shown.y - 41.6) / 2) ** 2));
    u.uThick.value = thick + (flight ? 0.14 * surface : 0);
    // The sun goes round with the camera, always ahead and to the right, so that leaves are lit from behind wherever you look.
    const round = shown.yaw + 0.55;
    u.uSun.value.set(-Math.sin(round) * 0.86, 0.5, -Math.cos(round) * 0.86).normalize();
    // A place that isn't grown yet stays behind the mist.
    const hide = (flight ? flight.time / flight.seconds > 0.45 : true) && !isReady(to) ? 1 : 0;
    // Somebody who scrolls down faster than it grows is waiting for it now.
    if (hide) for (const zone of zonesFor(to, stopIn(to))) if (!hurried.has(zone)) void growZone(zone, true);
    veil += (hide - veil) * (1 - Math.exp(-passed * (hide ? 6 : 3.2)));
    u.uVeil.value = Math.max(veil > 0.004 ? veil : 0, flash);
    flash = Math.max(0, flash - passed * 4.5);
    ink += ((notes ? 1 : 0) - ink) * (1 - Math.exp(-passed * (still ? 30 : 4)));
    u.uInk.value = ink < 0.004 ? 0 : ink > 0.996 ? 1 : ink;
    settleBehind(page, passed);

    see();
    world.time = clock;
    world.dt = dt;
    world.night = night;
    alarm = pointer ? Math.min(1, alarm + passed * 4) : Math.max(0, alarm - passed * 2);
    if (pointer) {
      const p = pointAt(shown, pointer.x, pointer.y, 1, lens);
      scare.set(p.x - shown.x, p.y - shown.y, p.z - shown.z, alarm);
    } else scare.w = alarm;
    guard.x = bird.at.x;
    guard.y = bird.at.y;
    guard.z = bird.at.z;

    moveGuide(dt, here, end);
    moveLight(dt, end);
    moveLeaves(dt, here);
    movePods(here);
    moveFlowers(dt, here);
    garden.own.giant?.light(place.id === 'experience' ? (here ? here.route : toStop) : 0);

    for (const item of garden.items) {
      if (!item.object.visible || !item.step) continue;
      item.step(item.creature ? local(item.creature) : world);
    }
    guide.step?.(world);
    motes.step?.(world);
    drops.step?.(world);
    lantern.step?.(world);
    sky.step?.(world);
    const rush = flight ? clamp(Math.hypot(speed.x, speed.y, speed.z) / 26) * (1 - Math.min(1, veil)) : 0;
    brush.set(still ? 0 : rush, clamp(speed.yaw / 2, -1, 1));
    brush.step?.(world);
    writeNames(here);

    if (finish) finish.draw(scene, camera, passed);
    else renderer.render(scene, camera);
  }

  const calmInk = new Vector3();
  let calm = 0;
  /** A wash of plain mist settles behind the words, wherever they are. */
  function settleBehind(page: PageView | null, passed: number) {
    const u = air.uniforms;
    const wide = lens.width;
    const gone = flight && flight.time / flight.seconds < 0.5;
    const goal = page && !gone && page.words.length ? 1 - smooth(0.25, 0.8, Math.abs(page.off)) : 0;
    calm = passed ? calm + (goal - calm) * (1 - Math.exp(-passed * (goal ? 5 : 11))) : goal;
    const scale = air.uniforms.uScreen.value.y / lens.height;
    const sheet = CALM[place.id === 'contact' ? 'contact' : place.ink];
    calmInk.set(...(sheet.colour as [number, number, number]));
    const paper = u.uInk.value; // the field notes' own colour
    calmInk.set(mix(calmInk.x, 0.961, paper), mix(calmInk.y, 0.925, paper), mix(calmInk.z, 0.847, paper));
    u.uCalm.value.set(calmInk.x, calmInk.y, calmInk.z, calm * (wide < 760 ? Math.min(1, sheet.strong + 0.06) : sheet.strong));
    // A screenshot is spared only at the stop that shows it. At the next one it hangs behind the words.
    const at = page ? Math.min(place.stops.length - 1, Math.round(page.route)) : 0;
    const shows = page && !gone && place.stops[at].fit?.what === 'leaf';
    u.uSpare.value = shows ? 1 - smooth(0.12, 0.42, Math.abs(page.route - at)) : 0;
    if (!page || gone) return;
    for (let i = 0; i < 2; i++) {
      const box = page.words[i] ?? page.words[0];
      if (!box) continue;
      const [l, t, r, b] = box;
      u.uQuiet.value[i].set(((l + r) / 2) * scale, (lens.height - (t + b) / 2) * scale, Math.max(1, (r - l) / 2 - 6) * scale, Math.max(1, (b - t) / 2 - 6) * scale);
    }
  }

  // ---- keeping up ----

  let slow = 0;
  let quick = 0;
  let readings: number[] = [];
  const meter = createFrameMeter((fps) => {
    readings.push(Math.round(fps));
    if (readings.length > 200) readings = readings.slice(-100);
    // A change of size is a hitch of its own, so it waits until the camera rests, unless things are really bad.
    if (flight && fps > 24) return;
    slow = fps < 47 ? slow + 1 : 0;
    quick = fps > 57 ? quick + 1 : 0;
    const floor = place.id.startsWith('work/') ? 5 : DENSITIES.length - 1;
    if (slow >= 2 && finish && finish.at > 0) {
      // The finishing touches go first, one by one. They fade, so nobody sees them leave.
      finish.level(finish.at - 1);
      slow = 0;
    } else if (slow >= 2 && level < floor) {
      level++;
      slow = 0;
      resize();
    } else if (quick >= 14 && level > best && raised < 2) {
      // Better is tried twice at most, so it doesn't go back and forth.
      level--;
      raised++;
      quick = 0;
      resize();
    }
  }, 45);
  let raised = 0;
  let flash = 0;

  const loop = (now: number) => {
    frameId = requestAnimationFrame(loop);
    if (lost) return;
    meter.tick(now);
    draw(now);
    if (now - told > 220) {
      told = now;
      options.onMood({ height: shown.y, night });
    }
  };
  let told = 0;

  const onLost = (e: Event) => {
    e.preventDefault();
    lost = true;
    options.onLost();
  };
  const onRestored = () => {
    lost = false;
    before = 0;
    meter.reset();
    resize();
    textures.forEach((t) => t && (t.needsUpdate = true));
    requestAnimationFrame(() => options.onFound());
  };
  const onHidden = () => {
    before = 0;
    meter.reset();
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  document.addEventListener('visibilitychange', onHidden);
  window.addEventListener('resize', resize);
  resize();
  air.setNight(night);

  /** Where a line from the eye through a place on screen meets something, and what. */
  const bodyAt = new Vector3();
  function hit(x: number, y: number) {
    const p = pointAt(shown, x, y, 1, lens);
    const ray = new Vector3(p.x - shown.x, p.y - shown.y, p.z - shown.z).normalize();
    let found: { far: number; act(): void } | null = null;
    const test = (at: Vector3, r: number, act: () => void) => {
      const to = bodyAt.copy(at).sub(camera.position);
      const far = to.dot(ray);
      if (far < 0.3 || (found && far > found.far)) return;
      // At least as large as a fingertip.
      const reach = Math.max(r * 1.15, (20 * far) / focal(lens));
      if (to.addScaledVector(ray, -far).length() < reach) found = { far, act };
    };
    for (const { object, creature } of garden.items) {
      if (!creature || !object.visible) continue;
      creature.bodies.forEach((b, i) => test(from.set(b.x, b.y, b.z).applyMatrix4(creature.group.matrixWorld), b.r, () => creature.poke?.(i)));
    }
    if (guide.group.visible) test(bird.at, 0.25, () => guide.chirp());
    if (place.id === 'about') for (let i = 0; i < 4; i++) garden.own.pods && test(garden.own.pods.at(i), 0.7, () => garden.own.pods!.shake(i));
    if (place.id.startsWith('work'))
      LEAVES.forEach((leaf, i) => test(from.set(leaf.x, leaf.y, leaf.z), 1.9, () => garden.leaves[i]?.shake()));
    return { found: found as { far: number; act(): void } | null, ray };
  }
  let shakes = 0;

  return {
    get to() {
      return to;
    },
    get flying() {
      return flight !== null;
    },
    get progress() {
      return flight ? flight.time / flight.seconds : 1;
    },
    get height() {
      return shown.y;
    },
    /** Sets off at once, from wherever the camera is and however fast it's going. */
    fly(id: PlaceId, stop = 0) {
      const next = placeOf(id);
      toStop = Math.min(stop, next.stops.length - 1);
      guessed = guess(next, toStop);
      const same = view()?.id === id;
      if (!same) asked = null;
      over = same ? 1 : 0;
      byFirefly = place.id === 'contact' && night > 0.5 && id !== 'contact';
      if (byFirefly) {
        light.at.copy(bird.at).add(new Vector3(-0.4, 0.2, 0));
        light.velocity.set(0, 0, 0);
      }
      const from0 = place.id;
      place = next;
      to = id;
      void prepare(id, true);
      if (still) {
        this.put(id, toStop);
        flash = 1;
        return;
      }
      flight = { from: { ...shown }, speed: { ...speed }, seconds: secondsFor(shown, same && asked ? asked : guessed), time: 0, night, thick, from0 };
    },
    /** There at once, without a flight. */
    put(id: PlaceId, stop = 0) {
      place = placeOf(id);
      to = id;
      toStop = Math.min(stop, place.stops.length - 1);
      flight = null;
      const page = view();
      guessed = guess(place, toStop);
      asked = page?.id === id ? wanted(place, page) : null;
      over = asked ? 1 : 0;
      Object.assign(shown, asked ?? guessed);
      Object.assign(speed, REST);
      night = place.night;
      thick = place.thick;
      byFirefly = false;
      seated = false;
      arrived = 0;
      void prepare(id, true);
    },
    /** Gets everything for the first place ready, out of sight, and says how it's going. */
    async warm(report: (step: StepId, done: number, of?: number) => void) {
      const fixed = [sky.group, motes.group, brush.group, drops.group, lantern.group, guide.group];
      const first = zonesFor(place.id, stopIn(place.id));
      report('shaders', 0);
      // Fetched from the start, while there's other work to do.
      const hung = Promise.all(picturesFor(place.id).map(picture));
      const shares = new Map<Zone | 'fixed', number>();
      const share = (part: Zone | 'fixed') => (done: number) => {
        shares.set(part, done);
        report('shaders', Math.min(first.length + 0.9, [...shares.values()].reduce((a, b) => a + b, 0)), first.length + 1);
      };
      // All at once: the driver mixes the shaders of one part while the next is still growing.
      await Promise.all([rehearse(fixed, () => true, share('fixed')), finish?.warm(), ...first.map((zone) => growZone(zone, true, share(zone)))]);
      report('shaders', 1);
      report('pictures', 0);
      await hung;
      report('pictures', 1);
      // The first frames are always the slowest. Nobody sees these.
      for (let i = 0; i < 3; i++) {
        draw(performance.now());
        report('rehearse', i + 1, 3);
        await new Promise((next) => setTimeout(next, 0));
      }
    },
    start() {
      if (running) return;
      running = true;
      before = 0;
      frameId = requestAnimationFrame(loop);
      // The rest of the forest grows while nobody is waiting for it.
      const idle = () => new Promise<void>((next) => ('requestIdleCallback' in window ? requestIdleCallback(() => next(), { timeout: 1500 }) : setTimeout(next, 200)));
      void (async () => {
        const grow = async (zones: readonly Zone[]) => {
          for (const zone of zones) {
            if (done.has(zone)) continue;
            await idle();
            if (!running) return;
            await growZone(zone, false);
          }
        };
        // What's further down this page comes first, then the rest of the sky, which can be seen from anywhere above the crowns.
        await grow(zonesFor(place.id, place.stops.length - 1));
        await sky.complete((whole) => rehearse([whole], () => true));
        await grow(['trees', 'under', 'crown', 'floor']);
        for (let i = 0; i < PROJECTS.length; i++) {
          await idle();
          if (!running) return;
          await picture(i);
        }
      })();
    },
    ready: (id: PlaceId) => void prepare(id, true),
    setStill(next: boolean) {
      still = next;
      if (next && flight) this.put(place.id, toStop);
    },
    setNotes(next: boolean) {
      notes = next;
    },
    point(x: number | null, y = 0) {
      pointer = x === null ? null : { x, y };
    },
    tap(x: number, y: number) {
      if (flight) return;
      const { found, ray } = hit(x, y);
      if (found) {
        found.act();
        options.onSound('drop');
        return;
      }
      // Leaves, then. Whatever is there shivers and lets its water go.
      const at = new Vector3().copy(camera.position).addScaledVector(ray, 7.5);
      air.uniforms.uShake.value[shakes++ % 3].set(at.x, at.y, at.z, clock);
      if (shown.y < 46 || at.y < 50) drops.burst(at);
      options.onSound('drop');
    },
    pod(which: number | null) {
      held = which;
    },
    /** A message was really sent, from this place on the screen. */
    star(x: number, y: number) {
      const p = pointAt(shown, x, y, 4, lens);
      sent = { from: new Vector3(p.x, p.y, p.z), time: 0 };
      light.at.copy(sent.from);
    },
    /** For the checks: the things themselves. */
    inside: { scene, renderer, garden, sky, motes, guide, finish, setLevel: (n: number) => { level = n; resize(); } },
    /** For the checks: what's being drawn, and how fast. */
    report: () => ({ place: place.id, pose: { ...shown }, flying: flight !== null, night, density: DENSITIES[level], quality: air.quality, finish: finish?.at ?? 0, fps: readings.slice(), ...renderer.info.render, memory: { ...renderer.info.memory }, programs: renderer.info.programs?.length, ready: isReady(to), zones: [...done], guide: { ...project(shown, bird.at, lens), rest: bird.rest } }),
    dispose() {
      running = false;
      cancelAnimationFrame(frameId);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('resize', resize);
      tags.forEach(({ node }) => node.remove());
      garden.dispose();
      for (const part of [sky, motes, brush, drops, lantern, guide]) part.dispose?.();
      textures.forEach((t) => t?.dispose());
      tiny.dispose();
      finish?.dispose();
      renderer.dispose();
    },
  };
}
export type World = Awaited<ReturnType<typeof createWorld>>;

/** What the mist behind the words is painted with, and how thickly. */
const CALM = {
  dark: { colour: [0.945, 0.915, 0.82], strong: 0.72 },
  pale: { colour: [0.165, 0.24, 0.2], strong: 0.78 },
  contact: { colour: [0.085, 0.175, 0.21], strong: 0.7 },
};

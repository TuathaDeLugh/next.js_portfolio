import { CustomBlending, DoubleSide, OneFactor, ShaderMaterial, ZeroFactor } from 'three';
import type { Air } from '../kit';
import { picturesOf } from './pictures';

const materials = new WeakMap<Air, Map<string, ShaderMaterial>>();

interface Recipe {
  vertexShader: string;
  fragmentShader: string;
  uniforms?: Record<string, { value: unknown }>;
  /** Its edges fade instead of ending in steps, where the graphics card is quick enough. Needs alpha to be how much of a pixel it covers. */
  soft?: boolean;
}

/** One material of each sort, so nothing is compiled twice. */
export function shared(air: Air, name: string, make: () => Recipe) {
  let all = materials.get(air);
  if (!all) materials.set(air, (all = new Map()));
  let material = all.get(name);
  if (!material) {
    const { vertexShader, fragmentShader, uniforms, soft: wanted = false } = make();
    // Soft edges cost a built-in chip a millisecond or more, so there they're cut.
    const soft = wanted && air.quality === 'rich';
    material = new ShaderMaterial({
      uniforms: { ...air.uniforms, ...picturesOf(air), ...uniforms },
      side: DoubleSide,
      vertexShader,
      fragmentShader,
      defines: air.quality === 'rich' ? { RICH: '' } : {},
      alphaToCoverage: soft,
      // The colour replaces what's there, but the canvas stays opaque, or the page would shine through the edges.
      ...(soft && { blending: CustomBlending, blendSrc: OneFactor, blendDst: ZeroFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneFactor }),
    });
    all.set(name, material);
  }
  return material;
}

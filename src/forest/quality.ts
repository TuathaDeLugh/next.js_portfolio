/** How much there is to see. `plain` is for built-in graphics and phones, and `rich` for a graphics card of its own. */
export type Quality = 'plain' | 'rich';

/** Cards that draw many times faster than the chip in an ordinary laptop. Whatever isn't known here is treated as ordinary. */
const STRONG = [/\bRTX\b/i, /\bGTX (9[6-9]|1[06-9])\d/i, /\bRadeon\b.*\b(RX|Pro W?[5-9])/i, /\bArc\b.*\b[AB][5-9]\d\d\b/i, /\bApple M\d+ (Pro|Max|Ultra)\b/i];
/** Chips with a strong name that are made for thin laptops. */
const WEAK = [/\bMX\d/i, /\bRadeon\(?T?M?\)? Graphics\b/i, /\bSwiftShader\b/i, /\bllvmpipe\b/i, /\bMicrosoft Basic\b/i];

/** `chip` is what the browser calls the graphics chip. Plain is always safe, so it's the answer whenever there's a doubt. */
export function qualityFor(chip: string, { small, asked }: { small: boolean; asked?: string | null }): Quality {
  if (asked === 'rich' || asked === 'plain') return asked;
  if (small || WEAK.some((name) => name.test(chip))) return 'plain';
  return STRONG.some((name) => name.test(chip)) ? 'rich' : 'plain';
}

export function chipOf(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  const names = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
}

/**
 * Text styles: an ordered stack of layers, drawn back to front. All sizes
 * are in ems (multiples of the font size), so a style scales with the
 * auto-fitted text. Styles are independent of any animation category;
 * future effects animate these properties.
 *
 * @typedef {string | { type: 'linear-gradient', angle: number, stops: Array<[number, string]> }} Paint
 *   A gradient spans the text block; `angle` follows CSS (0 = to top, 90 = to right).
 * @typedef {(
 *   | { type: 'shadow', color: string, blurEm: number, offsetXEm: number, offsetYEm: number }
 *   | { type: 'glow', color: string, blurEm: number, passes: number }
 *   | { type: 'stroke', paint: Paint, widthEm: number }
 *   | { type: 'fill', paint: Paint }
 * )} TextLayer
 * @typedef {{ opacity: number, layers: ReadonlyArray<TextLayer> }} TextStyle
 */

const clamp01 = (value) => Math.min(1, Math.max(0, Number(value) || 0))

// canvas shadowBlur is a Gaussian with σ = blur / 2; its visible reach is ~1.2 × blur.
const BLUR_REACH = 1.2

/**
 * Build a style from simple options. Pass `layers` to supply a fully
 * custom stack instead (multi-layer text).
 *
 * @param {{
 *   color?: string,
 *   opacity?: number,
 *   shadow?: boolean,
 *   glow?: number,
 *   glowColor?: string,
 *   outline?: { color: string, widthEm?: number } | null,
 *   gradient?: { angle: number, stops: Array<[number, string]> } | null,
 *   layers?: TextLayer[],
 * }} [options] `glow` is an intensity from 0 to 1.
 * @returns {TextStyle}
 */
export function createTextStyle({
  color = '#ffffff',
  opacity = 1,
  shadow = false,
  glow = 0,
  glowColor,
  outline = null,
  gradient = null,
  layers,
} = {}) {
  if (layers) return Object.freeze({ opacity: clamp01(opacity), layers: Object.freeze([...layers]) })

  const stack = []
  if (shadow) stack.push({ type: 'shadow', color: 'rgba(0, 0, 0, 0.6)', blurEm: 0.12, offsetXEm: 0.03, offsetYEm: 0.06 })
  const g = clamp01(glow)
  if (g > 0) stack.push({ type: 'glow', color: glowColor ?? color, blurEm: 0.06 + 0.34 * g, passes: g >= 0.66 ? 2 : 1 })
  if (outline) stack.push({ type: 'stroke', paint: outline.color, widthEm: outline.widthEm ?? 0.06 })
  stack.push({ type: 'fill', paint: gradient ? { type: 'linear-gradient', ...gradient } : color })
  return Object.freeze({ opacity: clamp01(opacity), layers: Object.freeze(stack) })
}

/**
 * How far (in ems) the style draws beyond the glyph outlines. Layout
 * reserves this inside the safe area so effects are never clipped.
 * @param {TextStyle} style
 */
export function effectPaddingEm(style) {
  let pad = 0
  for (const layer of style.layers) {
    if (layer.type === 'shadow') {
      pad = Math.max(pad, Math.max(Math.abs(layer.offsetXEm), Math.abs(layer.offsetYEm)) + layer.blurEm * BLUR_REACH)
    } else if (layer.type === 'glow') {
      pad = Math.max(pad, layer.blurEm * BLUR_REACH)
    } else if (layer.type === 'stroke') {
      pad = Math.max(pad, layer.widthEm / 2)
    }
  }
  return pad
}

/**
 * Ready-made styles for future effects and themes. Each takes the base
 * text color and returns options for `createTextStyle`.
 */
export const TEXT_STYLE_PRESETS = Object.freeze({
  normal: (color) => ({ color }),
  shadow: (color) => ({ color, shadow: true }),
  glow: (color) => ({ color, glow: 0.6 }),
  outline: (color) => ({ color, outline: { color: '#ffffff', widthEm: 0.06 } }),
  gradient: () => ({
    gradient: {
      angle: 180,
      stops: [
        [0, '#ffe2a1'],
        [0.5, '#f5c451'],
        [1, '#e3a03a'],
      ],
    },
    glow: 0.3,
    glowColor: '#f5c451',
  }),
  layered: (color) => ({
    layers: [
      { type: 'shadow', color: 'rgba(0, 0, 0, 0.55)', blurEm: 0.1, offsetXEm: 0.04, offsetYEm: 0.08 },
      { type: 'glow', color, blurEm: 0.3, passes: 1 },
      { type: 'stroke', paint: '#ffffff', widthEm: 0.1 },
      { type: 'stroke', paint: '#8b5cf6', widthEm: 0.05 },
      { type: 'fill', paint: color },
    ],
  }),
})

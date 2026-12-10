// Color helpers. Use at setup time; per-frame alpha goes through
// ctx.globalAlpha so frame loops don't build color strings.

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

const toHex = (v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')
export const rgbToHex = ({ r, g, b }) => `#${toHex(r)}${toHex(g)}${toHex(b)}`

/** Mix two hex colors, t = 0 → a, 1 → b. */
export function mix(a, b, t) {
  const x = hexToRgb(a)
  const y = hexToRgb(b)
  return rgbToHex({ r: x.r + (y.r - x.r) * t, g: x.g + (y.g - x.g) * t, b: x.b + (y.b - x.b) * t })
}

export const lighten = (hex, t) => mix(hex, '#ffffff', t)
export const darken = (hex, t) => mix(hex, '#000000', t)

export function rgba(hex, alpha) {
  const { r, g, b } = hexToRgb(hex)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

/** `count` evenly spaced, saturated hues as hex. */
export function rainbow(count, saturation = 0.9, lightness = 0.6, offset = 0) {
  return Array.from({ length: count }, (_, i) => hslToHex((offset + i / count) % 1, saturation, lightness))
}

export function hslToHex(h, s, l) {
  const f = (n) => {
    const k = (n + h * 12) % 12
    const a = s * Math.min(l, 1 - l)
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
  }
  return rgbToHex({ r: f(0) * 255, g: f(8) * 255, b: f(4) * 255 })
}

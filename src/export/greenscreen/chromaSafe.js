/**
 * Green-screen compositing with chroma-key safety (Green Screen MP4 only).
 *
 * The scene is rendered on a transparent canvas as usual, then each frame is
 * composited here over exact #00FF00. Where nothing is drawn the output is
 * exactly (0, 255, 0); everything is opaque.
 *
 * Chroma keyers remove pixels whose colour lies close to the key in the
 * chroma plane (hue and saturation, largely independent of brightness).
 * Green content in the animation (leaves, neon laser, green sparks, green
 * text) would be keyed out with the background, so in this export only its
 * hue is turned away from the key green: brightness (luma) and saturation
 * (chroma magnitude) are kept and only the hue angle relative to the key is
 * remapped. Greens from −75° (yellow side) up to +12° (slightly bluish) go
 * to the yellow side, [−75°, −50°] (lime / olive, natural for leaves);
 * clearly bluish greens (+12° … +75°, e.g. neon mint) go to [+50°, +75°]
 * (aqua). Both maps are continuous at ±75°. Colours ≥ 75° away from the key,
 * and near-grey colours, are untouched. The preview and other formats are
 * not affected: this runs on the export worker's copy of each frame.
 */

/** The key colour. */
export const CHROMA_GREEN = Object.freeze([0, 255, 0])
export const CHROMA_GREEN_HEX = '#00ff00'

/** Minimum hue distance (degrees, BT.709 Cb/Cr plane) kept between content and the key. */
export const MIN_KEY_ANGLE = 50
/** Hue distance (degrees) beyond which colours are left as they are. */
export const SAFE_ANGLE = 75
/** Signed hue angle (degrees) splitting greens sent to the yellow side from those sent to the cyan side. */
const SIDE_SPLIT = 12
/** Chroma (relative to the key's) below which colours are left as they are; full effect from RAMP_END. */
const RAMP_START = 0.08
const RAMP_END = 0.16

// BT.709 (full range) luma / chroma.
const KR = 0.2126
const KB = 0.0722
const KG = 1 - KR - KB
const CB_SCALE = 2 * (1 - KB) // 1.8556
const CR_SCALE = 2 * (1 - KR) // 1.5748

const toYCC = (r, g, b) => {
  const y = KR * r + KG * g + KB * b
  return [y, (b - y) / CB_SCALE, (r - y) / CR_SCALE]
}
const [, KEY_CB, KEY_CR] = toYCC(...CHROMA_GREEN)
const KEY_ANGLE = Math.atan2(KEY_CR, KEY_CB)
const KEY_CHROMA = Math.hypot(KEY_CB, KEY_CR)
const DEG = Math.PI / 180

/**
 * Hue distance from the key (degrees, signed: <0 towards yellow/red, >0 towards
 * cyan/blue) and chroma relative to the key's, for an sRGB colour.
 */
export function keyDistance(r, g, b) {
  const [, cb, cr] = toYCC(r, g, b)
  let angle = (Math.atan2(cr, cb) - KEY_ANGLE) / DEG
  if (angle > 180) angle -= 360
  if (angle < -180) angle += 360
  return { angle, chroma: Math.hypot(cb, cr) / KEY_CHROMA }
}

/**
 * Chroma-safe version of one colour (writes into `out`, returns it).
 * Identity for colours far from the key or nearly grey.
 */
export function chromaSafeColor(r, g, b, out = [0, 0, 0]) {
  const [y, cb, cr] = toYCC(r, g, b)
  const chroma = Math.hypot(cb, cr)
  const rel = chroma / KEY_CHROMA
  let angle = (Math.atan2(cr, cb) - KEY_ANGLE) / DEG
  if (angle > 180) angle -= 360
  if (angle < -180) angle += 360
  const dist = Math.abs(angle)
  if (dist >= SAFE_ANGLE || rel <= RAMP_START) {
    out[0] = r
    out[1] = g
    out[2] = b
    return out
  }
  // Yellow side: [−SAFE, SPLIT] → [−SAFE, −MIN]; cyan side: (SPLIT, SAFE] → [MIN, SAFE].
  const span = SAFE_ANGLE - MIN_KEY_ANGLE
  const mapped =
    angle <= SIDE_SPLIT
      ? -SAFE_ANGLE + ((angle + SAFE_ANGLE) * span) / (SAFE_ANGLE + SIDE_SPLIT)
      : MIN_KEY_ANGLE + ((angle - SIDE_SPLIT) * span) / (SAFE_ANGLE - SIDE_SPLIT)
  const weight = Math.min(1, (rel - RAMP_START) / (RAMP_END - RAMP_START)) // fade in for near-greys
  const theta = KEY_ANGLE + (angle + (mapped - angle) * weight) * DEG
  const ncb = Math.cos(theta) * chroma
  const ncr = Math.sin(theta) * chroma
  out[0] = clamp255(y + CR_SCALE * ncr)
  out[2] = clamp255(y + CB_SCALE * ncb)
  out[1] = clamp255((y - KR * (y + CR_SCALE * ncr) - KB * (y + CB_SCALE * ncb)) / KG)
  return out
}

const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v))

/**
 * Composite a transparent RGBA frame (straight alpha, as from getImageData)
 * over #00FF00 in place, applying the chroma-safe colour shift to content.
 * Every output pixel is opaque; pixels with alpha 0 become exactly (0, 255, 0).
 *
 * @param {Uint8ClampedArray} data RGBA
 * @returns {{ adjusted: number }} number of content pixels whose colour was shifted
 */
export function compositeOverChromaGreen(data) {
  const [gr, gg, gb] = CHROMA_GREEN
  const safe = [0, 0, 0]
  let adjusted = 0
  let lastKey = -1 // cache: consecutive pixels often share a colour
  let lr = 0
  let lg = 0
  let lb = 0
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3]
    if (a === 0) {
      data[i] = gr
      data[i + 1] = gg
      data[i + 2] = gb
      data[i + 3] = 255
      continue
    }
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const key = (r << 16) | (g << 8) | b
    if (key !== lastKey) {
      // Quick reject: only colours where green is at least the largest channel can be near the key.
      if (g < r || g < b - 40) {
        lr = r
        lg = g
        lb = b
      } else {
        chromaSafeColor(r, g, b, safe)
        lr = safe[0]
        lg = safe[1]
        lb = safe[2]
      }
      lastKey = key
    }
    if (lr !== r || lg !== g || lb !== b) adjusted++
    if (a === 255) {
      data[i] = lr
      data[i + 1] = lg
      data[i + 2] = lb
    } else {
      // Straight-alpha "source-over" onto the opaque green, as the canvas would composite.
      const k = a / 255
      data[i] = Math.round(lr * k + gr * (1 - k))
      data[i + 1] = Math.round(lg * k + gg * (1 - k))
      data[i + 2] = Math.round(lb * k + gb * (1 - k))
      data[i + 3] = 255
    }
  }
  return { adjusted }
}

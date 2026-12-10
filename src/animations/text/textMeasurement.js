/**
 * Canvas text measurement with a bounded LRU cache.
 *
 * Create a new measurer when the font epoch changes (see fontManager):
 * cached values measured with a fallback font would otherwise linger.
 */

// Tall and deep glyphs (accents, descenders, Devanagari headline marks,
// reph, candrabindu, below-base matras) so line metrics cover any text.
const METRICS_PROBE = 'ÁÅHgjpqy|क्षिंॅर्कृॄुूँ'

export function createMeasureContext() {
  const canvas =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(1, 1)
      : Object.assign(document.createElement('canvas'), { width: 1, height: 1 })
  return canvas.getContext('2d')
}

/**
 * @typedef {{ width: number, inkLeft: number, inkRight: number }} TextMeasure
 *   `width` is the advance; `inkLeft`/`inkRight` are the drawn extents from
 *   the origin (textAlign left), which can exceed the advance (italics,
 *   overhanging glyphs).
 * @typedef {{ ascent: number, descent: number }} FontMetrics
 * @typedef {{
 *   measure: (text: string, font: string, letterSpacing?: number) => TextMeasure,
 *   fontMetrics: (font: string) => FontMetrics,
 *   readonly size: number,
 * }} TextMeasurer
 */

/**
 * @param {CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D} [ctx]
 * @param {{ maxEntries?: number }} [options]
 * @returns {TextMeasurer}
 */
export function createTextMeasurer(ctx = createMeasureContext(), { maxEntries = 2000 } = {}) {
  const cache = new Map()
  const metricsCache = new Map()
  const supportsLetterSpacing = 'letterSpacing' in ctx
  let currentFont = ''
  let currentSpacing = 0

  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'

  const apply = (font, letterSpacing) => {
    // ctx.font normalizes its value, so track what we set instead of reading it back.
    if (font !== currentFont) {
      ctx.font = font
      currentFont = font
    }
    if (supportsLetterSpacing && letterSpacing !== currentSpacing) {
      ctx.letterSpacing = `${letterSpacing}px`
      currentSpacing = letterSpacing
    }
  }

  return {
    measure(text, font, letterSpacing = 0) {
      const key = `${font}\u0000${letterSpacing}\u0000${text}`
      const hit = cache.get(key)
      if (hit) {
        // Refresh recency: re-insert at the end of the Map's order.
        cache.delete(key)
        cache.set(key, hit)
        return hit
      }
      apply(font, letterSpacing)
      const m = ctx.measureText(text)
      const result = { width: m.width, inkLeft: m.actualBoundingBoxLeft, inkRight: m.actualBoundingBoxRight }
      cache.set(key, result)
      if (cache.size > maxEntries) cache.delete(cache.keys().next().value)
      return result
    },

    fontMetrics(font) {
      let metrics = metricsCache.get(font)
      if (!metrics) {
        apply(font, 0)
        const m = ctx.measureText(METRICS_PROBE)
        metrics = {
          ascent: Math.max(m.fontBoundingBoxAscent ?? 0, m.actualBoundingBoxAscent),
          descent: Math.max(m.fontBoundingBoxDescent ?? 0, m.actualBoundingBoxDescent),
        }
        metricsCache.set(font, metrics)
      }
      return metrics
    },

    get size() {
      return cache.size
    },
  }
}

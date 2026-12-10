import { graphemes } from '@/animations/text/textUtils'

/**
 * Deterministic stand-in for canvas measurement: every grapheme cluster is
 * 0.5em wide (emoji 1em), plus letter spacing per cluster. Lets layout
 * logic be tested exactly, without a browser.
 */
export function createFakeMeasurer() {
  const sizeOf = (font) => Number(/(\d+(?:\.\d+)?)px/.exec(font)[1])
  return {
    measure(text, font, letterSpacing = 0) {
      const size = sizeOf(font)
      const clusters = graphemes(text)
      const width = clusters.reduce((w, c) => w + (/\p{Extended_Pictographic}/u.test(c) ? size : size * 0.5), 0)
      const total = width + letterSpacing * clusters.length
      return { width: total, inkLeft: 0, inkRight: total }
    },
    fontMetrics(font) {
      const size = sizeOf(font)
      return { ascent: size * 0.9, descent: size * 0.3 }
    },
    size: 0,
  }
}

export const fontForSize = (size) => `800 ${size}px test`

export const FRAME = { width: 1080, height: 1920 }

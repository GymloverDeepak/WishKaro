import {
  graphemes,
  hasComplexScript,
  normalizeText,
  softBreakSegments,
  tokenizeParagraph,
  wordSegments,
} from './textUtils'

/**
 * Text layout for a fixed frame (1080 × 1920 by default): wrapping,
 * auto-fit font size, alignment and safe-area handling.
 *
 * Pure: all measuring goes through the `measurer` argument, so the same
 * code runs in the preview, an export worker, and unit tests.
 */

const ELLIPSIS = '…'

/**
 * @typedef {{ top: number, right: number, bottom: number, left: number }} Insets
 * @typedef {{
 *   align: 'left' | 'center' | 'right',
 *   verticalAlign: 'top' | 'center' | 'bottom',
 *   maxWidthRatio: number,
 *   maxFontSize: number,
 *   minFontSize: number,
 *   lineSpacing: number,
 *   letterSpacing: number,
 *   safeArea: Insets,
 * }} LayoutSettings
 *   `maxWidthRatio`: share of the safe-area width text may use (0–1).
 *   `lineSpacing`: line height as a multiple of font size.
 *   `letterSpacing`: px; skipped on lines in joining scripts (Hindi etc.),
 *   where spacing letters apart would break the shaping.
 *
 * @typedef {{ text: string, x: number, baseline: number, width: number, inkLeft: number, inkRight: number, letterSpacing: number }} LayoutLine
 * @typedef {{
 *   empty: boolean,
 *   overflow: boolean,
 *   font: string,
 *   fontSize: number,
 *   lineHeight: number,
 *   ascent: number,
 *   descent: number,
 *   lines: LayoutLine[],
 *   block: { x: number, y: number, width: number, height: number },
 *   textBox: { x: number, y: number, width: number, height: number },
 * }} TextLayout
 *   `block` is the ink box of the laid-out text; `textBox` is the area it
 *   was fitted into (safe area minus effect padding, narrowed by maxWidthRatio).
 */

export const DEFAULT_LAYOUT_SETTINGS = Object.freeze({
  align: 'center',
  verticalAlign: 'center',
  maxWidthRatio: 1,
  maxFontSize: 120,
  minFontSize: 36,
  lineSpacing: 1.15,
  letterSpacing: 0,
  safeArea: Object.freeze({ top: 200, right: 80, bottom: 280, left: 80 }),
})

/**
 * @param {{
 *   text: string,
 *   measurer: import('./textMeasurement').TextMeasurer,
 *   fontForSize: (size: number) => string,
 *   frame: { width: number, height: number },
 *   settings?: Partial<LayoutSettings>,
 *   effectPaddingEm?: number,
 * }} input
 *   `effectPaddingEm`: how far glow/shadow/outline reach beyond the glyphs,
 *   in ems. It is reserved inside the safe area so effects aren't clipped.
 * @returns {TextLayout}
 */
export function layoutText({ text, measurer, fontForSize, frame, settings = {}, effectPaddingEm = 0 }) {
  const s = { ...DEFAULT_LAYOUT_SETTINGS, ...settings, safeArea: { ...DEFAULT_LAYOUT_SETTINGS.safeArea, ...settings.safeArea } }
  const minSize = Math.max(1, Math.round(Math.min(s.minFontSize, s.maxFontSize)))
  const maxSize = Math.max(minSize, Math.round(s.maxFontSize))
  const paragraphs = normalizeText(text).split('\n')

  if (paragraphs.every((p) => p.trim() === '')) {
    const box = textBoxFor(s, frame, 0)
    return { empty: true, overflow: false, font: fontForSize(maxSize), fontSize: maxSize, lineHeight: 0, ascent: 0, descent: 0, lines: [], block: { ...box, height: 0 }, textBox: box }
  }

  const attempt = (size) => tryLayout({ paragraphs, size, s, frame, measurer, fontForSize, effectPaddingEm })

  // Largest size that fits: binary search, then confirm (wrapping is
  // almost, but not strictly, monotonic in font size).
  let best = attempt(maxSize)
  if (!best.fits) {
    let lo = minSize
    let hi = maxSize - 1
    let found = null
    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2)
      const result = attempt(mid)
      if (result.fits) {
        found = result
        lo = mid + 1
      } else {
        hi = mid - 1
      }
    }
    best = found ?? truncateToFit(attempt(minSize))
  }

  return positionLines(best, s)
}

function textBoxFor(s, frame, padding) {
  const left = s.safeArea.left + padding
  const right = frame.width - s.safeArea.right - padding
  const top = s.safeArea.top + padding
  const bottom = frame.height - s.safeArea.bottom - padding
  const fullWidth = Math.max(0, right - left)
  const width = fullWidth * Math.min(1, Math.max(0.1, s.maxWidthRatio))
  return { x: left + (fullWidth - width) / 2, y: top, width, height: Math.max(0, bottom - top) }
}

function tryLayout({ paragraphs, size, s, frame, measurer, fontForSize, effectPaddingEm }) {
  const font = fontForSize(size)
  const box = textBoxFor(s, frame, effectPaddingEm * size)
  const { ascent, descent } = measurer.fontMetrics(font)
  const lineHeight = size * s.lineSpacing
  const spacingFor = (line) => (s.letterSpacing && !hasComplexScript(line) ? s.letterSpacing : 0)
  const measure = (line) => measurer.measure(line, font, spacingFor(line))
  const inkWidth = (line) => {
    const m = measure(line)
    return Math.max(m.width, m.inkLeft + m.inkRight)
  }

  const texts = paragraphs.flatMap((p) => wrapParagraph(p, box.width, inkWidth))
  const height = ascent + descent + (texts.length - 1) * lineHeight
  const fits = height <= box.height && texts.every((t) => inkWidth(t) <= box.width + 0.5)

  return { fits, font, size, box, ascent, descent, lineHeight, texts, measure, spacingFor, inkWidth, overflow: false }
}

/**
 * Greedy line filling at whitespace. Words wider than the line are broken
 * at the safest available point: punctuation, then word boundaries, then
 * whole grapheme clusters (never inside a Hindi letter or an emoji).
 */
function wrapParagraph(paragraph, maxWidth, inkWidth) {
  const tokens = tokenizeParagraph(paragraph)
  if (tokens.length === 0) return [''] // keep intentional blank lines

  const lines = []
  let current = ''
  for (const { space, word } of tokens) {
    const candidate = current ? current + space + word : word
    if (inkWidth(candidate) <= maxWidth) {
      current = candidate
      continue
    }
    if (current) lines.push(current)
    if (inkWidth(word) <= maxWidth) {
      current = word
    } else {
      const pieces = breakLongWord(word, maxWidth, inkWidth)
      current = pieces.pop()
      lines.push(...pieces)
    }
  }
  lines.push(current)
  return lines
}

function breakLongWord(word, maxWidth, inkWidth) {
  const fits = (piece) => inkWidth(piece) <= maxWidth
  const refine = (pieces, splitter) => pieces.flatMap((piece) => (fits(piece) ? [piece] : splitter(piece)))
  let pieces = refine([word], softBreakSegments)
  pieces = refine(pieces, wordSegments)
  pieces = refine(pieces, graphemes)
  return pack(pieces, fits)
}

/** Join consecutive pieces while the result still fits. */
function pack(pieces, fits) {
  const lines = []
  let current = ''
  for (const piece of pieces) {
    if (current && !fits(current + piece)) {
      lines.push(current)
      current = piece
    } else {
      current += piece
    }
  }
  if (current) lines.push(current)
  return lines
}

/** Text too long even at the minimum size: keep what fits and end with "…". */
function truncateToFit(result) {
  const { box, ascent, descent, lineHeight, texts, inkWidth } = result
  const maxLines = Math.max(1, Math.floor((box.height - ascent - descent) / lineHeight) + 1)
  const kept = texts.slice(0, maxLines)
  if (kept.length < texts.length || !kept.every((t) => inkWidth(t) <= box.width)) {
    const last = kept.length - 1
    const clusters = graphemes(kept[last].trimEnd())
    let line = clusters.join('') + ELLIPSIS
    while (clusters.length > 0 && inkWidth(line) > box.width) {
      clusters.pop()
      line = clusters.join('').trimEnd() + ELLIPSIS
    }
    kept[last] = line
  }
  return { ...result, texts: kept, fits: false, overflow: true }
}

function positionLines(result, s) {
  const { font, size, box, ascent, descent, lineHeight, texts, measure, spacingFor, overflow } = result
  const blockHeight = ascent + descent + (texts.length - 1) * lineHeight
  const top =
    s.verticalAlign === 'top'
      ? box.y
      : s.verticalAlign === 'bottom'
        ? box.y + box.height - blockHeight
        : box.y + (box.height - blockHeight) / 2

  let blockLeft = Infinity
  let blockRight = -Infinity
  const lines = texts.map((text, i) => {
    const m = measure(text)
    // Align the ink, not the advance, so nothing pokes past the box edge.
    const x =
      s.align === 'left'
        ? box.x + m.inkLeft
        : s.align === 'right'
          ? box.x + box.width - m.inkRight
          : box.x + box.width / 2 - (m.inkRight - m.inkLeft) / 2
    if (text) {
      blockLeft = Math.min(blockLeft, x - m.inkLeft)
      blockRight = Math.max(blockRight, x + m.inkRight)
    }
    return { text, x, baseline: top + ascent + i * lineHeight, width: m.width, inkLeft: m.inkLeft, inkRight: m.inkRight, letterSpacing: spacingFor(text) }
  })

  return {
    empty: false,
    overflow,
    font,
    fontSize: size,
    lineHeight,
    ascent,
    descent,
    lines,
    block: { x: blockLeft, y: top, width: Math.max(0, blockRight - blockLeft), height: blockHeight },
    textBox: box,
  }
}

/**
 * Unicode-aware text helpers for Hindi (Devanagari), English, mixed text
 * and emoji. Nothing here splits text at arbitrary code points: the
 * smallest unit ever produced is an extended grapheme cluster, which keeps
 * matras, nukta, virama conjuncts (संयुक्त अक्षर, Unicode 15.1+ GB9c) and
 * emoji ZWJ sequences intact.
 */

const DEVANAGARI = /\p{Script=Devanagari}/u
// Scripts whose letters join or reorder; spacing them apart breaks shaping.
const COMPLEX_SCRIPT = /[\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Gujarati}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Arabic}\p{Script=Thai}]/u

let graphemeSegmenter
let wordSegmenter
const segmenter = (granularity) => {
  if (typeof Intl === 'undefined' || typeof Intl.Segmenter !== 'function') return null
  if (granularity === 'grapheme') return (graphemeSegmenter ??= new Intl.Segmenter(undefined, { granularity }))
  return (wordSegmenter ??= new Intl.Segmenter(undefined, { granularity }))
}

/**
 * Canonical form for layout: NFC (so precomposed and decomposed Hindi
 * render and measure the same) and `\n` line endings. Spaces are kept.
 */
export function normalizeText(text) {
  return String(text ?? '')
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
}

export const hasDevanagari = (text) => DEVANAGARI.test(text)
export const hasComplexScript = (text) => COMPLEX_SCRIPT.test(text)

/**
 * Split into user-perceived characters. Falls back to code points (never
 * UTF-16 halves) where Intl.Segmenter is unavailable.
 * @returns {string[]}
 */
export function graphemes(text) {
  const seg = segmenter('grapheme')
  return seg ? Array.from(seg.segment(text), (s) => s.segment) : Array.from(text)
}

/**
 * Word-boundary segments (for scripts without spaces, and as a finer break
 * level inside very long tokens). Concatenating the result gives back `text`.
 * @returns {string[]}
 */
export function wordSegments(text) {
  const seg = segmenter('word')
  return seg ? Array.from(seg.segment(text), (s) => s.segment) : [text]
}

/**
 * Pieces of a token that may end a line: after hyphens, dashes, slashes and
 * sentence punctuation. Concatenating the result gives back `token`.
 * @returns {string[]}
 */
export function softBreakSegments(token) {
  return token.split(/(?<=[-‐‑–—/\\_.,;:!?।॥)\]}])/u).filter(Boolean)
}

/**
 * A paragraph as words with the exact whitespace that preceded each one,
 * so internal spacing survives wrapping.
 * @returns {Array<{ space: string, word: string }>}
 */
export function tokenizeParagraph(paragraph) {
  const tokens = []
  const re = /(\s*)(\S+)/gu
  let match
  while ((match = re.exec(paragraph))) tokens.push({ space: match[1], word: match[2] })
  return tokens
}

import { DEVANAGARI_FALLBACK_FAMILY, getTextFont, fontStack, TEXT_FONTS } from '@/config/fonts'

/**
 * Font loading and canvas font strings. Works on the main thread
 * (`document.fonts`) and in workers (`self.fonts`).
 *
 * Canvas text never triggers web-font downloads by itself, and text
 * measured before a font loads gets the fallback font's metrics. So:
 * call `loadFontsForText` for the text you're about to render, and
 * re-measure whenever the font epoch changes (`subscribeFontChanges`).
 */

const fontFaceSet = () => globalThis.document?.fonts ?? globalThis.fonts ?? null

let epoch = 0
const listeners = new Set()
let watching = false

function watchFontLoads() {
  const set = fontFaceSet()
  if (watching || !set?.addEventListener) return
  watching = true
  // Fires after any face finishes loading, including subsets loaded lazily.
  set.addEventListener('loadingdone', () => {
    epoch++
    for (const listener of listeners) listener()
  })
}

/** Increments whenever fonts finish loading; measurements from older epochs are stale. */
export const getFontEpoch = () => epoch

/** @returns {() => void} unsubscribe */
export function subscribeFontChanges(listener) {
  watchFontLoads()
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const resolveFont = (fontId) => getTextFont(fontId) ?? TEXT_FONTS[0]

/** Numeric weight for a font's bold/regular setting. */
export const fontWeight = (fontId, bold) => resolveFont(fontId).weights[bold ? 'bold' : 'regular']

const fontStrings = new Map()

/**
 * CSS font shorthand for ctx.font, memoized (built once per combination).
 * @param {{ fontId: string, bold: boolean, italic: boolean, size: number }} options
 */
export function buildFont({ fontId, bold, italic, size }) {
  const key = `${fontId}|${bold}|${italic}|${size}`
  let font = fontStrings.get(key)
  if (!font) {
    const face = resolveFont(fontId)
    font = `${italic ? 'italic ' : ''}${fontWeight(fontId, bold)} ${size}px ${fontStack(face)}`
    fontStrings.set(key, font)
  }
  return font
}

/**
 * Load every font face needed to render `text` in the given font, then
 * wait for the document's fonts to settle. Resolves true when all loads
 * succeeded (false = some text will use a system fallback).
 *
 * @param {string} text
 * @param {{ fontId: string, bold: boolean, italic: boolean }} options
 */
export async function loadFontsForText(text, { fontId, bold, italic }) {
  const set = fontFaceSet()
  if (!set?.load) return false
  const face = resolveFont(fontId)
  const descriptor = `${italic ? 'italic ' : ''}${fontWeight(fontId, bold)} 64px`
  // The sample text makes the browser pick the right unicode-range subsets.
  const sample = text.trim() || 'Aa'
  const families = [face.family]
  if (!face.scripts.includes('devanagari')) families.push(DEVANAGARI_FALLBACK_FAMILY)

  const results = await Promise.allSettled(families.map((family) => set.load(`${descriptor} "${family}"`, sample)))
  await set.ready
  return results.every((r) => r.status === 'fulfilled')
}

/** True once every family needed for `text` has a loaded face. */
export function areFontsLoadedFor(text, { fontId, bold, italic }) {
  const set = fontFaceSet()
  if (!set?.check) return false
  const face = resolveFont(fontId)
  const descriptor = `${italic ? 'italic ' : ''}${fontWeight(fontId, bold)} 64px`
  const sample = text.trim() || 'Aa'
  const families = [face.family]
  if (!face.scripts.includes('devanagari')) families.push(DEVANAGARI_FALLBACK_FAMILY)
  return families.every((family) => set.check(`${descriptor} "${family}"`, sample))
}

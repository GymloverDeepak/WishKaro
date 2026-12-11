import { fontWeight, resolveFont } from '@/animations/text/fontManager'
import { hasDevanagari } from '@/animations/text/textUtils'
import { DEVANAGARI_FALLBACK_FAMILY, TEXT_FONTS } from '@/config/fonts'

/**
 * Fonts for the export worker.
 *
 * A worker has its own FontFaceSet (`self.fonts`) and never sees the page's
 * CSS, so the @font-face rules the preview uses (bundled @fontsource files)
 * are collected here on the main thread and re-registered in the worker
 * with the same files, descriptors and unicode ranges. The worker then
 * loads exactly the subsets the message needs, like the preview does.
 */

const TEXT_FAMILIES = new Set(TEXT_FONTS.map((font) => font.family))

const unquote = (value) => value.trim().replace(/^["']|["']$/g, '')

/** Make every url(...) in a CSS `src` absolute, relative to its stylesheet. */
export function absolutizeFontSrc(src, baseUrl) {
  return src.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (_, quote, url) => `url("${new URL(url, baseUrl).href}")`)
}

/**
 * Serializable descriptions of the text fonts' @font-face rules (main thread).
 * @param {Document} [doc]
 * @returns {Array<{ family: string, src: string, descriptors: FontFaceDescriptors }>}
 */
export function collectFontFaces(doc = globalThis.document) {
  const faces = []
  for (const sheet of doc?.styleSheets ?? []) {
    let rules
    try {
      rules = sheet.cssRules
    } catch {
      continue // cross-origin stylesheet; ours are same-origin
    }
    for (const rule of rules) {
      if (rule.constructor?.name !== 'CSSFontFaceRule' && rule.type !== 5) continue
      const family = unquote(rule.style.getPropertyValue('font-family'))
      if (!TEXT_FAMILIES.has(family)) continue
      const get = (name) => rule.style.getPropertyValue(name).trim() || undefined
      faces.push({
        family,
        src: absolutizeFontSrc(rule.style.getPropertyValue('src'), sheet.href ?? doc.baseURI),
        descriptors: {
          style: get('font-style'),
          weight: get('font-weight'),
          stretch: get('font-stretch'),
          unicodeRange: get('unicode-range'),
          display: 'block',
        },
      })
    }
  }
  return faces
}

/**
 * Load the faces `text` needs and confirm each needed family really got a
 * face (FontFaceSet.load also resolves, with no faces, when a family is
 * missing, which would silently render in a fallback font).
 *
 * @param {string} text
 * @param {{ fontId: string, bold: boolean, italic: boolean }} options
 * `load` resolving with the faces is the readiness signal; `fonts.ready` is
 * not awaited (in a worker it can stay pending, e.g. with no faces). A
 * stalled download fails after `timeoutMs` instead of hanging the export.
 *
 * @param {FontFaceSet} [set]
 * @param {{ timeoutMs?: number }} [options]
 * @returns {Promise<boolean>}
 */
export async function loadFacesForText(text, { fontId, bold, italic }, set = globalThis.fonts, { timeoutMs = 20_000 } = {}) {
  if (!set?.load) return false
  const face = resolveFont(fontId)
  const descriptor = `${italic ? 'italic ' : ''}${fontWeight(fontId, bold)} 64px`
  const sample = text.trim() || 'Aa'
  const needed = []
  if (/[A-Za-z0-9]/.test(sample) || !hasDevanagari(sample)) needed.push(face.family)
  if (hasDevanagari(sample)) needed.push(face.scripts.includes('devanagari') ? face.family : DEVANAGARI_FALLBACK_FAMILY)
  let timer = 0
  try {
    const loads = Promise.all([...new Set(needed)].map((family) => set.load(`${descriptor} "${family}"`, sample)))
    const timeout = new Promise((resolve) => {
      timer = setTimeout(() => resolve(null), timeoutMs)
    })
    const results = await Promise.race([loads, timeout])
    return Boolean(results?.every((faces) => faces.length > 0 && faces.every((f) => f.status === 'loaded')))
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Register collected faces in this context's FontFaceSet (export worker).
 * Faces load lazily: `loadFontsForText` then loads the subsets the text needs.
 * @param {ReturnType<typeof collectFontFaces>} faces
 * @param {FontFaceSet} [set]
 * @returns {number} faces added
 */
export function registerFontFaces(faces, set = globalThis.fonts) {
  if (!set || typeof FontFace === 'undefined') return 0
  let added = 0
  for (const { family, src, descriptors } of faces) {
    const clean = Object.fromEntries(Object.entries(descriptors).filter(([, v]) => v !== undefined))
    set.add(new FontFace(family, src, clean))
    added++
  }
  return added
}

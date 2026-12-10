import { afterEach, describe, expect, it, vi } from 'vitest'
import { areFontsLoadedFor, buildFont, fontWeight, loadFontsForText } from '@/animations/text/fontManager'

/** Minimal FontFaceSet stand-in (Node has none). */
function installFakeFontSet({ failFamilies = [] } = {}) {
  const loaded = new Set()
  const set = {
    loads: [],
    ready: Promise.resolve(),
    load: vi.fn(async (font, text) => {
      set.loads.push({ font, text })
      const family = /"([^"]+)"/.exec(font)[1]
      if (failFamilies.includes(family)) throw new Error('network')
      loaded.add(family)
      return []
    }),
    check: (font) => loaded.has(/"([^"]+)"/.exec(font)[1]),
    addEventListener() {},
  }
  globalThis.fonts = set
  return set
}

afterEach(() => {
  delete globalThis.fonts
})

describe('buildFont', () => {
  it('builds a full fallback stack: font → Devanagari → emoji → system', () => {
    const font = buildFont({ fontId: 'outfit', bold: true, italic: false, size: 120 })
    expect(font).toBe(
      '800 120px "Outfit Variable", "Noto Sans Devanagari Variable", "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", system-ui, sans-serif',
    )
  })

  it('does not add a Devanagari fallback to fonts that have Hindi letters', () => {
    const font = buildFont({ fontId: 'baloo', bold: false, italic: true, size: 80 })
    expect(font.startsWith('italic 500 80px "Baloo 2 Variable", "Apple Color Emoji"')).toBe(true)
  })

  it('memoizes (same string instance for the same options)', () => {
    const a = buildFont({ fontId: 'noto-serif', bold: true, italic: false, size: 64 })
    const b = buildFont({ fontId: 'noto-serif', bold: true, italic: false, size: 64 })
    expect(a).toBe(b)
  })

  it('falls back to the default font for unknown ids', () => {
    expect(buildFont({ fontId: 'nope', bold: true, italic: false, size: 10 })).toContain('"Outfit Variable"')
    expect(fontWeight('nope', false)).toBe(500)
  })
})

describe('loadFontsForText', () => {
  it('loads the chosen font and the Devanagari fallback for the actual text', async () => {
    const set = installFakeFontSet()
    const ok = await loadFontsForText('नमस्ते Deepak', { fontId: 'outfit', bold: true, italic: false })
    expect(ok).toBe(true)
    expect(set.loads.map((l) => l.font)).toEqual(['800 64px "Outfit Variable"', '800 64px "Noto Sans Devanagari Variable"'])
    expect(set.loads.every((l) => l.text === 'नमस्ते Deepak')).toBe(true)
    expect(areFontsLoadedFor('नमस्ते', { fontId: 'outfit', bold: true, italic: false })).toBe(true)
  })

  it('reports failure (so a system fallback is used) without throwing', async () => {
    installFakeFontSet({ failFamilies: ['Noto Sans Devanagari Variable'] })
    await expect(loadFontsForText('नमस्ते', { fontId: 'noto-sans', bold: false, italic: false })).resolves.toBe(false)
  })

  it('resolves false where no FontFaceSet exists', async () => {
    await expect(loadFontsForText('Hi', { fontId: 'outfit', bold: true, italic: false })).resolves.toBe(false)
  })
})

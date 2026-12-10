// Fonts for message text on the canvas (preview and export).
// All are self-hosted via @fontsource (SIL Open Font License 1.1) and bundled
// into the build, so they work offline in the APK with no Google Fonts calls.
// Each is split by script (latin / latin-ext / devanagari) and a subset only
// downloads when the text needs it.

/** Covers Devanagari for fonts that lack it (and is itself a font option). */
export const DEVANAGARI_FALLBACK_FAMILY = 'Noto Sans Devanagari Variable'
const EMOJI_FALLBACK = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"'
const SYSTEM_FALLBACK = 'system-ui, sans-serif'

/**
 * Selectable text fonts. `scripts` lists what the font itself covers; any
 * other characters fall through the stack (Devanagari → Noto Sans
 * Devanagari, emoji → system color emoji, rest → system font).
 */
export const TEXT_FONTS = Object.freeze([
  { id: 'outfit', label: 'Outfit', mood: 'Modern', family: 'Outfit Variable', scripts: ['latin'], weights: { regular: 500, bold: 800 } },
  { id: 'baloo', label: 'Baloo 2', mood: 'Playful', family: 'Baloo 2 Variable', scripts: ['latin', 'devanagari'], weights: { regular: 500, bold: 800 } },
  { id: 'noto-sans', label: 'Noto Sans', mood: 'Clean', family: 'Noto Sans Devanagari Variable', scripts: ['latin', 'devanagari'], weights: { regular: 500, bold: 800 } },
  { id: 'noto-serif', label: 'Noto Serif', mood: 'Elegant', family: 'Noto Serif Devanagari Variable', scripts: ['latin', 'devanagari'], weights: { regular: 500, bold: 800 } },
])

export const DEFAULT_FONT_ID = 'outfit'

export const getTextFont = (id) => TEXT_FONTS.find((font) => font.id === id) ?? null

/** CSS font-family list for a text font, with script and emoji fallbacks. */
export function fontStack(font) {
  const families = [`"${font.family}"`]
  if (!font.scripts.includes('devanagari')) families.push(`"${DEVANAGARI_FALLBACK_FAMILY}"`)
  return `${families.join(', ')}, ${EMOJI_FALLBACK}, ${SYSTEM_FALLBACK}`
}

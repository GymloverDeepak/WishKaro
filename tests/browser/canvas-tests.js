/**
 * Canvas text engine tests, run inside real Chrome (see scripts/test-browser.mjs).
 * Every check inspects actual rendered pixels or real font measurements.
 * Results and rendered sample images are published on `window.__canvasTests`.
 */
import '@fontsource-variable/outfit'
import '@fontsource-variable/noto-sans-devanagari'
import '@fontsource-variable/noto-serif-devanagari'
import '@fontsource-variable/baloo-2'
import {
  areFontsLoadedFor,
  buildFont,
  createTextMeasurer,
  createTextStyle,
  drawBackground,
  drawText,
  effectPaddingEm,
  graphemes,
  layoutText,
  loadFontsForText,
  normalizeText,
  TEXT_STYLE_PRESETS,
} from '@/animations'
import { getGradientPreset } from '@/config/backgrounds'
import { TEXT_FONTS } from '@/config/fonts'
import { OUTPUT_HEIGHT as H, OUTPUT_WIDTH as W, TEXT_SAFE_AREA } from '@/config/output'

const MESSAGES = [
  'नमस्ते दीपक',
  'जन्मदिन की हार्दिक शुभकामनाएँ',
  'हर हर महादेव',
  'आपको सफलता और खुशियाँ मिलें',
  'Gymlover Deepak',
  'Happy Birthday Deepak',
  'हर हर महादेव – Happy Birthday Deepak',
  'जिंदगी में हमेशा खुश रहो ❤️',
]

const SAFE = { left: TEXT_SAFE_AREA.left, top: TEXT_SAFE_AREA.top, right: W - TEXT_SAFE_AREA.right, bottom: H - TEXT_SAFE_AREA.bottom }
const results = []
const images = {}
const check = (name, pass, detail = '') => results.push({ name, pass: Boolean(pass), detail: String(detail) })

// --- helpers ----------------------------------------------------------------

function canvas(width = W, height = H) {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  return c
}

/** Bounding box + pixel count of everything with alpha above `threshold`. */
function ink(ctx, threshold = 8) {
  const { width, height } = ctx.canvas
  const data = ctx.getImageData(0, 0, width, height).data
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, count = 0, maxAlpha = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = data[(y * width + x) * 4 + 3]
      if (a > maxAlpha) maxAlpha = a
      if (a > threshold) {
        count++
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  return { count, maxAlpha, minX, minY, maxX: maxX + 1, maxY: maxY + 1, data, width }
}

const within = (box, rect, tolerance = 1) =>
  box.count > 0 &&
  box.minX >= rect.left - tolerance &&
  box.minY >= rect.top - tolerance &&
  box.maxX <= rect.right + tolerance &&
  box.maxY <= rect.bottom + tolerance

const fmtBox = (b) => `ink x ${b.minX}–${b.maxX}, y ${b.minY}–${b.maxY}`

function layoutFor(text, { fontId = 'outfit', bold = true, italic = false, style, settings = {} } = {}) {
  return layoutText({
    text,
    measurer: createTextMeasurer(),
    fontForSize: (size) => buildFont({ fontId, bold, italic, size }),
    frame: { width: W, height: H },
    settings: { safeArea: TEXT_SAFE_AREA, maxFontSize: 150, ...settings },
    effectPaddingEm: effectPaddingEm(style ?? createTextStyle()),
  })
}

function render(layout, style, { scale = 1, background = null } = {}) {
  const c = canvas(Math.round(W * scale), Math.round(H * scale))
  const ctx = c.getContext('2d')
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  if (background) drawBackground(ctx, background, { width: W, height: H })
  drawText(ctx, layout, style)
  return ctx
}

const samePixels = (a, b) => {
  const da = a.getImageData(0, 0, a.canvas.width, a.canvas.height).data
  const db = b.getImageData(0, 0, b.canvas.width, b.canvas.height).data
  for (let i = 0; i < da.length; i++) if (da[i] !== db[i]) return false
  return true
}

/** Tile rendered canvases into one contact-sheet image. */
function sheet(name, tiles, cols, tileWidth = 270) {
  const tileHeight = Math.round((tileWidth * H) / W)
  const rows = Math.ceil(tiles.length / cols)
  const out = canvas(cols * tileWidth, rows * tileHeight)
  const ctx = out.getContext('2d')
  ctx.fillStyle = '#05070f'
  ctx.fillRect(0, 0, out.width, out.height)
  tiles.forEach((tile, i) => ctx.drawImage(tile, (i % cols) * tileWidth, Math.floor(i / cols) * tileHeight, tileWidth, tileHeight))
  images[name] = out.toDataURL('image/png')
}

// --- tests ------------------------------------------------------------------

async function testFontLoading() {
  for (const font of TEXT_FONTS) {
    const options = { fontId: font.id, bold: true, italic: false }
    const ok = await loadFontsForText(MESSAGES.join(' '), options)
    check(`font loads: ${font.label} (+ Hindi fallback)`, ok && areFontsLoadedFor('नमस्ते Deepak', options))
  }
  await document.fonts.ready
  const devanagariFaces = [...document.fonts].filter(
    (f) => /Devanagari|Baloo/.test(f.family) && f.status === 'loaded' && /U\+0?900/i.test(f.unicodeRange),
  )
  check('Devanagari font subsets are loaded from the self-hosted bundle', devanagariFaces.length >= 3, devanagariFaces.map((f) => f.family).join(', '))
  const external = performance.getEntriesByType('resource').filter((r) => /fonts\.(googleapis|gstatic)\.com/.test(r.name))
  check('no Google Fonts requests at runtime', external.length === 0)
}

function testShaping() {
  const m = createTextMeasurer()
  for (const fontId of ['noto-sans', 'noto-serif', 'baloo', 'outfit']) {
    const font = buildFont({ fontId, bold: false, italic: false, size: 100 })
    const w = (t) => m.measure(t, font).width
    // Shaped conjuncts and matras are narrower than their parts drawn separately
    // (an isolated matra/virama draws with a dotted-circle placeholder).
    check(`${fontId}: conjunct क्ष is shaped (one glyph)`, w('क्ष') < (w('क') + w('्') + w('ष')) * 0.85, `${w('क्ष').toFixed(1)} vs ${(w('क') + w('्') + w('ष')).toFixed(1)}`)
    check(`${fontId}: matra कि is attached`, w('कि') < w('क') + w('ि') * 0.9, `${w('कि').toFixed(1)} vs ${(w('क') + w('ि')).toFixed(1)}`)
    check(`${fontId}: reph र्क is shaped`, w('र्क') < w('र') + w('्') + w('क'), `${w('र्क').toFixed(1)}`)
  }

  // Our bundled font is what actually draws: different pixels from the system fallback.
  const draw = (font) => {
    const ctx = canvas(600, 200).getContext('2d')
    ctx.font = font
    ctx.fillText('नमस्ते दीपक', 10, 140)
    return ctx
  }
  check(
    'Hindi renders with Noto Sans Devanagari, not a system fallback',
    !samePixels(draw(buildFont({ fontId: 'noto-sans', bold: false, italic: false, size: 80 })), draw('500 80px "NoSuchFont-wk", serif')),
  )
}

function testMessages() {
  const effectStyle = createTextStyle({ color: '#ffffff', glow: 0.6, shadow: true })
  const fillOnly = createTextStyle({ color: '#ffffff' })
  for (const font of TEXT_FONTS) {
    MESSAGES.forEach((message, i) => {
      const layout = layoutFor(message, { fontId: font.id, style: effectStyle })
      const all = ink(render(layout, effectStyle))
      const glyphs = ink(render(layout, fillOnly))
      const textKept = layout.lines.map((l) => l.text).join(' ') === normalizeText(message)
      const glyphsInBlock = within(glyphs, {
        left: layout.textBox.x,
        top: layout.block.y,
        right: layout.textBox.x + layout.textBox.width,
        bottom: layout.block.y + layout.block.height,
      }, 2)
      check(
        `${font.label} #${i + 1} "${message}": fits, text intact, nothing clipped`,
        !layout.overflow && textKept && within(all, SAFE) && glyphsInBlock,
        `${layout.fontSize}px, ${layout.lines.length} line(s), ${fmtBox(all)}; glyphs ${fmtBox(glyphs)}`,
      )
    })
  }
}

function testEmoji() {
  const style = createTextStyle({ color: '#ffffff' })
  const layout = layoutFor(MESSAGES[7], { style })
  const { data, count } = ink(render(layout, style))
  let colored = 0
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 200 && Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]) > 80) colored++
  }
  check('emoji ❤️ renders in color next to Hindi text', count > 0 && colored > 100, `${colored} colored px`)
}

function testAlignment() {
  const style = createTextStyle({ color: '#ffffff' })
  const box = (l) => ({ left: l.textBox.x, right: l.textBox.x + l.textBox.width, top: l.textBox.y, bottom: l.textBox.y + l.textBox.height })
  for (const text of [MESSAGES[5], MESSAGES[0]]) {
    for (const align of ['left', 'center', 'right']) {
      const layout = layoutFor(text, { style, settings: { align, maxFontSize: 90 } })
      const b = ink(render(layout, style))
      const r = box(layout)
      const ok =
        align === 'left' ? Math.abs(b.minX - r.left) <= 4 : align === 'right' ? Math.abs(b.maxX - r.right) <= 4 : Math.abs((b.minX + b.maxX) / 2 - (r.left + r.right) / 2) <= 4
      check(`align ${align}: "${text}"`, ok && within(b, SAFE), `${fmtBox(b)} box ${Math.round(r.left)}–${Math.round(r.right)}`)
    }
    for (const verticalAlign of ['top', 'center', 'bottom']) {
      const layout = layoutFor(text, { style, settings: { verticalAlign, maxFontSize: 90 } })
      const b = ink(render(layout, style))
      const r = box(layout)
      const size = layout.fontSize
      const ok =
        verticalAlign === 'top'
          ? b.minY >= r.top - 1 && b.minY - r.top < 0.45 * size
          : verticalAlign === 'bottom'
            ? b.maxY <= r.bottom + 1 && r.bottom - b.maxY < 0.5 * size
            : Math.abs((b.minY + b.maxY) / 2 - (r.top + r.bottom) / 2) < 0.25 * size
      check(`vertical ${verticalAlign}: "${text}"`, ok, `${fmtBox(b)} box y ${Math.round(r.top)}–${Math.round(r.bottom)}`)
    }
  }
}

function testAutoFit() {
  const style = createTextStyle({ color: '#ffffff', glow: 0.4 })
  const long = `${MESSAGES[1]} ${MESSAGES[3]} ${MESSAGES[7]} ${MESSAGES[6]}`
  const fitted = layoutFor(long, { style, settings: { maxFontSize: 220 } })
  const b = ink(render(fitted, style))
  check('long mixed message auto-shrinks and stays in the safe area', fitted.fontSize < 220 && !fitted.overflow && within(b, SAFE), `${fitted.fontSize}px, ${fitted.lines.length} lines, ${fmtBox(b)}`)

  const word = 'शुभकामनाएँजन्मदिनक्षत्रिय'.repeat(4)
  const broken = layoutFor(word, { style, settings: { maxFontSize: 200 } })
  const bb = ink(render(broken, style))
  const clustersKept = JSON.stringify(broken.lines.flatMap((l) => graphemes(l.text))) === JSON.stringify(graphemes(word))
  check('over-long Hindi word breaks only between whole letters', broken.lines.length > 1 && clustersKept && within(bb, SAFE), `${broken.lines.length} lines`)

  const short = layoutFor('Hi', { style, settings: { maxFontSize: 220 } })
  check('short message keeps the maximum size', short.fontSize === 220)
}

function testItalicAndWeight() {
  const style = createTextStyle({ color: '#ffffff' })
  const normal = layoutFor('Happy Deepak नमस्ते', { style, settings: { maxFontSize: 120 } })
  const italic = layoutFor('Happy Deepak नमस्ते', { style, italic: true, settings: { maxFontSize: 120 } })
  const light = layoutFor('Happy Deepak नमस्ते', { style, bold: false, settings: { maxFontSize: 120 } })
  const n = render(normal, style)
  const it = render(italic, style)
  check('italic renders differently (synthesized slant) and stays inside the box', !samePixels(n, it) && within(ink(it), SAFE))
  check('bold draws heavier than regular', ink(n).count > ink(render(light, style)).count * 1.15)
}

function testEffects() {
  const base = '#f5c451'
  const tiles = []
  const counts = {}
  for (const [name, preset] of Object.entries(TEXT_STYLE_PRESETS)) {
    const style = createTextStyle(preset(base))
    const layout = layoutFor('हर हर महादेव\nHappy Birthday', { style, settings: { maxFontSize: 130 } })
    const ctx = render(layout, style)
    const b = ink(ctx)
    counts[name] = b
    check(`effect "${name}" renders inside the safe area`, within(b, SAFE), fmtBox(b))
    tiles.push(render(layout, style, { scale: 0.5, background: { type: 'gradient', ...getGradientPreset('midnight') } }).canvas)
    if (name === 'gradient') {
      // Top of the text is lighter than the bottom (180° gradient).
      const { data, width } = b
      const rowColor = (y) => {
        for (let x = b.minX; x < b.maxX; x++) {
          const i = (y * width + x) * 4
          if (data[i + 3] === 255) return data[i + 2]
        }
        return null
      }
      const top = rowColor(b.minY + Math.round((b.maxY - b.minY) * 0.15))
      const bottom = rowColor(b.minY + Math.round((b.maxY - b.minY) * 0.85))
      check('gradient text shades from top to bottom', top !== null && bottom !== null && top - bottom > 20, `blue channel ${top} → ${bottom}`)
    }
  }
  check('glow and outline add drawn area around glyphs', counts.glow.count > counts.normal.count * 1.5 && counts.outline.count > counts.normal.count * 1.1)
  check('shadow falls below the text', counts.shadow.maxY > counts.normal.maxY)
  sheet('effects', tiles, 3)
}

function testOpacityAndScale() {
  // Hindi on purpose: its joined headline makes glyphs overlap, which must
  // not show darker seams (opacity applies to the text as a whole).
  const half = createTextStyle({ color: '#ffffff', opacity: 0.5, shadow: true, glow: 0.5 })
  const layout = layoutFor('हर हर महादेव Happy', { style: half, settings: { maxFontSize: 120 } })
  const alpha = ink(render(layout, half)).maxAlpha
  const solid = createTextStyle({ color: '#ffffff', opacity: 0.5 })
  const solidAlpha = ink(render(layoutFor('हर हर महादेव Happy', { style: solid, settings: { maxFontSize: 120 } }), solid)).maxAlpha
  check('opacity 50% → evenly half-transparent Hindi text (no seams where glyphs overlap)', solidAlpha >= 125 && solidAlpha <= 131 && alpha <= 131, `max alpha ${solidAlpha} (with glow+shadow ${alpha})`)

  const glow = createTextStyle({ color: '#ffffff', glow: 1 })
  const g = layoutFor('Glow', { style: glow, settings: { maxFontSize: 160 } })
  const full = ink(render(g, glow, { scale: 1 }))
  const preview = ink(render(g, glow, { scale: 0.5 }))
  const ratio = (preview.maxX - preview.minX) / (full.maxX - full.minX)
  check('glow scales with the canvas (preview at 0.5× matches export)', Math.abs(ratio - 0.5) < 0.04, `width ratio ${ratio.toFixed(3)}`)
}

function testMeasurement() {
  const m = createTextMeasurer(undefined, { maxEntries: 50 })
  const font = buildFont({ fontId: 'outfit', bold: true, italic: false, size: 50 })
  for (let i = 0; i < 200; i++) m.measure(`Message ${i}`, font)
  check('measurement cache is bounded (LRU)', m.size === 50, `${m.size} entries`)
  const a = m.measure('Happy', font, 0).width
  const b = m.measure('Happy', font, 10).width
  check('letter spacing widens Latin text on canvas', b - a > 40, `${a.toFixed(1)} → ${b.toFixed(1)}`)
  const hindi = layoutFor('नमस्ते', { settings: { letterSpacing: 10 } })
  check('letter spacing is not applied to Hindi lines', hindi.lines[0].letterSpacing === 0)
}

function renderSamples() {
  const style = createTextStyle({ color: '#f5c451', glow: 0.4 })
  const background = { type: 'gradient', ...getGradientPreset('midnight') }
  const tiles = MESSAGES.map((message) => render(layoutFor(message, { style, settings: { maxFontSize: 120 } }), style, { scale: 0.5, background }).canvas)
  sheet('messages-outfit', tiles, 4)
  const fontTiles = TEXT_FONTS.map((font) =>
    render(layoutFor(MESSAGES[6], { fontId: font.id, style, settings: { maxFontSize: 120 } }), style, { scale: 0.5, background }).canvas,
  )
  sheet('fonts', fontTiles, 4)
}

async function run() {
  try {
    await testFontLoading()
    testShaping()
    testMessages()
    testEmoji()
    testAlignment()
    testAutoFit()
    testItalicAndWeight()
    testEffects()
    testOpacityAndScale()
    testMeasurement()
    renderSamples()
  } catch (error) {
    check('canvas test suite ran without exceptions', false, error.stack ?? error)
  }
  window.__canvasTests = { done: true, results, images }
}

run()

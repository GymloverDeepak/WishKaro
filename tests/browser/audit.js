/**
 * Visual audit sheets for every category × style × effect combination
 * (run with `npm run audit:visual`; images go to docs/screenshots/phase4/final-audit/).
 *
 * Frames are rendered exactly as export will: fixed timestep from t = 0.
 * Alongside the sheets, each combination gets a readability measure: the
 * share of the message's own pixels covered by front-layer particles.
 */
import '@fontsource-variable/outfit'
import '@fontsource-variable/noto-sans-devanagari'
import {
  allCombinations,
  buildFont,
  CATEGORIES,
  createTextMeasurer,
  createTextStyle,
  drawFrame,
  effectPaddingEm,
  EFFECTS,
  getStyle,
  layoutText,
  loadFontsForText,
} from '@/animations'
import { baseTransform } from '@/animations/shared/canvas'
import { getGradientPreset } from '@/config/backgrounds'
import { OUTPUT_HEIGHT as H, OUTPUT_WIDTH as W, TEXT_SAFE_AREA } from '@/config/output'
import { hashString } from '@/utils/random'

const LANGUAGES = [
  { id: 'hindi', label: 'Hindi', text: 'जन्मदिन की हार्दिक शुभकामनाएँ' },
  { id: 'english', label: 'English', text: 'Happy Birthday Deepak' },
  { id: 'mixed', label: 'Mixed', text: 'हर हर महादेव – Happy Birthday Deepak ❤️' },
]
const LONG = 'जन्मदिन की हार्दिक शुभकामनाएँ – Happy Birthday Deepak, have a wonderful year ❤️'
const DURATION = 6
const FPS = 15
const POINTS = [
  { label: 'Beginning', fraction: 0.04 },
  { label: '25%', fraction: 0.25 },
  { label: '50%', fraction: 0.5 },
  { label: '75%', fraction: 0.75 },
  { label: 'Final', fraction: 1 },
]
const TILE_W = 162
const TILE_H = 288
const LABEL_W = 230
const HEADER_H = 34
const MIDNIGHT = { type: 'gradient', ...getGradientPreset('midnight') }
const textStyle = createTextStyle({ color: '#f5c451', glow: 0.4 })

const images = {}
const report = []

function canvas(w, h) {
  return Object.assign(document.createElement('canvas'), { width: Math.ceil(w), height: Math.ceil(h) })
}

function sceneFor(style, effectId, text) {
  const layout = layoutText({
    text,
    measurer: createTextMeasurer(),
    fontForSize: (size) => buildFont({ fontId: 'outfit', bold: true, italic: false, size }),
    frame: { width: W, height: H },
    settings: { safeArea: TEXT_SAFE_AREA, maxFontSize: 120, minFontSize: 36 },
    effectPaddingEm: effectPaddingEm(textStyle),
  })
  return style.createScene({
    layout,
    textStyle,
    textColor: '#f5c451',
    effectId,
    durationSeconds: DURATION,
    speed: 1,
    seed: hashString(`${style.id}|${effectId}|${text}`),
  })
}

/**
 * Render the whole timeline at a fixed timestep, snapshotting the requested
 * fractions as canvases. With `measure`, also renders the text alone at the
 * 75% and final frames to compute how much of it particles cover.
 */
function render(style, effectId, text, { background = MIDNIGHT, scale = TILE_W / W, fractions = POINTS.map((p) => p.fraction), measure = false, crop = null } = {}) {
  const scene = sceneFor(style, effectId, text)
  const c = canvas(W * scale, H * scale)
  const ctx = c.getContext('2d', { willReadFrequently: true })
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  const total = Math.round(DURATION * FPS)
  const wanted = new Map(fractions.map((f) => [Math.min(total - 1, Math.max(0, Math.round(f * total) - 1)), f]))
  const frames = {}
  const covered = {}
  scene.setup({ width: W, height: H })
  for (let i = 0; i < total; i++) {
    drawFrame(ctx, scene, { dt: 1 / FPS, elapsed: (i + 1) / FPS, size: { width: W, height: H }, background })
    if (!wanted.has(i)) continue
    const f = wanted.get(i)
    const snap = crop ? canvas(crop.w * scale, crop.h * scale) : canvas(c.width, c.height)
    snap.getContext('2d').drawImage(c, crop ? -crop.x * scale : 0, crop ? -crop.y * scale : 0)
    frames[f] = snap
    if (measure && (f === 0.75 || f === 1)) covered[f] = coverage(scene, ctx, scale)
  }
  scene.dispose()
  return { frames, covered }
}

/** Share of the message's solid pixels whose color is changed by what's drawn on top. */
function coverage(scene, frameCtx, scale) {
  const text = scene.debug.text
  if (!text) return 0
  const ref = canvas(frameCtx.canvas.width, frameCtx.canvas.height)
  const rctx = ref.getContext('2d', { willReadFrequently: true })
  rctx.setTransform(scale, 0, 0, scale, 0, 0)
  text.draw(rctx, baseTransform(rctx))
  const a = rctx.getImageData(0, 0, ref.width, ref.height).data
  const b = frameCtx.getImageData(0, 0, ref.width, ref.height).data
  let solid = 0
  let changed = 0
  for (let i = 0; i < a.length; i += 4) {
    if (a[i + 3] < 230) continue
    solid++
    if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 120) changed++
  }
  return solid ? changed / solid : 0
}

function checkerboard(ctx, x, y, w, h) {
  for (let cy = 0; cy < h; cy += 12) {
    for (let cx = 0; cx < w; cx += 12) {
      ctx.fillStyle = (cx + cy) % 24 === 0 ? '#3a3f55' : '#262a3b'
      ctx.fillRect(x + cx, y + cy, Math.min(12, w - cx), Math.min(12, h - cy))
    }
  }
}

/** A labelled grid: rows × columns of tiles, column headers on top, row labels on the left. */
function sheet(name, title, columns, rows, { tileW = TILE_W, tileH = TILE_H } = {}) {
  const out = canvas(LABEL_W + columns.length * tileW, HEADER_H * 2 + rows.length * tileH)
  const ctx = out.getContext('2d')
  ctx.fillStyle = '#0b0f20'
  ctx.fillRect(0, 0, out.width, out.height)
  ctx.fillStyle = '#ffffff'
  ctx.font = '600 17px system-ui, sans-serif'
  ctx.fillText(title, 10, 22)
  ctx.font = '600 13px system-ui, sans-serif'
  ctx.fillStyle = '#a3aacb'
  columns.forEach((label, i) => ctx.fillText(label, LABEL_W + i * tileW + 6, HEADER_H + 22))
  rows.forEach((row, r) => {
    const y = HEADER_H * 2 + r * tileH
    ctx.fillStyle = r % 2 ? '#12172b' : '#0e1224'
    ctx.fillRect(0, y, LABEL_W, tileH)
    ctx.fillStyle = '#ffffff'
    ctx.font = '600 14px system-ui, sans-serif'
    row.label.forEach((line, k) => {
      ctx.fillStyle = k === 0 ? '#ffffff' : '#a3aacb'
      ctx.fillText(line, 10, y + 26 + k * 20)
    })
    row.tiles.forEach((tile, i) => {
      const x = LABEL_W + i * tileW
      if (row.checker) checkerboard(ctx, x, y, tileW, tileH)
      if (tile) ctx.drawImage(tile, x, y, tileW, tileH)
      ctx.strokeStyle = '#000000'
      ctx.strokeRect(x + 0.5, y + 0.5, tileW - 1, tileH - 1)
    })
  })
  images[name] = out.toDataURL('image/png')
}

const pct = (v) => `${Math.round(v * 100)}%`
const effectName = (id) => EFFECTS.find((e) => e.id === id).name

async function run() {
  await Promise.all([...LANGUAGES.map((l) => l.text), LONG].map((t) => loadFontsForText(t, { fontId: 'outfit', bold: true, italic: false })))
  await document.fonts.ready

  const columns = POINTS.map((p) => p.label)
  const byEffect = Object.fromEntries(EFFECTS.map((e) => [e.id, []]))

  // 1. One sheet per visual style: a row per compatible effect, languages rotating.
  let rowIndex = 0
  for (const category of CATEGORIES) {
    for (const style of category.styles) {
      const rows = []
      for (const effectId of style.effects) {
        const lang = LANGUAGES[rowIndex++ % LANGUAGES.length]
        const { frames, covered } = render(style, effectId, lang.text, { measure: true })
        const tiles = POINTS.map((p) => frames[p.fraction])
        const row = { label: [effectName(effectId), lang.label, `text covered: ${pct(covered[0.75])} / ${pct(covered[1])}`], tiles }
        rows.push(row)
        byEffect[effectId].push({ ...row, label: [style.name, category.name, lang.label] })
        report.push({ category: category.id, style: style.id, effect: effectId, language: lang.id, coveredAt75: covered[0.75], coveredAtEnd: covered[1] })
      }
      sheet(`styles/${category.id}--${style.id}`, `${category.name} › ${style.name}`, columns, rows)
    }
  }

  // 2. One sheet per effect, comparing every style that uses it.
  for (const effect of EFFECTS) sheet(`effects/${effect.id}`, `Effect › ${effect.name}`, columns, byEffect[effect.id])

  // 3. Languages: every style in Hindi, English and mixed (50% and final frames).
  for (const category of CATEGORIES) {
    const rows = category.styles.map((style) => ({
      label: [style.name, effectName(style.effects[0])],
      tiles: LANGUAGES.flatMap((lang) => {
        const { frames } = render(style, style.effects[0], lang.text, { fractions: [0.5, 1] })
        return [frames[0.5], frames[1]]
      }),
    }))
    sheet(`languages/${category.id}`, `${category.name} › Hindi / English / Mixed`, LANGUAGES.flatMap((l) => [`${l.label} 50%`, `${l.label} final`]), rows)
  }

  // 4. Transparency: every combination rendered with no background (checkerboard is the sheet's).
  for (const category of CATEGORIES) {
    const combos = allCombinations().filter((c) => c.categoryId === category.id)
    const rows = []
    for (let i = 0; i < combos.length; i += 5) {
      const chunk = combos.slice(i, i + 5)
      rows.push({
        label: chunk.map((c) => `${getStyle(c.categoryId, c.styleId).name.slice(0, 18)} · ${effectName(c.effectId).slice(0, 11)}`).slice(0, 5),
        checker: true,
        tiles: chunk.map((c) => render(getStyle(c.categoryId, c.styleId), c.effectId, LANGUAGES[2].text, { background: null, fractions: [0.6] }).frames[0.6]),
      })
    }
    sheet(`transparency/${category.id}`, `${category.name} › transparent background (60%)`, ['', '', '', '', ''], rows)
  }

  // 5. Focus sheets.
  const focusCols = POINTS.map((p) => p.label)
  const letterBalloons = getStyle('balloons', 'letter-balloons')
  sheet(
    'focus/letter-balloons-long-messages',
    'Letter Balloons › long messages',
    focusCols,
    letterBalloons.effects.map((effectId) => ({
      label: [effectName(effectId), 'long mixed message'],
      tiles: POINTS.map((p) => render(letterBalloons, effectId, LONG, { fractions: [p.fraction] }).frames[p.fraction]),
    })),
  )

  const detail = (style, effectId, text, crop, fractions, scale = 0.5) => render(style, effectId, text, { crop, fractions, scale }).frames
  const strip = (name, title, styleId, categoryId, effectId, text, crop, fractions, scale) => {
    const frames = detail(getStyle(categoryId, styleId), effectId, text, crop, fractions, scale)
    const tileW = Math.round(crop.w * scale)
    const tileH = Math.round(crop.h * scale)
    sheet(name, title, fractions.map((f) => `${(f * DURATION).toFixed(2)} s`), [{ label: [styleId, effectName(effectId)], tiles: fractions.map((f) => frames[f]) }], { tileW, tileH })
  }
  const consecutive = (start, n, step) => Array.from({ length: n }, (_, i) => +(start + i * step).toFixed(4))
  const full = { x: 0, y: 0, w: W, h: H }
  strip('focus/storm-lightning', 'Storm Clouds › consecutive frames (lightning strikes)', 'storm-clouds', 'clouds', 'fade-in', LANGUAGES[2].text, full, consecutive(0.1, 12, 1 / (DURATION * FPS)), 0.2)
  strip('focus/butterfly-wings', 'Colorful Butterflies › wing flaps (consecutive frames, 2× zoom)', 'colorful-butterflies', 'butterflies', 'fly-formation', LANGUAGES[1].text, { x: 0, y: 400, w: 1080, h: 1100 }, consecutive(0.62, 6, 1 / (DURATION * FPS)), 0.45)
  strip('focus/flower-bloom', 'Flower Bloom › growing and opening', 'flower-bloom', 'nature', 'pop-reveal', LANGUAGES[0].text, { x: 0, y: 1150, w: 1080, h: 770 }, [0.05, 0.12, 0.2, 0.3, 0.45, 0.7], 0.45)
  strip('focus/neon-glow', 'Neon Glow › ignition and tube detail', 'neon-glow', 'neon-lights', 'fade-in', LANGUAGES[2].text, { x: 60, y: 520, w: 960, h: 900 }, [0.15, 0.17, 0.2, 0.3, 0.75, 1], 0.4)
  strip('focus/golden-glitter', 'Gold Dust & Glitter Explosion › detail', 'gold-dust', 'golden-glitter', 'float-assemble', LANGUAGES[1].text, { x: 0, y: 450, w: 1080, h: 1000 }, [0.1, 0.3, 0.5, 0.75, 1], 0.4)
  strip('focus/glitter-explosion', 'Glitter Explosion › burst detail', 'glitter-explosion', 'golden-glitter', 'explosion-reveal', LANGUAGES[2].text, { x: 0, y: 450, w: 1080, h: 1000 }, [0.16, 0.2, 0.3, 0.56, 0.6, 0.75], 0.4)
  strip('focus/heart-fireworks', 'Heart Fireworks › burst shapes', 'heart-fireworks', 'fireworks', 'explosion-reveal', LANGUAGES[1].text, { x: 0, y: 0, w: 1080, h: 1300 }, [0.08, 0.16, 0.3, 0.56, 0.62, 0.8], 0.4)

  window.__audit = { done: true, images, report }
}

run().catch((error) => {
  window.__audit = { done: true, error: String(error.stack ?? error), images, report }
})

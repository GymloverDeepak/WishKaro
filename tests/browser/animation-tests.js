/**
 * Animation engine tests, run inside real Chrome (see scripts/test-browser.mjs).
 *
 * Every valid category × style × effect combination is stepped at a fixed
 * timestep (like video export) on an offscreen canvas, and the actual pixels
 * are checked: frames change over time, transparent mode keeps alpha, normal
 * mode is fully opaque, and the message is drawn and visible at the end.
 * Also renders a filmstrip gallery of all 37 styles and measures frame times.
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
  getStyle,
  layoutText,
  loadFontsForText,
} from '@/animations'
import { baseTransform } from '@/animations/shared/canvas'
import { getGradientPreset } from '@/config/backgrounds'
import { OUTPUT_HEIGHT as H, OUTPUT_WIDTH as W, TEXT_SAFE_AREA } from '@/config/output'
import { hashString } from '@/utils/random'

const MESSAGES = ['हर हर महादेव – Happy Birthday Deepak', 'Happy Birthday Deepak', 'जन्मदिन की हार्दिक शुभकामनाएँ ❤️']
const DURATION = 6
const FPS = 15
const SAMPLES = [0.1, 0.3, 0.5, 0.7, 0.95]
const SCALE = 0.25 // 270 × 480 test frames
const MIDNIGHT = { type: 'gradient', ...getGradientPreset('midnight') }

const results = []
const images = {}
const perf = []
const check = (name, pass, detail = '') => results.push({ name, pass: Boolean(pass), detail: String(detail) })

function canvas(w, h) {
  return Object.assign(document.createElement('canvas'), { width: Math.ceil(w), height: Math.ceil(h) })
}

const textStyle = createTextStyle({ color: '#f5c451', glow: 0.4 })
function sceneFor(style, effectId, message, { duration = DURATION, speed = 1 } = {}) {
  const layout = layoutText({
    text: message,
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
    durationSeconds: duration,
    speed,
    seed: hashString(`${style.id}|${effectId}|${message}`),
  })
}

/**
 * Step a scene at a fixed timestep (as export does) and snapshot the
 * frames at the requested timeline fractions.
 */
function renderTimeline(scene, { background = null, fractions = SAMPLES, scale = SCALE, duration = DURATION, speed = 1 } = {}) {
  const c = canvas(W * scale, H * scale)
  const ctx = c.getContext('2d', { willReadFrequently: true })
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  const total = Math.round(duration * FPS)
  const wanted = new Map(fractions.map((f) => [Math.max(0, Math.round(f * total) - 1), f]))
  const frames = {}
  scene.setup({ width: W, height: H })
  for (let i = 0; i < total; i++) {
    // Same timing as the engine: animation time = video time × speed.
    drawFrame(ctx, scene, { dt: speed / FPS, elapsed: ((i + 1) / FPS) * speed, size: { width: W, height: H }, background })
    if (wanted.has(i)) frames[wanted.get(i)] = ctx.getImageData(0, 0, c.width, c.height)
  }
  return { frames, canvas: c }
}

function diffFraction(a, b) {
  let changed = 0
  for (let i = 0; i < a.data.length; i += 16) {
    if (Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 3] - b.data[i + 3]) > 24) changed++
  }
  return changed / (a.data.length / 16)
}

function alphaStats(img) {
  let zero = 0
  let opaque = 0
  const n = img.data.length / 4
  for (let i = 3; i < img.data.length; i += 4) {
    if (img.data[i] === 0) zero++
    else if (img.data[i] === 255) opaque++
  }
  return { zero: zero / n, opaque: opaque / n }
}

/** The scene's own message, drawn alone at its current state. */
function textOnly(scene, scale = SCALE) {
  const c = canvas(W * scale, H * scale)
  const ctx = c.getContext('2d', { willReadFrequently: true })
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  scene.debug.text?.draw(ctx, baseTransform(ctx))
  return ctx.getImageData(0, 0, c.width, c.height)
}

function testCombination({ categoryId, styleId, effectId }, index) {
  const style = getStyle(categoryId, styleId)
  const message = MESSAGES[index % MESSAGES.length]
  const label = `${styleId} + ${effectId}`

  const scene = sceneFor(style, effectId, message)
  const { frames } = renderTimeline(scene)

  // 1. Animated: consecutive samples differ.
  const diffs = SAMPLES.slice(1).map((f, i) => diffFraction(frames[SAMPLES[i]], frames[f]))
  const animated = diffs.every((d) => d > 0.002)

  // 2. Transparency: real alpha, no painted background.
  const hold = alphaStats(frames[0.95])
  const transparent = hold.zero > 0.02 && hold.opaque < 0.6

  // 3. Message drawn and visible at the end (≥ 90% of its pixels show in the frame).
  const ref = textOnly(scene)
  let refInk = 0
  let visible = 0
  let minX = Infinity
  let maxX = -1
  let minY = Infinity
  let maxY = -1
  for (let i = 3; i < ref.data.length; i += 4) {
    if (ref.data[i] > 200) {
      refInk++
      if (frames[0.95].data[i] > 0) visible++
      const p = (i - 3) / 4
      const x = p % ref.width
      const y = Math.floor(p / ref.width)
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }
  const textOk = refInk > 200 && visible / refInk > 0.9 && minX > 2 && minY > 2 && maxX < ref.width - 2 && maxY < ref.height - 2

  // 4. Particle pools stay within their caps.
  const { particles, capacity } = scene.debug
  const bounded = capacity === 0 || particles <= capacity

  check(
    `${label}: animated, transparent, message visible, bounded`,
    animated && transparent && textOk && bounded,
    `diffs ${diffs.map((d) => d.toFixed(3)).join('/')}; alpha0 ${(hold.zero * 100).toFixed(0)}% opaque ${(hold.opaque * 100).toFixed(0)}%; text ${refInk ? ((visible / refInk) * 100).toFixed(0) : 0}% of ${refInk}px; particles ${particles}/${capacity}`,
  )
  scene.dispose()
  return { animated, transparent, textOk }
}

function testBackgroundMode() {
  for (const category of CATEGORIES) {
    for (const style of category.styles) {
      const scene = sceneFor(style, style.effects[0], MESSAGES[0])
      const { frames } = renderTimeline(scene, { background: MIDNIGHT, fractions: [0.5] })
      const { opaque } = alphaStats(frames[0.5])
      check(`${style.id}: background mode is fully opaque`, opaque > 0.999, `${(opaque * 100).toFixed(2)}% opaque`)
      scene.dispose()
    }
  }
}

function testPlaybackSemantics() {
  const style = getStyle('fireworks', 'classic-fireworks')
  // Determinism: same inputs → identical frames (required for export).
  const a = renderTimeline(sceneFor(style, 'explosion-reveal', MESSAGES[1]), { fractions: [0.6] }).frames[0.6]
  const b = renderTimeline(sceneFor(style, 'explosion-reveal', MESSAGES[1]), { fractions: [0.6] }).frames[0.6]
  check('same seed + settings → identical frames (deterministic)', diffFraction(a, b) === 0)

  // Replay: setup() again restarts from the same first frame.
  const scene = sceneFor(style, 'explosion-reveal', MESSAGES[1])
  const first = renderTimeline(scene, { fractions: [0.2] }).frames[0.2]
  const again = renderTimeline(scene, { fractions: [0.2] }).frames[0.2]
  check('replay (setup again) reproduces the timeline from the start', diffFraction(first, again) === 0)

  // Duration: the message is fully revealed by 55–60% of any duration.
  for (const duration of [3, 6, 15]) {
    const s = sceneFor(getStyle('golden-glitter', 'shimmer-reveal'), 'fade-in', MESSAGES[1], { duration })
    renderTimeline(s, { fractions: [0.6], duration })
    check(`duration ${duration}s: message settled by 60% of the timeline`, s.debug.text.settled, '')
    s.dispose()
  }

  // Speed changes particle pace, not the structure: still settled at 60%.
  const fast = sceneFor(style, 'rise-up', MESSAGES[1], { speed: 2 })
  const slow = sceneFor(style, 'rise-up', MESSAGES[1], { speed: 0.5 })
  renderTimeline(fast, { fractions: [0.6], speed: 2 })
  renderTimeline(slow, { fractions: [0.6], speed: 0.5 })
  check('speed 0.5× and 2×: message still settled by 60%', fast.debug.text.settled && slow.debug.text.settled)

  // Cleanup: dispose releases sprite memory.
  const d = sceneFor(style, 'pop-reveal', MESSAGES[0])
  renderTimeline(d, { fractions: [0.95] })
  const before = d.debug.sprites
  d.dispose()
  check('dispose() releases cached sprites', before > 0 && d.debug.sprites === 0, `${before} → ${d.debug.sprites}`)
}

/** Filmstrip per category: rows = styles, columns = timeline samples. */
function renderGallery() {
  const tileW = 216
  const tileH = 384
  const scale = tileW / W
  for (const category of CATEGORIES) {
    const sheet = canvas(tileW * SAMPLES.length, tileH * category.styles.length)
    const ctx = sheet.getContext('2d')
    category.styles.forEach((style, row) => {
      const scene = sceneFor(style, style.effects[0], MESSAGES[row % MESSAGES.length])
      const { frames } = renderTimeline(scene, { background: MIDNIGHT, scale })
      SAMPLES.forEach((f, col) => ctx.putImageData(frames[f], col * tileW, row * tileH))
      scene.dispose()
    })
    images[`gallery-${category.id}`] = sheet.toDataURL('image/png')
  }

  // Transparency sheet: every style at the hold, composited over a checkerboard
  // here in the test (the rendered frames themselves contain no background).
  const cols = 8
  const all = CATEGORIES.flatMap((c) => c.styles)
  const sheet = canvas(tileW * cols, tileH * Math.ceil(all.length / cols))
  const ctx = sheet.getContext('2d')
  all.forEach((style, i) => {
    const x = (i % cols) * tileW
    const y = Math.floor(i / cols) * tileH
    for (let cy = 0; cy < tileH; cy += 12) {
      for (let cx = 0; cx < tileW; cx += 12) {
        ctx.fillStyle = (cx + cy) % 24 === 0 ? '#3a3f55' : '#262a3b'
        ctx.fillRect(x + cx, y + cy, 12, 12)
      }
    }
    const scene = sceneFor(style, style.effects[0], MESSAGES[1])
    const { canvas: frame } = renderTimeline(scene, { scale, fractions: [0.95] })
    ctx.drawImage(frame, x, y)
    scene.dispose()
  })
  images['transparency-all-styles'] = sheet.toDataURL('image/png')
}

/**
 * Frame cost through the real rendering pipeline: an on-page canvas drawn
 * once per requestAnimationFrame, never read back (reading pixels makes
 * Chrome drop GPU acceleration for that canvas and distorts sprite costs).
 * Reports CPU time of update + render and the achieved frame interval.
 */
async function measurePerformance() {
  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;left:0;top:0;width:270px;height:480px;overflow:hidden'
  document.body.append(host)
  // Discarded warm-up pass (GPU/raster pipeline start-up), then the real measurements.
  const warmUp = { id: 'warm-up', styles: [CATEGORIES[0].styles[0]] }
  for (const [index, category] of [warmUp, ...CATEGORIES].entries()) {
    for (const style of category.styles) {
      const row = { style: style.id }
      for (const [label, scale] of [['preview', 0.5], ['export', 1]]) {
        const scene = sceneFor(style, style.effects[0], MESSAGES[0])
        const c = canvas(W * scale, H * scale)
        c.style.cssText = 'width:270px;height:480px'
        host.replaceChildren(c)
        const ctx = c.getContext('2d')
        ctx.setTransform(scale, 0, 0, scale, 0, 0)
        scene.setup({ width: W, height: H })
        // Simulate (without drawing) to just before the climax, the busiest stretch.
        const warm = Math.round(DURATION * 0.5 * 30)
        for (let i = 0; i < warm; i++) scene.update(1 / 30, (i + 1) / 30)
        const cpu = []
        const intervals = []
        let peakParticles = 0
        await new Promise((resolve) => {
          let i = 0
          let last = 0
          const tick = (now) => {
            if (i > 0) intervals.push(now - last)
            last = now
            const t0 = performance.now()
            drawFrame(ctx, scene, { dt: 1 / 30, elapsed: (warm + i + 1) / 30, size: { width: W, height: H }, background: MIDNIGHT })
            cpu.push(performance.now() - t0)
            peakParticles = Math.max(peakParticles, scene.debug.particles)
            if (++i < 61) requestAnimationFrame(tick)
            else resolve()
          }
          requestAnimationFrame(tick)
        })
        const avg = (list) => list.reduce((a, b) => a + b, 0) / list.length
        row[`${label}Cpu`] = avg(cpu.slice(1))
        row[`${label}CpuWorst`] = Math.max(...cpu.slice(1))
        row[`${label}Fps`] = 1000 / avg(intervals)
        row.particles = peakParticles
        scene.dispose()
      }
      if (index > 0) perf.push(row)
    }
  }
  host.remove()
}

async function run() {
  try {
    await Promise.all(MESSAGES.map((m) => loadFontsForText(m, { fontId: 'outfit', bold: true, italic: false })))
    await document.fonts.ready

    const combos = allCombinations()
    check('catalogue: 8 categories, 37 styles', CATEGORIES.length === 8 && CATEGORIES.flatMap((c) => c.styles).length === 37, `${combos.length} combinations`)
    combos.forEach(testCombination)
    testBackgroundMode()
    testPlaybackSemantics()
    renderGallery()
    await measurePerformance()
  } catch (error) {
    check('animation test suite ran without exceptions', false, error.stack ?? error)
  }
  window.__animationTests = { done: true, results, images, perf }
}

run()

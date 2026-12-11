/**
 * Video export tests, run inside real Chrome (see scripts/test-browser.mjs).
 *
 * Every export here is real: the app's export worker renders the Phase 4
 * scene and Mediabunny encodes it with the browser's WebCodecs encoders.
 * The output is then checked with tools that share no code with the
 * encoder or muxer:
 *   - tests/helpers/mediaInspect.js: WebM (EBML) and MP4 (box) structure
 *   - Chrome's own <video> media pipeline: decode, then read pixels back
 *   - a raw WebCodecs VideoDecoder fed the WebM's alpha stream directly
 *   - the same frame rendered on the main thread with the preview code
 */
import '@fontsource-variable/outfit'
import '@fontsource-variable/noto-sans-devanagari'
import '@fontsource-variable/noto-serif-devanagari'
import '@fontsource-variable/baloo-2'
import {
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
import { getGradientPreset } from '@/config/backgrounds'
import { OUTPUT_HEIGHT as H, OUTPUT_WIDTH as W, TEXT_SAFE_AREA } from '@/config/output'
import {
  collectFontFaces,
  createExportJob,
  compositeOverChromaGreen,
  EXPORT_FORMATS,
  GREEN_SCREEN_FORMAT,
  keyDistance,
  isFormatSupported,
  MP4_FORMAT,
  startVideoExport,
  WEBM_ALPHA_FORMAT,
} from '@/export'
import { hashString } from '@/utils/random'
import { maskPlaneStats } from '../helpers/maskPlane'
import { inspectMp4, inspectWebm } from '../helpers/mediaInspect'

const TEXTS = {
  hindi: 'जन्मदिन की हार्दिक शुभकामनाएँ',
  english: 'Happy Birthday Deepak',
  mixed: 'हर हर महादेव – Happy Birthday Deepak ❤️',
  long: 'जन्मदिन की हार्दिक शुभकामनाएँ – Happy Birthday Deepak, have a wonderful year ❤️',
}
const FONTS = ['outfit', 'baloo', 'noto-sans', 'noto-serif']
const TEXT_LOOKS = [
  { name: 'glow', options: { glow: 0.4 } },
  { name: 'shadow', options: { shadow: true, glow: 0 } },
  { name: 'outline', options: { glow: 0.2, outline: { color: '#2b1d14', widthEm: 0.06 } } },
  { name: 'gradient', options: { glow: 0.3, gradient: { angle: 90, stops: [[0, '#fff1c1'], [1, '#e3a03a']] } } },
]
const ALIGNS = ['center', 'left', 'right']
const MIDNIGHT = { type: 'gradient', ...getGradientPreset('midnight') }

const state = { done: false, results: [], perf: [], samples: {}, notes: [], error: null }
window.__exportTests = state
const check = (name, pass, detail = '') => state.results.push({ name, pass: Boolean(pass), detail: String(detail) })
const once = (target, event) => new Promise((resolve, reject) => {
  target.addEventListener(event, resolve, { once: true })
  target.addEventListener('error', () => reject(target.error ?? new Error(`${event} failed`)), { once: true })
})

/** Build an export job exactly the way the app does (fonts loaded, layout measured on the main thread). */
async function buildJob({ format, categoryId, styleId, effectId, text, fontId = 'outfit', look = TEXT_LOOKS[0], align = 'center', durationSeconds = 3, background = MIDNIGHT, speed = 1, color = '#f5c451' }) {
  const fontOptions = { fontId, bold: true, italic: false }
  await loadFontsForText(text, fontOptions)
  const textStyle = createTextStyle({ color, ...look.options })
  const layout = layoutText({
    text,
    measurer: createTextMeasurer(),
    fontForSize: (size) => buildFont({ ...fontOptions, size }),
    frame: { width: W, height: H },
    settings: { align, safeArea: TEXT_SAFE_AREA, maxFontSize: 120, minFontSize: 36 },
    effectPaddingEm: effectPaddingEm(textStyle),
  })
  return createExportJob({
    format,
    durationSeconds,
    speed,
    categoryId,
    styleId,
    effectId,
    layout,
    textStyle,
    textColor: color,
    seed: hashString(`${styleId}|${effectId}|${text}`),
    background,
    fontFaces: collectFontFaces(),
    fontRequest: { text, ...fontOptions },
  })
}

/** Run a real export through the worker; returns the blob and timing. */
async function runExport(job, options = {}) {
  state.current = `${job.formatId} ${job.categoryId}/${job.styleId}/${job.effectId}`
  return withTimeout(runExportInner(job, options), 180_000, state.current)
}

/** Fail (instead of hanging the whole suite) if a step takes longer than `ms`. */
function withTimeout(promise, ms, label) {
  let timer
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(Object.assign(new Error(`Timed out after ${ms / 1000} s: ${label}`), { code: 'test-timeout' })), ms)
    }),
  ])
}

async function runExportInner(job, options = {}) {
  const started = performance.now()
  let progressEvents = 0
  let lastRatio = 0
  let monotonic = true
  const stages = []
  const run = startVideoExport(job, {
    onProgress: ({ ratio }) => {
      progressEvents++
      if (ratio < lastRatio) monotonic = false
      lastRatio = ratio
    },
    onStage: (stage) => stages.push(stage),
    ...options,
  })
  const blob = await run.promise
  const ms = performance.now() - started
  return { blob, ms, progressEvents, lastRatio, monotonic, stages }
}

/** Main-thread render of frame `index` with the preview code (the reference). */
function referenceFrame(job, index, overrides = {}) {
  const scene = getStyle(job.categoryId, job.styleId).createScene({
    layout: overrides.layout ?? job.layout,
    textStyle: job.textStyle,
    textColor: job.textColor,
    effectId: job.effectId,
    durationSeconds: job.durationSeconds,
    speed: job.speed,
    seed: job.seed,
  })
  // Green screen renders transparent first (the worker composites afterwards).
  const background = job.chromaKey || overrides.transparent ? null : job.background
  const canvas = new OffscreenCanvas(W, H)
  const ctx = canvas.getContext('2d', { alpha: background === null, willReadFrequently: true })
  const size = { width: W, height: H }
  const dt = job.speed / job.fps
  scene.setup(size)
  for (let i = 0; i <= index; i++) drawFrame(ctx, scene, { dt: i === 0 ? 0 : dt, elapsed: i * dt, size, background })
  const image = ctx.getImageData(0, 0, W, H)
  scene.dispose()
  if (job.chromaKey && !overrides.transparent) compositeOverChromaGreen(image.data)
  return image
}

/**
 * Green-screen checks on a decoded frame, using the transparent reference
 * render to know where content is. "Empty" = 16 × 16 blocks with no content
 * at all (the codec's own block size; edges are excluded because H.264's
 * 4:2:0 chroma and ringing mix neighbouring colours).
 */
function greenScreenStats(decoded, layer) {
  const BLOCK = 16
  let emptyPx = 0
  let exact = 0
  let maxDev = 0
  let devSum = 0
  let keyable = 0
  for (let by = 0; by + BLOCK <= H; by += BLOCK) {
    for (let bx = 0; bx + BLOCK <= W; bx += BLOCK) {
      // Empty = no content in this block or its neighbours (≥ 16 px from content), so
      // H.264 deblocking / 4:2:0 chroma from nearby content can't reach it.
      let empty = true
      const y0 = Math.max(0, by - BLOCK)
      const y1 = Math.min(H, by + 2 * BLOCK)
      const x0 = Math.max(0, bx - BLOCK)
      const x1 = Math.min(W, bx + 2 * BLOCK)
      for (let y = y0; y < y1 && empty; y++) for (let x = x0; x < x1; x++) if (layer.data[(y * W + x) * 4 + 3] !== 0) { empty = false; break }
      if (!empty) continue
      for (let y = by; y < by + BLOCK; y += 2) {
        for (let x = bx; x < bx + BLOCK; x += 2) {
          const i = (y * W + x) * 4
          const dev = Math.max(Math.abs(decoded.data[i]), Math.abs(decoded.data[i + 1] - 255), Math.abs(decoded.data[i + 2]))
          // Keyable: still the key's hue (≤ 3°) at ≥ 90 % of its chroma, which is what a chroma keyer matches.
          const kd = keyDistance(decoded.data[i], decoded.data[i + 1], decoded.data[i + 2])
          if (Math.abs(kd.angle) <= 3 && kd.chroma >= 0.9) keyable++
          emptyPx++
          devSum += dev
          if (dev === 0) exact++
          if (dev > maxDev) maxDev = dev
        }
      }
    }
  }
  // Content that a keyer could mistake for the background: opaque content pixels close to the key in hue.
  let content = 0
  let nearKeyDecoded = 0
  let nearKeyOriginal = 0
  // Interior = opaque content whose 5 × 5 neighbourhood is all opaque content: what the
  // chroma-safe colours decide. Edges also get green from 4:2:0 chroma (codec bleed), counted apart.
  let nearKeyEdge = 0
  const opaqueAt = (x, y) => layer.data[(y * W + x) * 4 + 3] === 255
  for (let y = 2; y < H - 2; y += 3) {
    for (let x = 2; x < W - 2; x += 3) {
      const i = (y * W + x) * 4
      if (layer.data[i + 3] !== 255) continue
      let interior = true
      for (let dy = -2; dy <= 2 && interior; dy += 2) for (let dx = -2; dx <= 2; dx += 2) if (!opaqueAt(x + dx, y + dy)) { interior = false; break }
      const d = keyDistance(decoded.data[i], decoded.data[i + 1], decoded.data[i + 2])
      const near = Math.abs(d.angle) < 30 && d.chroma > 0.25
      if (!interior) {
        if (near) nearKeyEdge++
        continue
      }
      content++
      const o = keyDistance(layer.data[i], layer.data[i + 1], layer.data[i + 2])
      if (Math.abs(o.angle) < 30 && o.chroma > 0.25) nearKeyOriginal++
      if (near) nearKeyDecoded++
    }
  }
  let opaque = true
  for (let i = 3; i < decoded.data.length; i += 4) if (decoded.data[i] !== 255) { opaque = false; break }
  return { emptyPx, keyableShare: emptyPx ? keyable / emptyPx : 0, exactShare: emptyPx ? exact / emptyPx : 0, meanDev: emptyPx ? devSum / emptyPx : 0, maxDev, content, nearKeyOriginal, nearKeyDecoded, nearKeyEdge, opaque }
}

/** Decode frames with Chrome's media pipeline (<video>), at the centre of each frame's display time. */
async function decodeWithVideoElement(blob, frameIndices, fps = 30) {
  const url = URL.createObjectURL(blob)
  const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', src: url })
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H })
  const ctx = canvas.getContext('2d', { alpha: true, willReadFrequently: true })
  try {
    await once(video, 'loadeddata')
    const frames = []
    for (const index of frameIndices) {
      video.currentTime = (index + 0.5) / fps
      await once(video, 'seeked')
      ctx.clearRect(0, 0, W, H)
      ctx.drawImage(video, 0, 0, W, H)
      frames.push(ctx.getImageData(0, 0, W, H))
    }
    return { frames, duration: video.duration, width: video.videoWidth, height: video.videoHeight }
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
}

/** Short real playback: does the video actually advance when played? */
async function playbackCheck(blob) {
  const url = URL.createObjectURL(blob)
  const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, src: url })
  try {
    await once(video, 'canplay')
    await video.play()
    await new Promise((r) => setTimeout(r, 700))
    const advanced = video.currentTime
    video.pause()
    return { advanced, error: video.error?.message ?? null }
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
}

function alphaStats(image) {
  let zero = 0
  let partial = 0
  let opaque = 0
  const d = image.data
  for (let i = 3; i < d.length; i += 4) {
    const a = d[i]
    if (a === 0) zero++
    else if (a === 255) opaque++
    else partial++
  }
  const total = d.length / 4
  return { zero: zero / total, partial: partial / total, opaque: opaque / total }
}

/** Mean absolute difference of one channel (3 = alpha) or RGB (-1), optionally inside a rect. */
function meanDiff(a, b, channel, rect = { x: 0, y: 0, width: W, height: H }) {
  let sum = 0
  let n = 0
  const x0 = Math.max(0, Math.floor(rect.x))
  const y0 = Math.max(0, Math.floor(rect.y))
  const x1 = Math.min(W, Math.ceil(rect.x + rect.width))
  const y1 = Math.min(H, Math.ceil(rect.y + rect.height))
  for (let y = y0; y < y1; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      const i = (y * W + x) * 4
      if (channel === -1) {
        sum += Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2])
        n += 3
      } else {
        sum += Math.abs(a.data[i + channel] - b.data[i + channel])
        n++
      }
    }
  }
  return n ? sum / n : 0
}

/** RGB difference over pixels that are opaque in the reference (straight colour is only meaningful there). */
function opaqueRgbDiff(decoded, reference, rect) {
  let sum = 0
  let n = 0
  for (let y = Math.floor(rect.y); y < rect.y + rect.height; y += 2) {
    for (let x = Math.floor(rect.x); x < rect.x + rect.width; x += 2) {
      const i = (y * W + x) * 4
      if (reference.data[i + 3] !== 255) continue
      sum += Math.abs(decoded.data[i] - reference.data[i]) + Math.abs(decoded.data[i + 1] - reference.data[i + 1]) + Math.abs(decoded.data[i + 2] - reference.data[i + 2])
      n += 3
    }
  }
  return n ? sum / n : 0
}

/** Pad the text block a little so glow and outlines are included. */
const textRect = (layout) => ({ x: layout.block.x - 20, y: layout.block.y - 20, width: layout.block.width + 40, height: layout.block.height + 40 })

/** Decode one VP9 frame (here: the alpha stream) with a raw WebCodecs decoder; returns its luma plane stats. */
async function decodeAlphaPayload(payload, codec) {
  let decoded = null
  const decoder = new VideoDecoder({
    output: (frame) => {
      decoded = frame
    },
    error: (e) => {
      throw e
    },
  })
  decoder.configure({ codec, codedWidth: W, codedHeight: H })
  decoder.decode(new EncodedVideoChunk({ type: 'key', timestamp: 0, data: payload }))
  await decoder.flush()
  decoder.close()
  if (!decoded) throw new Error('alpha decode produced no frame')
  const format = decoded.format
  const rect = { x: 0, y: 0, width: decoded.codedWidth, height: decoded.codedHeight }
  const size = decoded.allocationSize({ rect })
  const buffer = new Uint8Array(size)
  const layout = await decoded.copyTo(buffer, { rect })
  // Planar (desktop: NV12/I420) or packed (Android: RGBA…) output; see tests/helpers/maskPlane.js.
  const { offset, stride } = layout[0]
  const stats = maskPlaneStats(buffer, { format, offset, stride, width: decoded.codedWidth, height: decoded.codedHeight })
  const width = decoded.displayWidth
  const height = decoded.displayHeight
  decoded.close()
  return { format, width, height, ...stats }
}

const toBase64 = async (blob) => {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

// ---------------------------------------------------------------------------

async function capabilityTests() {
  const support = {}
  for (const format of EXPORT_FORMATS) support[format.id] = await isFormatSupported(format.id)
  check('Capability detection: MP4 (H.264 1080×1920) reported supported in desktop Chrome', support[MP4_FORMAT.id])
  check('Capability detection: Transparent WebM (VP9) reported supported in desktop Chrome', support[WEBM_ALPHA_FORMAT.id])
  const alphaKeep = await VideoEncoder.isConfigSupported({ codec: WEBM_ALPHA_FORMAT.codec, width: W, height: H, alpha: 'keep' }).then(
    (r) => r.supported,
    () => false,
  )
  state.notes.push(`WebCodecs VP9 with alpha:'keep' natively supported: ${alphaKeep} (the exporter does not rely on it)`)
  state.notes.push(`Browser: ${navigator.userAgent}`)
  return support
}

/** The primary transparent sample: deep checks on one export. */
async function webmAlphaDeepTest() {
  const job = await buildJob({
    format: WEBM_ALPHA_FORMAT,
    categoryId: 'fireworks',
    styleId: 'heart-fireworks',
    effectId: 'explosion-reveal',
    text: TEXTS.mixed,
    durationSeconds: 3,
  })
  const { blob, ms, monotonic, lastRatio, stages, progressEvents } = await runExport(job)
  state.samples['wishkaro-sample-transparent.webm'] = await toBase64(blob)
  state.perf.push({ name: 'WebM alpha 3 s (heart fireworks, mixed text)', ms, frames: job.totalFrames, bytes: blob.size })
  check('WebM: progress reported, monotonic, reaches 100 %', progressEvents > 3 && monotonic && lastRatio === 1, `${progressEvents} updates`)
  check('WebM: stages fonts → rendering → finalizing (an encoder retry is allowed and reported)', ['fonts,rendering,finalizing', 'fonts,rendering,retrying,finalizing'].includes(stages.join(',')), stages.join(','))
  check('WebM: Blob has MIME type video/webm', blob.type === 'video/webm', blob.type)
  const webmMbps = (blob.size * 8) / job.durationSeconds / 1e6
  check('WebM: bitrate near the 8 Mbit/s target per stream (colour + alpha ≤ 2 × 8 × 1.5)', webmMbps < 24, `${webmMbps.toFixed(1)} Mbit/s`)

  // 1. Container structure (independent EBML reader).
  const webm = inspectWebm(await blob.arrayBuffer())
  const v = webm.video
  check('WebM container: EBML DocType "webm"', webm.docType === 'webm', webm.docType)
  check('WebM track: codec V_VP9', v?.codecId === 'V_VP9', v?.codecId)
  check('WebM track: 1080 × 1920', v?.width === 1080 && v?.height === 1920, `${v?.width}×${v?.height}`)
  check('WebM track: AlphaMode = 1 (alpha declared)', v?.alphaMode === 1, v?.alphaMode)
  check('WebM track: MaxBlockAdditionID ≥ 1', v?.maxBlockAdditionId >= 1, v?.maxBlockAdditionId)
  check('WebM: exactly 90 frames for 3 s × 30 FPS', webm.frames.length === 90, webm.frames.length)
  const withAlpha = webm.frames.filter((f) => f.alphaSize > 0 && f.alphaAddId === 1).length
  check('WebM: every frame carries an alpha BlockAdditional (BlockAddID 1)', withAlpha === webm.frames.length, `${withAlpha}/${webm.frames.length}`)
  const deltas = webm.frames.slice(1).map((f, i) => f.timestampMs - webm.frames[i].timestampMs)
  const avgDelta = deltas.reduce((a, b) => a + b, 0) / deltas.length
  check('WebM: timestamps strictly increasing, ~33.3 ms apart (30 FPS)', deltas.every((d) => d > 0 && d <= 34) && Math.abs(avgDelta - 1000 / 30) < 0.2, `avg ${avgDelta.toFixed(2)} ms, first ${webm.frames[0]?.timestampMs} ms`)
  check('WebM: first frame at 0 ms and is a key frame', webm.frames[0]?.timestampMs === 0 && webm.frames[0]?.key)
  check('WebM: duration ≈ 3.0 s', Math.abs((webm.durationSeconds ?? 0) - 3) < 0.05, webm.durationSeconds?.toFixed(3))

  // 2. Raw decode of the alpha stream (WebCodecs, bypassing muxer and media pipeline).
  const keyFrame = webm.payload(0)
  const lastKey = webm.frames.map((f, i) => (f.key ? i : -1)).filter((i) => i >= 0).at(-1)
  const alpha0 = await decodeAlphaPayload(keyFrame.alpha, WEBM_ALPHA_FORMAT.codec)
  const alphaLast = await decodeAlphaPayload(webm.payload(lastKey).alpha, WEBM_ALPHA_FORMAT.codec)
  state.notes.push(`Raw alpha stream decode, frame 0: ${JSON.stringify(alpha0)}`)
  state.notes.push(`Raw alpha stream decode, key frame ${lastKey}: ${JSON.stringify(alphaLast)}`)
  check('Alpha stream decodes as its own 1080×1920 VP9 frame', alpha0.width === 1080 && alpha0.height === 1920, `${alpha0.width}×${alpha0.height} ${alpha0.format}`)
  check('Alpha stream (late key frame): has fully transparent (≈0) and fully opaque (≈255) areas', alphaLast.min <= 2 && alphaLast.max >= 253 && alphaLast.zeroShare > 0.3 && alphaLast.fullShare > 0.002, `min ${alphaLast.min} max ${alphaLast.max}, zero ${(alphaLast.zeroShare * 100).toFixed(1)} %, full ${(alphaLast.fullShare * 100).toFixed(2)} %, partial ${(alphaLast.midShare * 100).toFixed(2)} %`)

  // 3. Chrome <video> decode → pixels.
  const indices = [0, 45, 75, 89]
  const decoded = await decodeWithVideoElement(blob, indices)
  check('<video> decodes the WebM: 1080 × 1920, duration ≈ 3 s', decoded.width === 1080 && decoded.height === 1920 && Math.abs(decoded.duration - 3) < 0.1, `${decoded.width}×${decoded.height}, ${decoded.duration.toFixed(3)} s`)
  const last = decoded.frames.at(-1)
  const stats = alphaStats(last)
  const statsText = (s) => `alpha 0: ${(s.zero * 100).toFixed(1)} %, partial: ${(s.partial * 100).toFixed(2)} %, 255: ${(s.opaque * 100).toFixed(2)} %`
  state.notes.push(`Decoded final WebM frame (Chrome <video>): ${statsText(stats)}`)
  check('Decoded WebM: transparent pixels have alpha = 0 (most of the frame)', stats.zero > 0.5, statsText(stats))
  check('Decoded WebM: partially transparent pixels exist (glow, sparks, anti-aliasing)', stats.partial > 0.001, statsText(stats))
  check('Decoded WebM: opaque pixels exist (text and particles)', stats.opaque > 0.003, statsText(stats))
  check('Decoded WebM: not an opaque video with a black background', stats.opaque < 0.9 && stats.zero > 0.5)
  const corner = (img, x, y) => img.data[(y * W + x) * 4 + 3]
  const cornersTransparent = decoded.frames.every((img) => [corner(img, 4, 4), corner(img, W - 5, 4), corner(img, 4, H - 5), corner(img, W - 5, H - 5)].filter((a) => a === 0).length >= 3)
  check('Decoded WebM: frame corners transparent in every sampled frame', cornersTransparent)

  // Editor-style overlay: the decoded frame over a green "video" layer must let it show through.
  const layer = new OffscreenCanvas(W, H)
  const lctx = layer.getContext('2d', { willReadFrequently: true })
  lctx.fillStyle = '#00ff00'
  lctx.fillRect(0, 0, W, H)
  lctx.drawImage(await createImageBitmap(last), 0, 0)
  const over = lctx.getImageData(0, 0, W, H).data
  let green = 0
  let black = 0
  for (let i = 0; i < over.length; i += 16) {
    if (over[i] === 0 && over[i + 1] === 255 && over[i + 2] === 0) green++
    if (over[i] < 8 && over[i + 1] < 8 && over[i + 2] < 8) black++
  }
  const samples = over.length / 16
  check('Overlay test: composited over a green layer, the layer shows through (no black box)', green / samples > 0.5 && black / samples < 0.01, `green ${((green / samples) * 100).toFixed(1)} %, black ${((black / samples) * 100).toFixed(2)} %`)

  // 4. Fidelity: decoded frames vs the same frames rendered with the preview code.
  const rect = textRect(job.layout)
  for (const [k, index] of indices.entries()) {
    const reference = referenceFrame(job, index)
    const alphaDiff = meanDiff(decoded.frames[k], reference, 3)
    const refStats = alphaStats(reference)
    check(`Frame ${index}: decoded alpha matches the preview render (mean |Δα| < 6)`, alphaDiff < 6, `|Δα| ${alphaDiff.toFixed(2)}; reference transparent ${(refStats.zero * 100).toFixed(1)} %`)
    if (index === 89) {
      const textDiff = opaqueRgbDiff(decoded.frames[k], reference, rect)
      check('Final frame: text colours match the preview render (opaque text pixels, mean |ΔRGB| < 12)', textDiff < 12, textDiff.toFixed(2))
    }
  }
  return job
}

/** The primary MP4 sample: deep checks on one export. */
async function mp4DeepTest() {
  const job = await buildJob({
    format: MP4_FORMAT,
    categoryId: 'romantic-hearts',
    styleId: 'love-particles',
    effectId: 'float-assemble',
    text: TEXTS.hindi,
    fontId: 'noto-sans',
    durationSeconds: 5,
    background: { type: 'gradient', ...getGradientPreset('midnight') },
  })
  const { blob, ms } = await runExport(job)
  state.samples['wishkaro-sample-normal.mp4'] = await toBase64(blob)
  state.perf.push({ name: 'MP4 5 s (love particles, Hindi)', ms, frames: job.totalFrames, bytes: blob.size })
  check('MP4: Blob has MIME type video/mp4', blob.type === 'video/mp4', blob.type)
  const mp4Mbps = (blob.size * 8) / job.durationSeconds / 1e6
  check('MP4: bitrate near the 8 Mbit/s target (≤ 1.5 ×)', mp4Mbps < 12, `${mp4Mbps.toFixed(1)} Mbit/s`)

  const mp4 = inspectMp4(await blob.arrayBuffer())
  const v = mp4.video
  check('MP4 container: ftyp present, ISO brand', ['isom', 'mp42', 'iso5', 'avc1', 'mp41'].includes(mp4.majorBrand), `${mp4.majorBrand} [${mp4.compatibleBrands.join(', ')}]`)
  check('MP4 container: moov before mdat (fast start, streamable)', mp4.topLevel.indexOf('moov') < mp4.topLevel.indexOf('mdat'), mp4.topLevel.join(' '))
  check('MP4 track: codec avc1 (H.264), High profile', v?.codec === 'avc1' && v?.avcProfile === 100, `${v?.codec}, profile ${v?.avcProfile}, level ${v?.avcLevel}`)
  check('MP4 track: 1080 × 1920', v?.width === 1080 && v?.height === 1920, `${v?.width}×${v?.height}`)
  check('MP4: exactly 150 frames for 5 s × 30 FPS', v?.sampleCount === 150, v?.sampleCount)
  check('MP4: 30 FPS (constant frame duration)', Math.abs((mp4.fps ?? 0) - 30) < 0.01 && v?.sampleDeltas.length === 1, `${mp4.fps?.toFixed(3)} fps, stts ${JSON.stringify(v?.sampleDeltas)}`)
  check('MP4: duration 5.0 s', Math.abs((mp4.durationSeconds ?? 0) - 5) < 0.01, mp4.durationSeconds?.toFixed(3))
  check('MP4: key frames present (stss) every ~2 s', (v?.syncSamples ?? 0) >= 3, `${v?.syncSamples} sync samples`)

  const playback = await playbackCheck(blob)
  check('MP4 plays in Chrome <video> (time advances, no media error)', playback.advanced > 0.2 && !playback.error, `advanced ${playback.advanced.toFixed(2)} s`)

  const decoded = await decodeWithVideoElement(blob, [0, 75, 149])
  check('<video> decodes the MP4: 1080 × 1920, duration ≈ 5 s', decoded.width === 1080 && decoded.height === 1920 && Math.abs(decoded.duration - 5) < 0.1, `${decoded.width}×${decoded.height}, ${decoded.duration.toFixed(3)} s`)
  const allOpaque = decoded.frames.every((f) => alphaStats(f).opaque === 1)
  check('Decoded MP4: every pixel opaque (selected background included)', allOpaque)
  const reference = referenceFrame(job, 149)
  const fullDiff = meanDiff(decoded.frames[2], reference, -1)
  const textDiff = meanDiff(decoded.frames[2], reference, -1, textRect(job.layout))
  check('MP4 final frame matches the preview render (mean |ΔRGB| < 6 overall)', fullDiff < 6, fullDiff.toFixed(2))
  check('MP4 final frame: Hindi text region matches the preview render (mean |ΔRGB| < 10)', textDiff < 10, textDiff.toFixed(2))

  // Negative control: the comparison must notice a different font.
  const otherFont = layoutText({
    text: TEXTS.hindi,
    measurer: createTextMeasurer(),
    fontForSize: (size) => buildFont({ fontId: 'noto-serif', bold: true, italic: false, size }),
    frame: { width: W, height: H },
    settings: { safeArea: TEXT_SAFE_AREA, maxFontSize: 120, minFontSize: 36 },
    effectPaddingEm: effectPaddingEm(job.textStyle),
  })
  await loadFontsForText(TEXTS.hindi, { fontId: 'noto-serif', bold: true, italic: false })
  const wrongFont = referenceFrame(job, 149, { layout: otherFont })
  const wrongDiff = meanDiff(decoded.frames[2], wrongFont, -1, textRect(job.layout))
  check('Control: the text comparison detects a wrong font (serif vs sans ≫ threshold)', wrongDiff > textDiff * 2 && wrongDiff > 10, `${wrongDiff.toFixed(2)} vs ${textDiff.toFixed(2)}`)
  return job
}

/** Green Screen MP4 on the greenest style (leaves, forest), Hindi text: real encode, independent checks. */
async function greenScreenDeepTest() {
  const job = await buildJob({
    format: GREEN_SCREEN_FORMAT,
    categoryId: 'nature',
    styleId: 'green-forest',
    effectId: 'rise-up',
    text: TEXTS.hindi,
    fontId: 'baloo',
    durationSeconds: 5,
    background: { type: 'color', color: '#ff00ff' }, // must be ignored
  })
  check('Green screen job: background forced to #00FF00, chroma-safe on', job.background === '#00ff00' && job.chromaKey === true)
  const { blob, ms } = await runExport(job)
  state.samples['wishkaro-sample-greenscreen-nature.mp4'] = await toBase64(blob)
  state.perf.push({ name: 'Green Screen MP4 5 s (green forest, Hindi)', ms, frames: job.totalFrames, bytes: blob.size })
  const mp4 = inspectMp4(await blob.arrayBuffer())
  const v = mp4.video
  check('Green MP4 container: ftyp/moov-first, avc1 High', mp4.topLevel.indexOf('moov') < mp4.topLevel.indexOf('mdat') && v?.codec === 'avc1' && v?.avcProfile === 100, `${mp4.majorBrand}, ${v?.codec}, profile ${v?.avcProfile}`)
  check('Green MP4: 1080 × 1920, 150 frames, 30.000 FPS, 5.000 s', v?.width === 1080 && v?.height === 1920 && v?.sampleCount === 150 && Math.abs(mp4.fps - 30) < 0.01 && Math.abs(mp4.durationSeconds - 5) < 0.01, `${v?.width}×${v?.height}, ${v?.sampleCount}, ${mp4.fps?.toFixed(3)} fps, ${mp4.durationSeconds?.toFixed(3)} s`)
  const playback = await playbackCheck(blob)
  check('Green MP4 plays in Chrome <video>', playback.advanced > 0.2 && !playback.error, `advanced ${playback.advanced.toFixed(2)} s`)

  const indices = [0, 15, 30, 45, 60, 75, 149]
  const decoded = await decodeWithVideoElement(blob, indices)
  for (const [k, index] of indices.entries()) {
    const layer = referenceFrame(job, index, { transparent: true })
    const gs = greenScreenStats(decoded.frames[k], layer)
    state.notes.push(`Green screen frame ${index}: ${JSON.stringify({ ...gs, exactShare: +gs.exactShare.toFixed(4), meanDev: +gs.meanDev.toFixed(3) })}`)
    check(`Green frame ${index}: every pixel opaque`, gs.opaque)
    check(`Green frame ${index}: decoded background is keyable green everywhere (key hue ±3°, ≥ 90 % chroma)`, gs.keyableShare >= 0.999, `keyable ${(gs.keyableShare * 100).toFixed(2)} %; exactly (0,255,0): ${(gs.exactShare * 100).toFixed(2)} %, mean dev ${gs.meanDev.toFixed(3)}, max ${gs.maxDev}`)
    if (index >= 60) check(`Green frame ${index}: background decodes as exactly RGB(0,255,0) (≥95 % of clear areas)`, gs.exactShare > 0.95, `${(gs.exactShare * 100).toFixed(2)} % exact`)
    const input = referenceFrame(job, index)
    const layerAlpha = referenceFrame(job, index, { transparent: true })
    let inputExact = true
    for (let p = 0; p < input.data.length; p += 4) if (layerAlpha.data[p + 3] === 0 && (input.data[p] !== 0 || input.data[p + 1] !== 255 || input.data[p + 2] !== 0 || input.data[p + 3] !== 255)) { inputExact = false; break }
    check(`Green frame ${index}: encoder input is exactly RGB(0,255,0) wherever nothing is drawn`, inputExact)
    if (index > 0) {
      check(`Green frame ${index}: no content interior left near the key colour (chroma-safe)`, gs.nearKeyDecoded === 0, `${gs.nearKeyDecoded} of ${gs.content} interior px; without the adjustment: ${gs.nearKeyOriginal}; codec edge bleed px: ${gs.nearKeyEdge}`)
    }
  }
  const final = referenceFrame(job, 149)
  const finalDecoded = decoded.frames.at(-1)
  const textDiff = meanDiff(finalDecoded, final, -1, textRect(job.layout))
  let textVisible = 0
  const r = textRect(job.layout)
  for (let y = Math.floor(r.y); y < r.y + r.height; y += 2) for (let x = Math.floor(r.x); x < r.x + r.width; x += 2) { const i = (y * W + x) * 4; const d = finalDecoded.data; if (Math.abs(keyDistance(d[i], d[i + 1], d[i + 2]).angle) > 30 || keyDistance(d[i], d[i + 1], d[i + 2]).chroma < 0.25) textVisible++ }
  check('Green final frame: Hindi text region matches the composited reference (mean |ΔRGB| < 10)', textDiff < 10, textDiff.toFixed(2))
  check('Green final frame: the text is visible (non-key pixels in the text area)', textVisible > 2000, `${textVisible} px`)
  // Worst case: pure #00FF00 text over neon-green lasers.
  const neon = await buildJob({ format: GREEN_SCREEN_FORMAT, categoryId: 'neon-lights', styleId: 'laser-reveal', effectId: 'fade-in', text: TEXTS.mixed, durationSeconds: 3, color: '#00ff00' })
  const neonRun = await runExport(neon)
  state.samples['wishkaro-sample-greenscreen-neon-green-text.mp4'] = await toBase64(neonRun.blob)
  const [neonFrame] = (await decodeWithVideoElement(neonRun.blob, [89])).frames
  const neonStats = greenScreenStats(neonFrame, referenceFrame(neon, 89, { transparent: true }))
  let neonText = 0
  const nr = textRect(neon.layout)
  for (let y = Math.floor(nr.y); y < nr.y + nr.height; y += 2) for (let x = Math.floor(nr.x); x < nr.x + nr.width; x += 2) { const i = (y * W + x) * 4; const k = keyDistance(neonFrame.data[i], neonFrame.data[i + 1], neonFrame.data[i + 2]); if (Math.abs(k.angle) > 30 || k.chroma < 0.25) neonText++ }
  check('Pure #00FF00 text + neon-green lasers: no content interior near the key, text still visible', neonStats.nearKeyDecoded === 0 && neonStats.nearKeyOriginal > 300 && neonText > 2000, `interior near key ${neonStats.nearKeyDecoded} (unadjusted ${neonStats.nearKeyOriginal}), edge bleed px ${neonStats.nearKeyEdge}, visible text px ${neonText}`)

  const greenest = referenceFrame(job, 149, { transparent: true })
  const before = greenScreenStats(final, greenest).nearKeyOriginal
  check('Control: green forest really contains key-like greens that the adjustment had to move', before > 100, `${before} interior px (sampled every 3rd px)`)
}

/** All 8 categories, both formats, with Hindi / English / mixed text and different fonts and looks. */
async function categoryMatrix() {
  const languages = ['hindi', 'english', 'mixed']
  let i = 0
  for (const category of CATEGORIES) {
    const style = category.styles[0]
    for (const format of [WEBM_ALPHA_FORMAT, MP4_FORMAT, GREEN_SCREEN_FORMAT]) {
      const effectId = style.effects[i % style.effects.length]
      const language = languages[i % languages.length]
      const job = await buildJob({
        format,
        categoryId: category.id,
        styleId: style.id,
        effectId,
        text: TEXTS[language],
        fontId: FONTS[i % FONTS.length],
        look: TEXT_LOOKS[i % TEXT_LOOKS.length],
        durationSeconds: 3,
      })
      i++
      const label = `${format.label}: ${category.name} › ${style.name} + ${effectId}, ${language}`
      try {
        const { blob, ms } = await runExport(job)
        const ok = await withTimeout(verifyExport(job, blob, format), 120_000, `verify ${label}`)
        state.perf.push({ name: label, ms, frames: job.totalFrames, bytes: blob.size })
        check(label, ok.pass, ok.detail)
      } catch (error) {
        check(label, false, `${error.code ?? error.name}: ${error.detail ?? error.message}`)
      }
    }
  }
}

/** Every one of the 37 styles as transparent WebM, rotating effects (all 8), languages, fonts, looks and alignment. */
async function styleMatrix() {
  const languages = ['english', 'hindi', 'mixed', 'long']
  const coveredEffects = new Set()
  let i = 0
  for (const category of CATEGORIES) {
    for (const style of category.styles) {
      const effectId = style.effects.find((e) => !coveredEffects.has(e)) ?? style.effects[i % style.effects.length]
      coveredEffects.add(effectId)
      const language = languages[i % languages.length]
      const job = await buildJob({
        format: WEBM_ALPHA_FORMAT,
        categoryId: category.id,
        styleId: style.id,
        effectId,
        text: TEXTS[language],
        fontId: FONTS[(i + 1) % FONTS.length],
        look: TEXT_LOOKS[(i + 2) % TEXT_LOOKS.length],
        align: ALIGNS[i % ALIGNS.length],
        durationSeconds: 3,
      })
      i++
      const label = `WebM alpha: ${style.name} + ${effectId}, ${language}`
      try {
        const { blob } = await runExport(job)
        const ok = await withTimeout(verifyExport(job, blob, WEBM_ALPHA_FORMAT), 120_000, `verify ${label}`)
        check(label, ok.pass, ok.detail)
      } catch (error) {
        check(label, false, `${error.code ?? error.name}: ${error.detail ?? error.message}`)
      }
    }
  }
  check('Style matrix covered all 8 effects', coveredEffects.size === 8, [...coveredEffects].join(', '))
}

/** Structure + final decoded frame vs preview render. */
async function verifyExport(job, blob, format) {
  const buffer = await blob.arrayBuffer()
  const last = job.totalFrames - 1
  const [decoded] = (await decodeWithVideoElement(blob, [last])).frames
  const reference = referenceFrame(job, last)
  const rect = textRect(job.layout)
  if (format.alpha) {
    const webm = inspectWebm(buffer)
    const alphaFrames = webm.frames.filter((f) => f.alphaSize > 0).length
    const stats = alphaStats(decoded)
    const refStats = alphaStats(reference)
    const alphaDiff = meanDiff(decoded, reference, 3)
    const textDiff = opaqueRgbDiff(decoded, reference, rect)
    const pass =
      webm.video?.alphaMode === 1 &&
      webm.frames.length === job.totalFrames &&
      alphaFrames === job.totalFrames &&
      Math.abs(stats.zero - refStats.zero) < 0.03 &&
      stats.opaque > 0 &&
      alphaDiff < 6 &&
      textDiff < 14
    return { pass, detail: `${webm.frames.length} frames (${alphaFrames} with alpha), transparent ${(stats.zero * 100).toFixed(1)} % (ref ${(refStats.zero * 100).toFixed(1)} %), |Δα| ${alphaDiff.toFixed(2)}, text |ΔRGB| ${textDiff.toFixed(2)}, ${(blob.size / 1e6).toFixed(2)} MB` }
  }
  const mp4 = inspectMp4(buffer)
  if (format.chromaKey) {
    const gs = greenScreenStats(decoded, referenceFrame(job, last, { transparent: true }))
    const textDiff = meanDiff(decoded, reference, -1, rect)
    const pass = mp4.video?.codec === 'avc1' && mp4.video?.sampleCount === job.totalFrames && Math.abs(mp4.fps - 30) < 0.01 && gs.opaque && gs.keyableShare >= 0.999 && gs.nearKeyDecoded === 0 && textDiff < 12
    return { pass, detail: `${mp4.video?.sampleCount} frames, opaque ${gs.opaque}, background keyable ${(gs.keyableShare * 100).toFixed(2)} %, exact ${(gs.exactShare * 100).toFixed(1)} % (max dev ${gs.maxDev}), content interior near key ${gs.nearKeyDecoded} (unadjusted ${gs.nearKeyOriginal}), edge bleed px ${gs.nearKeyEdge}, text |ΔRGB| ${textDiff.toFixed(2)}, ${(blob.size / 1e6).toFixed(2)} MB` }
  }
  const fullDiff = meanDiff(decoded, reference, -1)
  const textDiff = meanDiff(decoded, reference, -1, rect)
  const opaque = alphaStats(decoded).opaque === 1
  const pass = mp4.video?.codec === 'avc1' && mp4.video?.sampleCount === job.totalFrames && Math.abs(mp4.fps - 30) < 0.01 && opaque && fullDiff < 8 && textDiff < 12
  return { pass, detail: `${mp4.video?.sampleCount} frames, ${mp4.fps?.toFixed(2)} fps, opaque ${opaque}, |ΔRGB| ${fullDiff.toFixed(2)} (text ${textDiff.toFixed(2)}), ${(blob.size / 1e6).toFixed(2)} MB` }
}

/** Cancelling, then exporting again; and the error paths of a real worker. */
async function controlTests() {
  const job = await buildJob({ format: WEBM_ALPHA_FORMAT, categoryId: 'clouds', styleId: 'storm-clouds', effectId: 'fade-in', text: TEXTS.english, durationSeconds: 15 })
  let run
  const cancelledAt = await new Promise((resolve) => {
    run = startVideoExport(job, {
      onProgress: ({ ratio }) => {
        if (ratio > 0.1 && !resolve.done) {
          resolve.done = true
          resolve(performance.now())
          run.cancel()
        }
      },
    })
  })
  const outcome = await run.promise.then(
    () => 'resolved',
    (e) => e.code,
  )
  const cancelMs = performance.now() - cancelledAt
  check('Cancel mid-export: rejects with "cancelled" quickly', outcome === 'cancelled' && cancelMs < 2000, `${outcome} after ${cancelMs.toFixed(0)} ms`)

  const again = await buildJob({ format: MP4_FORMAT, categoryId: 'nature', styleId: 'flower-bloom', effectId: 'pop-reveal', text: TEXTS.english, durationSeconds: 3 })
  const { blob } = await runExport(again)
  check('After a cancel, the next export completes normally', inspectMp4(await blob.arrayBuffer()).video?.sampleCount === 90)

  const badStyle = { ...again, styleId: 'no-such-style' }
  const badStyleCode = await runExport(badStyle).then(() => 'resolved', (e) => e.code)
  check('Worker: unknown style → "invalid-settings" error (no crash)', badStyleCode === 'invalid-settings', badStyleCode)

  const badCodec = { ...again, codec: 'avc1.ff00ff' }
  const badCodecCode = await runExport(badCodec).then(() => 'resolved', (e) => e.code)
  check('Worker: unsupported H.264 config → "h264-unavailable" error', badCodecCode === 'h264-unavailable', badCodecCode)

  const noFonts = { ...again, fontFaces: [], fontRequest: { ...again.fontRequest, text: TEXTS.hindi, fontId: 'noto-serif' } }
  const noFonts_ = await runExport(noFonts).then(() => ({ code: 'resolved' }), (e) => e)
  check('Worker: fonts unavailable → "font-failed" (never renders with a fallback font)', noFonts_.code === 'font-failed', `${noFonts_.code} ${noFonts_.detail ?? ''}`)

  const brokenWorker = await runExport(again, { createWorker: () => new Worker(URL.createObjectURL(new Blob(['throw new Error("boom")'], { type: 'text/javascript' }))) }).then(() => 'resolved', (e) => e.code)
  check('Crashing worker → "worker-failed" (app not stuck exporting)', brokenWorker === 'worker-failed', brokenWorker)

  const noWorker = await runExport(again, { createWorker: () => { throw new Error('Workers disabled') } }).then(() => 'resolved', (e) => e.code)
  check('Worker cannot start → "worker-unavailable"', noWorker === 'worker-unavailable', noWorker)
}

/** Main thread stays responsive while a 10 s export runs in the worker. */
async function responsivenessTest() {
  const job = await buildJob({ format: WEBM_ALPHA_FORMAT, categoryId: 'golden-glitter', styleId: 'glitter-explosion', effectId: 'explosion-reveal', text: TEXTS.mixed, durationSeconds: 10 })
  const gaps = []
  let last = performance.now()
  let running = true
  const loop = (now) => {
    gaps.push(now - last)
    last = now
    if (running) requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
  const { ms, blob } = await runExport(job)
  running = false
  gaps.sort((a, b) => a - b)
  const p99 = gaps[Math.floor(gaps.length * 0.99)]
  const worst = gaps.at(-1)
  const fps = (gaps.length / ms) * 1000
  state.perf.push({ name: 'WebM alpha 10 s (glitter explosion) with main-thread rAF probe', ms, frames: job.totalFrames, bytes: blob.size, uiFps: fps, uiWorstGapMs: worst, uiP99GapMs: p99 })
  check('UI responsive during export: main thread keeps ~60 FPS (p99 frame gap < 50 ms)', p99 < 50 && fps > 45, `${fps.toFixed(0)} fps, p99 ${p99.toFixed(1)} ms, worst ${worst.toFixed(1)} ms over ${(ms / 1000).toFixed(1)} s`)
}

/** One export, for the harness's memory test (GC is forced from outside between runs). */
state.exportOnce = async (formatId) => {
  const job = await buildJob({ format: formatId === MP4_FORMAT.id ? MP4_FORMAT : WEBM_ALPHA_FORMAT, categoryId: 'butterflies', styleId: 'colorful-butterflies', effectId: 'fly-formation', text: TEXTS.mixed, durationSeconds: 5 })
  const { blob } = await runExport(job)
  return blob.size
}

async function main() {
  const support = await capabilityTests()
  if (!support[WEBM_ALPHA_FORMAT.id] || !support[MP4_FORMAT.id]) {
    state.notes.push('Skipping real-encoding tests: required encoders unavailable in this browser.')
    return
  }
  await webmAlphaDeepTest()
  await mp4DeepTest()
  await greenScreenDeepTest()
  await categoryMatrix()
  if (!new URLSearchParams(location.search).has('quick')) await styleMatrix()
  await controlTests()
  await responsivenessTest()
}

main()
  .catch((error) => {
    state.error = error?.stack ?? String(error)
    check('Export test run completed without an unexpected error', false, state.error)
  })
  .finally(() => {
    state.done = true
  })

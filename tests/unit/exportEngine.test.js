import { afterEach, describe, expect, it, vi } from 'vitest'
import { canRunExportWorker, isEncoderConfigSupported } from '@/export/encoderSupport'
import {
  createExportJob,
  EXPORT_DURATIONS,
  ExportError,
  exportErrorFromMessage,
  exportProgress,
  frameCount,
  frameTimestamp,
  toExportError,
  validateDuration,
} from '@/export/exportConfig'
import { startVideoExport } from '@/export/exportVideo'
import { absolutizeFontSrc, collectFontFaces, registerFontFaces } from '@/export/fontFaces'
import { MP4_FORMAT } from '@/export/mp4'
import { WEBM_ALPHA_FORMAT } from '@/export/webm'
import { buildVideoFilename, withCopySuffix } from '@/utils/filename'

const LAYOUT = {
  empty: false,
  lines: [{ text: 'Happy', x: 100, baseline: 900, width: 300, inkLeft: 0, inkRight: 300, letterSpacing: 0 }],
  block: { x: 100, y: 800, width: 300, height: 140 },
}
const jobInput = (overrides = {}) => ({
  format: MP4_FORMAT,
  durationSeconds: 5,
  speed: 1,
  categoryId: 'fireworks',
  styleId: 'classic-fireworks',
  effectId: 'fade-in',
  layout: LAYOUT,
  textStyle: { opacity: 1, layers: [] },
  textColor: '#f5c451',
  seed: 42,
  background: { type: 'color', color: '#112233' },
  ...overrides,
})

describe('durations and frame timeline', () => {
  it('offers the 3 / 5 / 8 / 10 / 15 s presets', () => {
    expect(EXPORT_DURATIONS).toEqual([3, 5, 8, 10, 15])
  })

  it('frame count is duration × 30 for every preset', () => {
    for (const d of EXPORT_DURATIONS) expect(frameCount(d, 30)).toBe(d * 30)
    expect(frameCount(15)).toBe(450)
  })

  it('timestamps: frame i at i / fps, computed (no accumulated drift)', () => {
    expect(frameTimestamp(0, 30)).toBe(0)
    expect(frameTimestamp(1, 30)).toBeCloseTo(1 / 30, 12)
    expect(frameTimestamp(449, 30)).toBeCloseTo(449 / 30, 12)
    // Last frame starts one frame before the end; frames tile the duration exactly.
    expect(frameTimestamp(frameCount(15) - 1, 30) + 1 / 30).toBeCloseTo(15, 12)
    const stamps = Array.from({ length: frameCount(10) }, (_, i) => frameTimestamp(i))
    expect(new Set(stamps).size).toBe(300) // no duplicates
    expect(stamps.every((t, i) => i === 0 || t > stamps[i - 1])).toBe(true) // strictly increasing
  })

  it('validates durations: whole seconds from 3 to 15', () => {
    expect(validateDuration(3)).toBe(3)
    expect(validateDuration('8')).toBe(8)
    expect(validateDuration(15)).toBe(15)
    for (const bad of [2, 16, 0, -5, 4.5, NaN, Infinity, '', null, undefined, 'ten', true, {}]) {
      expect(() => validateDuration(bad), String(bad)).toThrow(ExportError)
    }
    try {
      validateDuration(99)
    } catch (e) {
      expect(e.code).toBe('invalid-duration')
    }
  })

  it('progress is clamped to 0…1', () => {
    expect(exportProgress(0, 150)).toBe(0)
    expect(exportProgress(75, 150)).toBe(0.5)
    expect(exportProgress(150, 150)).toBe(1)
    expect(exportProgress(200, 150)).toBe(1)
    expect(exportProgress(-1, 150)).toBe(0)
    expect(exportProgress(5, 0)).toBe(0)
  })
})

describe('export job configuration', () => {
  it('MP4: 1080 × 1920, 30 FPS, H.264, opaque with the selected background', () => {
    const job = createExportJob(jobInput())
    expect(job).toMatchObject({
      formatId: 'mp4-h264',
      container: 'mp4',
      codec: 'avc1.640028',
      alpha: false,
      width: 1080,
      height: 1920,
      fps: 30,
      durationSeconds: 5,
      totalFrames: 150,
      background: { type: 'color', color: '#112233' },
    })
  })

  it('MP4 never ends up transparent, even if given no background', () => {
    expect(createExportJob(jobInput({ background: null })).background).toBe('#07060d')
  })

  it('Transparent WebM: VP9, alpha, always a transparent background', () => {
    const job = createExportJob(jobInput({ format: WEBM_ALPHA_FORMAT, durationSeconds: 15 }))
    expect(job).toMatchObject({ container: 'webm', codec: 'vp09.00.40.08', alpha: true, background: null, totalFrames: 450 })
  })

  it('is structured-cloneable (it is posted to the worker)', () => {
    const job = createExportJob(jobInput({ fontFaces: [{ family: 'Outfit Variable', src: 'url(x)', descriptors: {} }] }))
    expect(structuredClone(job)).toEqual(job)
  })

  it('rejects invalid input with explainable errors', () => {
    const code = (fn) => {
      try {
        fn()
      } catch (e) {
        return e.code
      }
      return 'no error'
    }
    expect(code(() => createExportJob(jobInput({ format: null })))).toBe('unsupported-format')
    expect(code(() => createExportJob(jobInput({ durationSeconds: 20 })))).toBe('invalid-duration')
    expect(code(() => createExportJob(jobInput({ layout: null })))).toBe('empty-content')
    expect(code(() => createExportJob(jobInput({ layout: { ...LAYOUT, empty: true, lines: [] } })))).toBe('empty-content')
    expect(code(() => createExportJob(jobInput({ speed: 0 })))).toBe('invalid-settings')
  })
})

describe('errors', () => {
  it('every error has a user-facing message', () => {
    for (const code of ['unsupported-format', 'vp9-unavailable', 'alpha-unavailable', 'h264-unavailable', 'worker-unavailable', 'worker-failed', 'encoding-failed', 'frames-dropped', 'out-of-memory', 'font-failed', 'storage-full', 'save-failed', 'permission-denied', 'cancelled']) {
      const error = new ExportError(code)
      expect(error.code).toBe(code)
      expect(error.message.length).toBeGreaterThan(10)
    }
  })

  it('unknown codes fall back to encoding-failed', () => {
    expect(new ExportError('nope').code).toBe('encoding-failed')
  })

  it('maps thrown values to export errors', () => {
    expect(toExportError(new DOMException('x', 'AbortError')).code).toBe('cancelled')
    expect(toExportError(new DOMException('x', 'QuotaExceededError')).code).toBe('out-of-memory')
    expect(toExportError(new RangeError('Array buffer allocation failed')).code).toBe('out-of-memory')
    expect(toExportError(new Error('Encoding error.')).code).toBe('encoding-failed')
    expect(toExportError(new Error('x'), 'save-failed').code).toBe('save-failed')
    const kept = new ExportError('font-failed')
    expect(toExportError(kept)).toBe(kept)
  })

  it('round-trips through a worker message', () => {
    const e = exportErrorFromMessage({ code: 'h264-unavailable', detail: 'avc1 not supported' })
    expect(e).toBeInstanceOf(ExportError)
    expect(e.code).toBe('h264-unavailable')
    expect(e.detail).toBe('avc1 not supported')
  })
})

describe('filenames', () => {
  const date = new Date(2026, 11, 10, 14, 22, 33)

  it('follows wishkaro-<category>-<date>-<time>.<ext>', () => {
    expect(buildVideoFilename('fireworks', 'webm', date)).toBe('wishkaro-fireworks-2026-12-10-142233.webm')
    expect(buildVideoFilename('golden-glitter', 'mp4', date)).toBe('wishkaro-golden-glitter-2026-12-10-142233.mp4')
  })

  it('is filesystem-safe whatever it is given', () => {
    const name = buildVideoFilename('../../etc/पासवर्ड <x>', 'm p4/', date)
    expect(name).toMatch(/^wishkaro-[a-z0-9-]+-2026-12-10-142233\.[a-z0-9]+$/)
    expect(buildVideoFilename('', 'mp4', date)).toBe('wishkaro-video-2026-12-10-142233.mp4')
  })

  it('exports a second apart get different names; copy suffix for clashes', () => {
    const later = new Date(2026, 11, 10, 14, 22, 34)
    expect(buildVideoFilename('fireworks', 'mp4', date)).not.toBe(buildVideoFilename('fireworks', 'mp4', later))
    expect(withCopySuffix('wishkaro-fireworks-2026-12-10-142233.mp4', 2)).toBe('wishkaro-fireworks-2026-12-10-142233-2.mp4')
  })
})

describe('capability detection', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('needs Worker, OffscreenCanvas, VideoEncoder and VideoFrame', () => {
    const full = { Worker: class {}, OffscreenCanvas: class {}, VideoEncoder: class {}, VideoFrame: class {} }
    expect(canRunExportWorker(full)).toBe(true)
    for (const missing of Object.keys(full)) {
      expect(canRunExportWorker({ ...full, [missing]: undefined }), missing).toBe(false)
    }
  })

  it('isEncoderConfigSupported uses VideoEncoder.isConfigSupported, false when missing or rejecting', async () => {
    expect(await isEncoderConfigSupported({ codec: 'avc1.640028' })).toBe(false) // Node: no WebCodecs
    vi.stubGlobal('VideoEncoder', { isConfigSupported: async (c) => ({ supported: c.codec === 'vp09.00.40.08' }) })
    expect(await isEncoderConfigSupported({ codec: 'vp09.00.40.08' })).toBe(true)
    expect(await isEncoderConfigSupported({ codec: 'avc1.640028' })).toBe(false)
    vi.stubGlobal('VideoEncoder', { isConfigSupported: async () => Promise.reject(new TypeError('bad config')) })
    expect(await isEncoderConfigSupported({ codec: 'x' })).toBe(false)
  })
})

describe('fonts for the export worker', () => {
  it('makes font URLs absolute, relative to their stylesheet', () => {
    expect(absolutizeFontSrc('url("./files/a.woff2") format("woff2-variations")', 'https://app.test/assets/index.css')).toBe(
      'url("https://app.test/assets/files/a.woff2") format("woff2-variations")',
    )
    expect(absolutizeFontSrc("url(/node_modules/x.woff2)", 'http://localhost:5173/')).toBe('url("http://localhost:5173/node_modules/x.woff2")')
  })

  it('collects only the text fonts’ @font-face rules, with descriptors', () => {
    const rule = (family, extra = {}) => ({
      type: 5,
      style: {
        getPropertyValue: (name) =>
          ({ 'font-family': `"${family}"`, src: 'url("./o.woff2") format("woff2")', 'font-style': 'normal', 'font-weight': '100 900', 'unicode-range': 'U+0000-00FF', ...extra })[name] ?? '',
      },
    })
    const doc = {
      baseURI: 'https://app.test/',
      styleSheets: [
        { href: 'https://app.test/assets/fonts.css', cssRules: [rule('Outfit Variable'), rule('Some Icon Font'), { type: 1, style: { getPropertyValue: () => '' } }] },
        { href: 'https://cdn.example/x.css', get cssRules() { throw new DOMException('cross-origin', 'SecurityError') } },
      ],
    }
    const faces = collectFontFaces(doc)
    expect(faces).toHaveLength(1)
    expect(faces[0]).toEqual({
      family: 'Outfit Variable',
      src: 'url("https://app.test/assets/o.woff2") format("woff2")',
      descriptors: { style: 'normal', weight: '100 900', stretch: undefined, unicodeRange: 'U+0000-00FF', display: 'block' },
    })
  })

  it('registers faces into a FontFaceSet', () => {
    const added = []
    vi.stubGlobal('FontFace', class {
      constructor(family, src, descriptors) {
        Object.assign(this, { family, src, descriptors })
      }
    })
    const set = { add: (face) => added.push(face) }
    expect(registerFontFaces([{ family: 'A', src: 'url(a)', descriptors: { weight: '500', stretch: undefined } }], set)).toBe(1)
    expect(added[0]).toMatchObject({ family: 'A', src: 'url(a)', descriptors: { weight: '500' } })
    expect('stretch' in added[0].descriptors).toBe(false)
    vi.unstubAllGlobals()
  })
})

/** A stand-in for the export worker, driven by the test. */
function fakeWorker() {
  const worker = {
    posted: [],
    terminated: false,
    onmessage: null,
    onerror: null,
    postMessage(message) {
      this.posted.push(message)
    },
    terminate() {
      this.terminated = true
    },
    emit(data) {
      this.onmessage?.({ data })
    },
  }
  return worker
}

describe('worker controller (startVideoExport)', () => {
  afterEach(() => vi.useRealTimers())
  const job = () => createExportJob(jobInput({ durationSeconds: 3 }))

  it('posts the job, relays stages and progress, resolves with a typed Blob, terminates the worker', async () => {
    const worker = fakeWorker()
    const progress = []
    const stages = []
    const run = startVideoExport(job(), { createWorker: () => worker, onProgress: (p) => progress.push(p.ratio), onStage: (s) => stages.push(s) })
    expect(worker.posted[0]).toMatchObject({ type: 'start', job: { totalFrames: 90 } })
    worker.emit({ type: 'stage', stage: 'fonts' })
    worker.emit({ type: 'stage', stage: 'rendering' })
    worker.emit({ type: 'progress', ratio: 0.5, framesDone: 45, totalFrames: 90 })
    worker.emit({ type: 'progress', ratio: 1, framesDone: 90, totalFrames: 90 })
    worker.emit({ type: 'done', buffer: new Uint8Array([1, 2, 3]).buffer, mimeType: 'video/mp4' })
    const blob = await run.promise
    expect(blob.type).toBe('video/mp4')
    expect(blob.size).toBe(3)
    expect(progress).toEqual([0.5, 1])
    expect(stages).toEqual(['fonts', 'rendering'])
    expect(worker.terminated).toBe(true)
  })

  it('rejects with the worker’s error code and terminates', async () => {
    const worker = fakeWorker()
    const run = startVideoExport(job(), { createWorker: () => worker })
    worker.emit({ type: 'error', code: 'h264-unavailable', detail: 'nope' })
    await expect(run.promise).rejects.toMatchObject({ code: 'h264-unavailable' })
    expect(worker.terminated).toBe(true)
  })

  it('a crashing worker becomes "worker-failed"', async () => {
    const worker = fakeWorker()
    const run = startVideoExport(job(), { createWorker: () => worker })
    worker.onerror({ message: 'Uncaught SyntaxError', preventDefault() {} })
    await expect(run.promise).rejects.toMatchObject({ code: 'worker-failed' })
    expect(worker.terminated).toBe(true)
  })

  it('a worker that cannot be created becomes "worker-unavailable"', async () => {
    const run = startVideoExport(job(), {
      createWorker: () => {
        throw new Error('blocked')
      },
    })
    await expect(run.promise).rejects.toMatchObject({ code: 'worker-unavailable' })
  })

  it('cancel: asks the worker to stop, then rejects "cancelled" and terminates even if it never answers', async () => {
    vi.useFakeTimers()
    const worker = fakeWorker()
    const run = startVideoExport(job(), { createWorker: () => worker, cancelGraceMs: 500 })
    run.cancel()
    expect(worker.posted.at(-1)).toEqual({ type: 'cancel' })
    expect(worker.terminated).toBe(false)
    vi.advanceTimersByTime(500)
    await expect(run.promise).rejects.toMatchObject({ code: 'cancelled' })
    expect(worker.terminated).toBe(true)
  })

  it('cancel: the worker’s own "cancelled" reply settles it immediately', async () => {
    const worker = fakeWorker()
    const run = startVideoExport(job(), { createWorker: () => worker })
    run.cancel()
    worker.emit({ type: 'error', code: 'cancelled' })
    await expect(run.promise).rejects.toMatchObject({ code: 'cancelled' })
    expect(worker.terminated).toBe(true)
  })

  it('a stalled worker fails instead of leaving the app exporting forever', async () => {
    vi.useFakeTimers()
    const worker = fakeWorker()
    const run = startVideoExport(job(), { createWorker: () => worker, stallTimeoutMs: 1000 })
    vi.advanceTimersByTime(900)
    worker.emit({ type: 'progress', ratio: 0.1, framesDone: 9, totalFrames: 90 }) // activity re-arms the timer
    vi.advanceTimersByTime(900)
    let settled = false
    run.promise.catch(() => (settled = true))
    await Promise.resolve()
    expect(settled).toBe(false)
    vi.advanceTimersByTime(200)
    await expect(run.promise).rejects.toMatchObject({ code: 'worker-failed' })
    expect(worker.terminated).toBe(true)
  })

  it('ignores late messages after settling', async () => {
    const worker = fakeWorker()
    const progress = []
    const run = startVideoExport(job(), { createWorker: () => worker, onProgress: (p) => progress.push(p) })
    worker.emit({ type: 'done', buffer: new ArrayBuffer(1), mimeType: 'video/webm' })
    worker.emit({ type: 'progress', ratio: 0.2 })
    await run.promise
    expect(progress).toEqual([])
  })
})

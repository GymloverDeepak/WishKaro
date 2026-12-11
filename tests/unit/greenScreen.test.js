import { describe, expect, it } from 'vitest'
import { createExportJob } from '@/export/exportConfig'
import { GREEN_SCREEN_FORMAT } from '@/export/greenscreen'
import { CHROMA_GREEN, chromaSafeColor, compositeOverChromaGreen, keyDistance, MIN_KEY_ANGLE, SAFE_ANGLE } from '@/export/greenscreen/chromaSafe'
import { MP4_FORMAT } from '@/export/mp4'
import { WEBM_ALPHA_FORMAT } from '@/export/webm'
import { editorReducer, initialEditorState } from '@/state/editorState'
import { buildVideoFilename } from '@/utils/filename'

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b

// Greens actually used by the animations (leaves, butterflies, neon laser, sparks, balloons) and the key itself.
const ANIMATION_GREENS = ['#00ff00', '#39ff88', '#4dff9a', '#4caf50', '#66bb6a', '#2e7d32', '#3f8f4a', '#7cc36a', '#9ccc65', '#58d68d', '#caffbf', '#bbf7d0', '#2f7d4a', '#2b6b44', '#1f5236', '#d9ff7a']

describe('chroma-safe colours', () => {
  it('moves every green used by the animations at least MIN_KEY_ANGLE° away from the key', () => {
    for (const h of ANIMATION_GREENS) {
      const out = chromaSafeColor(...hex(h))
      const d = keyDistance(...out)
      expect(Math.abs(d.angle), `${h} → ${out}`).toBeGreaterThanOrEqual(MIN_KEY_ANGLE - 3) // rounding to 8-bit
    }
  })

  it('keeps brightness and saturation of adjusted greens', () => {
    for (const h of ['#4caf50', '#66bb6a', '#39ff88', '#2e7d32']) {
      const src = hex(h)
      const out = chromaSafeColor(...src)
      expect(Math.abs(luma(out) - luma(src)), h).toBeLessThan(3)
      expect(Math.abs(keyDistance(...out).chroma - keyDistance(...src).chroma), h).toBeLessThan(0.03)
    }
  })

  it('leaves non-green colours exactly as they are (text presets, gold, pink, white, black)', () => {
    for (const h of ['#f5c451', '#ffffff', '#000000', '#c4b5fd', '#ff7ab6', '#ff8a5c', '#ff5c8a', '#e11d48', '#3b82f6', '#808080']) {
      expect(chromaSafeColor(...hex(h)), h).toEqual(hex(h))
    }
  })

  it('leaf greens all go the same way (no two-tone trees); neon mint goes to aqua', () => {
    for (const h of ['#4caf50', '#66bb6a', '#2e7d32', '#3f8f4a', '#7cc36a']) expect(keyDistance(...chromaSafeColor(...hex(h))).angle, h).toBeLessThan(0)
    for (const h of ['#39ff88', '#4dff9a']) expect(keyDistance(...chromaSafeColor(...hex(h))).angle, h).toBeGreaterThan(0)
  })

  it('is continuous at the edge of the affected band (no visible seam)', () => {
    // Walk hues across ±SAFE_ANGLE at fixed chroma; neighbouring inputs give neighbouring outputs.
    let prev = null
    for (let deg = -SAFE_ANGLE - 10; deg <= -SAFE_ANGLE + 10; deg += 0.5) {
      const rgb = colourAt(deg, 0.5)
      const out = chromaSafeColor(...rgb)
      if (prev) expect(Math.max(...out.map((v, i) => Math.abs(v - prev[i])))).toBeLessThan(8)
      prev = out
    }
  })
})

/** sRGB colour at `deg` from the key in the Cb/Cr plane, with chroma `rel` × the key's, mid luma. */
function colourAt(deg, rel) {
  const key = keyDistance(...CHROMA_GREEN)
  expect(key.angle).toBe(0)
  const y = 140
  const keyAngle = Math.atan2((0 - luma(CHROMA_GREEN)) / 1.5748, (0 - luma(CHROMA_GREEN)) / 1.8556)
  const c = rel * Math.hypot((0 - luma(CHROMA_GREEN)) / 1.8556, (0 - luma(CHROMA_GREEN)) / 1.5748)
  const t = keyAngle + (deg * Math.PI) / 180
  const cb = Math.cos(t) * c
  const cr = Math.sin(t) * c
  const r = y + 1.5748 * cr
  const b = y + 1.8556 * cb
  const g = (y - 0.2126 * r - 0.0722 * b) / 0.7152
  return [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))))
}

describe('compositing over #00FF00', () => {
  it('transparent pixels become exactly (0, 255, 0), every pixel opaque', () => {
    const data = new Uint8ClampedArray([0, 0, 0, 0, 12, 34, 56, 0, 255, 255, 255, 0])
    compositeOverChromaGreen(data)
    expect([...data]).toEqual([0, 255, 0, 255, 0, 255, 0, 255, 0, 255, 0, 255])
  })

  it('opaque non-green content is kept exactly; green content is shifted', () => {
    const data = new Uint8ClampedArray([245, 196, 81, 255, 0, 255, 0, 255, 76, 175, 80, 255])
    const { adjusted } = compositeOverChromaGreen(data)
    expect([...data.slice(0, 4)]).toEqual([245, 196, 81, 255]) // gold text untouched
    expect(Math.abs(keyDistance(data[4], data[5], data[6]).angle)).toBeGreaterThanOrEqual(MIN_KEY_ANGLE - 3)
    expect(Math.abs(keyDistance(data[8], data[9], data[10]).angle)).toBeGreaterThanOrEqual(MIN_KEY_ANGLE - 3)
    expect(adjusted).toBe(2)
    expect(data[7] + data[11]).toBe(510)
  })

  it('semi-transparent content (glow, anti-aliasing) blends with the green like source-over', () => {
    const data = new Uint8ClampedArray([255, 255, 255, 128])
    compositeOverChromaGreen(data)
    const k = 128 / 255
    expect([...data]).toEqual([Math.round(255 * k), 255, Math.round(255 * k), 255])
  })
})

describe('Green Screen MP4 format and job', () => {
  const input = (format) => ({
    format,
    durationSeconds: 5,
    categoryId: 'nature',
    styleId: 'green-forest',
    effectId: 'fade-in',
    layout: { empty: false, lines: [{ text: 'x' }], block: { x: 0, y: 0, width: 1, height: 1 } },
    textStyle: { opacity: 1, layers: [] },
    textColor: '#f5c451',
    seed: 1,
    background: { type: 'gradient', angle: 180, stops: [[0, '#000'], [1, '#111']] },
  })

  it('is an opaque H.264 MP4 at 1080 × 1920, 30 FPS, always over #00FF00 with chroma-safe colours', () => {
    const job = createExportJob(input(GREEN_SCREEN_FORMAT))
    expect(job).toMatchObject({ container: 'mp4', codec: 'avc1.640028', alpha: false, chromaKey: true, background: '#00ff00', width: 1080, height: 1920, fps: 30, totalFrames: 150 })
  })

  it('does not change the other formats', () => {
    expect(createExportJob(input(MP4_FORMAT))).toMatchObject({ chromaKey: false, background: { type: 'gradient' } })
    expect(createExportJob(input(WEBM_ALPHA_FORMAT))).toMatchObject({ chromaKey: false, background: null, alpha: true })
  })

  it('filename is marked as green screen', () => {
    const date = new Date(2026, 11, 11, 9, 8, 7)
    expect(buildVideoFilename(`fireworks-${GREEN_SCREEN_FORMAT.filenameTag}`, GREEN_SCREEN_FORMAT.extension, date)).toBe('wishkaro-fireworks-greenscreen-2026-12-11-090807.mp4')
  })

  it('can be selected in the editor; the preview keeps the user’s background', () => {
    const state = editorReducer(initialEditorState, { type: 'setExportFormat', formatId: GREEN_SCREEN_FORMAT.id })
    expect(state.exportFormatId).toBe('mp4-h264-green')
    expect(state.previewMode).toBe('background')
  })
})

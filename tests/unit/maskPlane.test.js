import { describe, expect, it } from 'vitest'
import { maskBytesPerPixel, maskPlaneStats } from '../helpers/maskPlane'

// The same synthetic 8 × 8 mask in each layout the decoders produce:
// left half 0 (transparent), right half 255 (opaque), one 128 pixel.
const W = 8
const H = 8
const maskValue = (x, y) => (x === 6 && y === 2 ? 128 : x < 4 ? 0 : 255)

/** Planar: luma plane (with row padding) followed by chroma that must not be read. */
function planar(stride = 12) {
  const buffer = new Uint8Array(stride * H + stride * (H / 2)).fill(77) // 77 = padding/chroma noise
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) buffer[y * stride + x] = maskValue(x, y)
  return { buffer, stride }
}

/** Packed: 4 bytes per pixel, grey (all colour bytes equal), alpha byte 255, row padding. */
function packed(stride = W * 4 + 8) {
  const buffer = new Uint8Array(stride * H).fill(77)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * stride + x * 4
      const v = maskValue(x, y)
      buffer.set([v, v, v, 255], i)
    }
  }
  return { buffer, stride }
}

const expected = { min: 0, max: 255, zeroShare: 0.5, fullShare: 31 / 64, midShare: 1 / 64 }

describe('alpha-mask plane reader (test helper)', () => {
  it('knows which formats are packed', () => {
    for (const f of ['RGBA', 'RGBX', 'BGRA', 'BGRX']) expect(maskBytesPerPixel(f), f).toBe(4)
    for (const f of ['NV12', 'I420', 'I420A', 'I444', null, undefined]) expect(maskBytesPerPixel(f), String(f)).toBe(1)
  })

  for (const format of ['NV12', 'I420']) {
    it(`reads planar ${format} luma (desktop Chrome output)`, () => {
      const { buffer, stride } = planar()
      expect(maskPlaneStats(buffer, { format, offset: 0, stride, width: W, height: H, step: 1 })).toEqual(expected)
    })
  }

  for (const format of ['RGBA', 'BGRA', 'RGBX']) {
    it(`reads packed ${format} (Android Chrome output) with the same result`, () => {
      const { buffer, stride } = packed()
      expect(maskPlaneStats(buffer, { format, offset: 0, stride, width: W, height: H, step: 1 })).toEqual(expected)
    })
  }

  it('honours a plane offset', () => {
    const { buffer, stride } = packed()
    const shifted = new Uint8Array(16 + buffer.length)
    shifted.set(buffer, 16)
    expect(maskPlaneStats(shifted, { format: 'RGBA', offset: 16, stride, width: W, height: H, step: 1 })).toEqual(expected)
  })

  it('regression: packed data read as 1 byte per pixel gives wrong numbers (the bug that was fixed)', () => {
    const { buffer, stride } = packed()
    const wrong = maskPlaneStats(buffer, { format: 'NV12', offset: 0, stride, width: W, height: H, step: 1 })
    expect(wrong).not.toEqual(expected)
    expect(wrong.zeroShare).toBeGreaterThan(expected.zeroShare) // only the left (transparent) bytes are sampled
  })

  it('samples every step-th pixel', () => {
    const { buffer, stride } = packed()
    const s = maskPlaneStats(buffer, { format: 'RGBA', offset: 0, stride, width: W, height: H, step: 2 })
    expect(s.zeroShare + s.fullShare + s.midShare).toBeCloseTo(1, 10)
    expect(s.zeroShare).toBe(0.5)
  })
})

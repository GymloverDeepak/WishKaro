import { describe, expect, it } from 'vitest'
import { inspectMp4, inspectWebm } from '../helpers/mediaInspect'

// Hand-built containers, so the inspectors used by the browser export tests
// are themselves checked against the specs.

/** EBML element: id bytes + 8-byte size + payload. */
function el(idBytes, payload) {
  const body = payload instanceof Uint8Array ? payload : Array.isArray(payload) ? concat(...payload) : new Uint8Array(payload)
  const size = body.length
  const sizeBytes = [0x01, 0, 0, 0, (size >>> 24) & 0xff, (size >>> 16) & 0xff, (size >>> 8) & 0xff, size & 0xff]
  return concat(new Uint8Array(idBytes), new Uint8Array(sizeBytes), body)
}
const uint = (n, len = 1) => new Uint8Array(Array.from({ length: len }, (_, i) => (n >>> ((len - 1 - i) * 8)) & 0xff))
const str = (s) => new TextEncoder().encode(s)
function concat(...parts) {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}
const block = (timestamp, payload) => concat(new Uint8Array([0x81, (timestamp >> 8) & 0xff, timestamp & 0xff, 0x00]), payload)

describe('inspectWebm', () => {
  const file = concat(
    el([0x1a, 0x45, 0xdf, 0xa3], [el([0x42, 0x82], str('webm'))]),
    el([0x18, 0x53, 0x80, 0x67], [
      el([0x15, 0x49, 0xa9, 0x66], [el([0x2a, 0xd7, 0xb1], uint(1_000_000, 3)), el([0x44, 0x89], new Uint8Array(new Float64Array([66.6]).buffer).reverse())]),
      el([0x16, 0x54, 0xae, 0x6b], [
        el([0xae], [
          el([0xd7], uint(1)),
          el([0x83], uint(1)),
          el([0x86], str('V_VP9')),
          el([0x55, 0xee], uint(1)),
          el([0xe0], [el([0xb0], uint(1080, 2)), el([0xba], uint(1920, 2)), el([0x53, 0xc0], uint(1))]),
        ]),
      ]),
      el([0x1f, 0x43, 0xb6, 0x75], [
        el([0xe7], uint(0)),
        // Key frame with alpha.
        el([0xa0], [el([0xa1], block(0, new Uint8Array([1, 2, 3]))), el([0x75, 0xa1], [el([0xa6], [el([0xee], uint(1)), el([0xa5], new Uint8Array([9, 9]))])])]),
        // Delta frame with alpha (ReferenceBlock present).
        el([0xa0], [el([0xa1], block(33, new Uint8Array([4, 5]))), el([0xfb], uint(0xdf)), el([0x75, 0xa1], [el([0xa6], [el([0xa5], new Uint8Array([7]))])])]),
        // Frame without alpha.
        el([0xa3], concat(new Uint8Array([0x81, 0x00, 67, 0x00]), new Uint8Array([6]))),
      ]),
    ]),
  )

  it('reads doc type, track, alpha declaration and frames', () => {
    const r = inspectWebm(file)
    expect(r.docType).toBe('webm')
    expect(r.video).toMatchObject({ number: 1, codecId: 'V_VP9', width: 1080, height: 1920, alphaMode: 1, maxBlockAdditionId: 1 })
    expect(r.durationSeconds).toBeCloseTo(0.0666, 4)
    expect(r.frames.map((f) => [f.timestampMs, f.key, f.size, f.alphaSize])).toEqual([
      [0, true, 3, 2],
      [33, false, 2, 1],
      [67, false, 1, 0],
    ])
    expect([...r.payload(0).alpha]).toEqual([9, 9])
    expect([...r.payload(1).color]).toEqual([4, 5])
    expect(r.payload(2).alpha).toBeNull()
  })
})

/** MP4 box: 32-bit size + type + payload. */
function box(type, ...payload) {
  const body = concat(...payload.map((p) => (p instanceof Uint8Array ? p : new Uint8Array(p))))
  return concat(uint(body.length + 8, 4), str(type), body)
}

describe('inspectMp4', () => {
  const visualSampleEntryHeader = concat(new Uint8Array(6), uint(1, 2), new Uint8Array(16), uint(1080, 2), uint(1920, 2), new Uint8Array(50))
  const avcC = box('avcC', [1, 100, 0, 40, 0xff])
  const file = concat(
    box('ftyp', str('isom'), uint(512, 4), str('isom'), str('avc1')),
    box(
      'moov',
      box(
        'trak',
        box(
          'mdia',
          box('mdhd', uint(0, 4), uint(0, 4), uint(0, 4), uint(30000, 4), uint(150000, 4), uint(0, 4)),
          box('hdlr', uint(0, 4), uint(0, 4), str('vide'), new Uint8Array(13)),
          box('minf', box('stbl', box('stsd', uint(0, 4), uint(1, 4), box('avc1', visualSampleEntryHeader, avcC)), box('stts', uint(0, 4), uint(1, 4), uint(150, 4), uint(1000, 4)), box('stss', uint(0, 4), uint(3, 4), uint(1, 4), uint(61, 4), uint(121, 4)))),
        ),
      ),
    ),
    box('mdat', new Uint8Array(4)),
  )

  it('reads brand, layout, codec, size, frames, fps and duration', () => {
    const r = inspectMp4(file)
    expect(r.majorBrand).toBe('isom')
    expect(r.topLevel).toEqual(['ftyp', 'moov', 'mdat'])
    expect(r.video).toMatchObject({ codec: 'avc1', width: 1080, height: 1920, avcProfile: 100, avcLevel: 40, sampleCount: 150, syncSamples: 3 })
    expect(r.fps).toBeCloseTo(30, 6)
    expect(r.durationSeconds).toBeCloseTo(5, 6)
  })
})

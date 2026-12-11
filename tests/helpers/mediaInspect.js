/**
 * Minimal, independent WebM (EBML) and MP4 (ISO BMFF) structure readers for
 * the export tests. Written from the container specs, deliberately sharing
 * no code with Mediabunny, so they check the files it writes rather than
 * repeating its own assumptions.
 */

// --- WebM / Matroska -------------------------------------------------------

const EBML = {
  EBML: 0x1a45dfa3,
  DocType: 0x4282,
  Segment: 0x18538067,
  Info: 0x1549a966,
  TimestampScale: 0x2ad7b1,
  Duration: 0x4489,
  Tracks: 0x1654ae6b,
  TrackEntry: 0xae,
  TrackNumber: 0xd7,
  TrackType: 0x83,
  CodecID: 0x86,
  DefaultDuration: 0x23e383,
  MaxBlockAdditionID: 0x55ee,
  Video: 0xe0,
  PixelWidth: 0xb0,
  PixelHeight: 0xba,
  AlphaMode: 0x53c0,
  Cluster: 0x1f43b675,
  Timestamp: 0xe7,
  SimpleBlock: 0xa3,
  BlockGroup: 0xa0,
  Block: 0xa1,
  BlockAdditions: 0x75a1,
  BlockMore: 0xa6,
  BlockAddID: 0xee,
  BlockAdditional: 0xa5,
}

const MASTERS = new Set([
  EBML.EBML,
  EBML.Segment,
  EBML.Info,
  EBML.Tracks,
  EBML.TrackEntry,
  EBML.Video,
  EBML.Cluster,
  EBML.BlockGroup,
  EBML.BlockAdditions,
  EBML.BlockMore,
])

/** Variable-length integer at `pos`. `keepMarker` for element IDs. */
function readVint(bytes, pos, keepMarker) {
  const first = bytes[pos]
  if (first === undefined) throw new Error(`EBML: read past end at ${pos}`)
  let length = 1
  while (length <= 8 && !(first & (0x80 >> (length - 1)))) length++
  if (length > 8) throw new Error(`EBML: invalid vint at ${pos}`)
  let value = keepMarker ? first : first & (0xff >> length)
  let allOnes = value === (0xff >> length)
  for (let i = 1; i < length; i++) {
    value = value * 256 + bytes[pos + i]
    if (bytes[pos + i] !== 0xff) allOnes = false
  }
  return { value, length, unknown: !keepMarker && allOnes }
}

const readUint = (bytes, start, end) => {
  let v = 0
  for (let i = start; i < end; i++) v = v * 256 + bytes[i]
  return v
}

function readFloat(bytes, start, end) {
  const view = new DataView(bytes.buffer, bytes.byteOffset + start, end - start)
  return end - start === 4 ? view.getFloat32(0) : view.getFloat64(0)
}

const readString = (bytes, start, end) => String.fromCharCode(...bytes.subarray(start, end)).replace(/\0+$/, '')

/**
 * Walk a WebM file and summarize what a player needs to show it with alpha.
 * @param {ArrayBuffer | Uint8Array} input
 */
export function inspectWebm(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  const info = {
    docType: null,
    timestampScale: 1_000_000,
    durationTicks: null,
    tracks: [],
    frames: [], // { track, timestampMs, key, size, alphaSize, alphaAddId }
  }
  let track = null
  let clusterTimestamp = 0

  function parseBlock(start, end, simple, group) {
    const num = readVint(bytes, start, false)
    const p = start + num.length
    const relative = new DataView(bytes.buffer, bytes.byteOffset + p, 2).getInt16(0)
    const flags = bytes[p + 2]
    const frame = {
      track: num.value,
      timestampMs: ((clusterTimestamp + relative) * info.timestampScale) / 1e6,
      key: simple ? Boolean(flags & 0x80) : !group.hasReference,
      lacing: (flags >> 1) & 0x3,
      dataStart: p + 3,
      size: end - (p + 3),
      alphaSize: 0,
      alphaAddId: null,
      alphaStart: 0,
    }
    info.frames.push(frame)
    return frame
  }

  function walk(start, end, parent) {
    let pos = start
    while (pos < end) {
      const id = readVint(bytes, pos, true)
      const size = readVint(bytes, pos + id.length, false)
      const dataStart = pos + id.length + size.length
      const dataEnd = size.unknown ? end : Math.min(end, dataStart + size.value)
      handle(id.value, dataStart, dataEnd, parent)
      pos = dataEnd
    }
  }

  function handle(id, start, end, parent) {
    switch (id) {
      case EBML.DocType:
        info.docType = readString(bytes, start, end)
        return
      case EBML.TimestampScale:
        info.timestampScale = readUint(bytes, start, end)
        return
      case EBML.Duration:
        info.durationTicks = readFloat(bytes, start, end)
        return
      case EBML.TrackEntry:
        track = { number: null, type: null, codecId: null, width: null, height: null, alphaMode: 0, maxBlockAdditionId: 0, defaultDurationNs: null }
        info.tracks.push(track)
        walk(start, end, id)
        return
      case EBML.TrackNumber:
        track.number = readUint(bytes, start, end)
        return
      case EBML.TrackType:
        track.type = readUint(bytes, start, end)
        return
      case EBML.CodecID:
        track.codecId = readString(bytes, start, end)
        return
      case EBML.DefaultDuration:
        track.defaultDurationNs = readUint(bytes, start, end)
        return
      case EBML.MaxBlockAdditionID:
        track.maxBlockAdditionId = readUint(bytes, start, end)
        return
      case EBML.PixelWidth:
        track.width = readUint(bytes, start, end)
        return
      case EBML.PixelHeight:
        track.height = readUint(bytes, start, end)
        return
      case EBML.AlphaMode:
        track.alphaMode = readUint(bytes, start, end)
        return
      case EBML.Timestamp:
        if (parent === EBML.Cluster) clusterTimestamp = readUint(bytes, start, end)
        return
      case EBML.SimpleBlock:
        parseBlock(start, end, true)
        return
      case EBML.BlockGroup: {
        // Block first, then its additions (and ReferenceBlock = not a key frame).
        const group = { hasReference: false, frame: null, additions: [] }
        let pos = start
        while (pos < end) {
          const cid = readVint(bytes, pos, true)
          const csize = readVint(bytes, pos + cid.length, false)
          const cs = pos + cid.length + csize.length
          const ce = Math.min(end, cs + csize.value)
          if (cid.value === 0xfb) group.hasReference = true
          else if (cid.value === EBML.Block) group.blockRange = [cs, ce]
          else if (cid.value === EBML.BlockAdditions) collectAdditions(cs, ce, group.additions)
          pos = ce
        }
        if (group.blockRange) {
          const frame = parseBlock(group.blockRange[0], group.blockRange[1], false, group)
          const alpha = group.additions.find((a) => a.addId === 1)
          if (alpha) {
            frame.alphaSize = alpha.end - alpha.start
            frame.alphaAddId = alpha.addId
            frame.alphaStart = alpha.start
          }
        }
        return
      }
      default:
        if (MASTERS.has(id)) walk(start, end, id)
    }
  }

  function collectAdditions(start, end, out) {
    let pos = start
    while (pos < end) {
      const id = readVint(bytes, pos, true)
      const size = readVint(bytes, pos + id.length, false)
      const s = pos + id.length + size.length
      const e = Math.min(end, s + size.value)
      if (id.value === EBML.BlockMore) {
        const more = { addId: 1, start: 0, end: 0 } // BlockAddID defaults to 1
        let p = s
        while (p < e) {
          const cid = readVint(bytes, p, true)
          const csize = readVint(bytes, p + cid.length, false)
          const cs = p + cid.length + csize.length
          const ce = Math.min(e, cs + csize.value)
          if (cid.value === EBML.BlockAddID) more.addId = readUint(bytes, cs, ce)
          else if (cid.value === EBML.BlockAdditional) Object.assign(more, { start: cs, end: ce })
          p = ce
        }
        out.push(more)
      }
      pos = e
    }
  }

  walk(0, bytes.length, null)
  const video = info.tracks.find((t) => t.type === 1) ?? null
  const durationSeconds = info.durationTicks === null ? null : (info.durationTicks * info.timestampScale) / 1e9
  return {
    docType: info.docType,
    durationSeconds,
    video,
    frames: info.frames.filter((f) => !video || f.track === video.number),
    /** Color and alpha payloads of frame i, as byte views. */
    payload(i) {
      const f = this.frames[i]
      return {
        key: f.key,
        timestampMs: f.timestampMs,
        color: bytes.subarray(f.dataStart, f.dataStart + f.size),
        alpha: f.alphaSize ? bytes.subarray(f.alphaStart, f.alphaStart + f.alphaSize) : null,
      }
    },
  }
}

// --- MP4 / ISO BMFF --------------------------------------------------------

const MP4_CONTAINERS = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'edts', 'dinf', 'mvex'])

/**
 * Walk an MP4 file and summarize its video track.
 * @param {ArrayBuffer | Uint8Array} input
 */
export function inspectMp4(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const out = { majorBrand: null, compatibleBrands: [], topLevel: [], tracks: [] }
  let track = null

  const type = (p) => String.fromCharCode(bytes[p], bytes[p + 1], bytes[p + 2], bytes[p + 3])

  function walk(start, end, depth) {
    let pos = start
    while (pos + 8 <= end) {
      let size = view.getUint32(pos)
      const box = type(pos + 4)
      let header = 8
      if (size === 1) {
        size = Number(view.getBigUint64(pos + 8))
        header = 16
      } else if (size === 0) {
        size = end - pos
      }
      if (size < header || pos + size > end) throw new Error(`MP4: bad box ${box} at ${pos}`)
      if (depth === 0) out.topLevel.push(box)
      handle(box, pos + header, pos + size, depth)
      pos += size
    }
  }

  function handle(box, start, end, depth) {
    if (box === 'ftyp') {
      out.majorBrand = type(start)
      for (let p = start + 8; p + 4 <= end; p += 4) out.compatibleBrands.push(type(p))
    } else if (box === 'trak') {
      track = { handler: null, width: null, height: null, timescale: null, duration: null, codec: null, avcProfile: null, avcLevel: null, sampleCount: 0, sampleDeltas: [], syncSamples: null }
      out.tracks.push(track)
      walk(start, end, depth + 1)
    } else if (box === 'hdlr') {
      track.handler = type(start + 8)
    } else if (box === 'mdhd') {
      const version = bytes[start]
      if (version === 1) {
        track.timescale = view.getUint32(start + 20)
        track.duration = Number(view.getBigUint64(start + 24))
      } else {
        track.timescale = view.getUint32(start + 12)
        track.duration = view.getUint32(start + 16)
      }
    } else if (box === 'stsd') {
      // FullBox header (4) + entry count (4), then the first sample entry box.
      const entry = start + 8
      track.codec = type(entry + 4)
      if (track.codec === 'avc1' || track.codec === 'avc3') {
        const body = entry + 8
        track.width = view.getUint16(body + 24)
        track.height = view.getUint16(body + 26)
        walk(body + 78, entry + view.getUint32(entry), depth + 1) // child boxes (avcC, …)
      }
    } else if (box === 'avcC') {
      track.avcProfile = bytes[start + 1]
      track.avcLevel = bytes[start + 3]
    } else if (box === 'stts') {
      const count = view.getUint32(start + 4)
      for (let i = 0; i < count; i++) {
        const n = view.getUint32(start + 8 + i * 8)
        const delta = view.getUint32(start + 12 + i * 8)
        track.sampleCount += n
        track.sampleDeltas.push([n, delta])
      }
    } else if (box === 'stss') {
      track.syncSamples = view.getUint32(start + 4)
    } else if (MP4_CONTAINERS.has(box)) {
      walk(start, end, depth + 1)
    }
  }

  walk(0, bytes.length, 0)
  const video = out.tracks.find((t) => t.handler === 'vide') ?? null
  return {
    majorBrand: out.majorBrand,
    compatibleBrands: out.compatibleBrands,
    topLevel: out.topLevel,
    video,
    durationSeconds: video?.timescale ? video.duration / video.timescale : null,
    fps: video?.sampleCount && video.timescale ? (video.sampleCount * video.timescale) / video.duration : null,
  }
}

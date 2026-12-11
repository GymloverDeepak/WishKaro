/**
 * Read a decoded alpha-mask frame (the WebM's second VP9 stream), test-only.
 *
 * The mask is grey, so its value can be read from luma or from any colour
 * byte. Decoders differ in what they output: desktop Chrome gives planar YUV
 * (NV12 / I420, plane 0 = luma, 1 byte per pixel); Android Chrome gives packed
 * RGBA / BGRA / RGBX (4 bytes per pixel). Reading packed data as if it were
 * 1 byte per pixel samples the wrong pixels and mixes channels.
 */

/** Bytes per pixel of plane 0 for a VideoFrame pixel format. */
export const maskBytesPerPixel = (format) => (/^(RGB|BGR)/.test(format ?? '') ? 4 : 1)

/**
 * Value distribution of a mask plane, sampling every `step`-th pixel.
 * @param {Uint8Array} buffer from VideoFrame.copyTo
 * @param {{ format: string, offset: number, stride: number, width: number, height: number, step?: number }} plane
 *   `offset` / `stride` from the copyTo layout's plane 0
 */
export function maskPlaneStats(buffer, { format, offset, stride, width, height, step = 2 }) {
  const bytesPerPixel = maskBytesPerPixel(format)
  let min = 255
  let max = 0
  let zeros = 0
  let full = 0
  let mid = 0
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const v = buffer[offset + y * stride + x * bytesPerPixel]
      if (v < min) min = v
      if (v > max) max = v
      if (v <= 2) zeros++
      else if (v >= 253) full++
      else mid++
    }
  }
  const n = zeros + full + mid
  return { min, max, zeroShare: zeros / n, fullShare: full / n, midShare: mid / n }
}

import { baseEncoderConfig, isEncoderConfigSupported } from '../encoderSupport'

/**
 * Transparent WebM: VP9 with an alpha channel.
 * Used for overlays in video editors and on platforms that honour alpha.
 *
 * WebM stores alpha as a second VP9 bitstream (a grayscale alpha mask) in
 * each block's BlockAdditional, next to the color stream. Chromium's
 * WebCodecs rejects `alpha: 'keep'` for every codec, so the exporter runs
 * two opaque VP9 encoders with this same config, one for color and one
 * for the alpha mask, and muxes them together (Mediabunny, in the export
 * worker: src/export/encodeVideo.js); see docs/PHASE5_EXPORT_ENGINE.md.
 */
export const WEBM_ALPHA_FORMAT = Object.freeze({
  id: 'webm-vp9-alpha',
  label: 'Transparent WebM',
  container: 'webm',
  extension: 'webm',
  mimeType: 'video/webm',
  codec: 'vp09.00.40.08', // VP9 profile 0, level 4.0, 8-bit
  alpha: true,
})

/**
 * Config shared by the color and alpha-mask encoders.
 * @param {{ fps?: number, bitrate?: number }} [options]
 */
export function getWebmAlphaEncoderConfig(options) {
  return { ...baseEncoderConfig(options), codec: WEBM_ALPHA_FORMAT.codec }
}

export const isWebmAlphaSupported = () => isEncoderConfigSupported(getWebmAlphaEncoderConfig())

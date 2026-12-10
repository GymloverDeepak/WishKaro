import { baseEncoderConfig, isEncoderConfigSupported } from '../encoderSupport'

/**
 * Standard MP4: H.264, opaque. Plays everywhere: galleries, WhatsApp,
 * Instagram. The exporter (VideoEncoder → MP4 muxer, in the export
 * worker) is not implemented yet; see docs/ARCHITECTURE.md.
 */
export const MP4_FORMAT = Object.freeze({
  id: 'mp4-h264',
  label: 'MP4',
  container: 'mp4',
  extension: 'mp4',
  mimeType: 'video/mp4',
  codec: 'avc1.640028', // H.264 High profile, level 4.0 (fits 1080 × 1920 @ 30 fps)
  alpha: false,
})

/** @param {{ fps?: number, bitrate?: number }} [options] */
export function getMp4EncoderConfig(options) {
  // 'avc' bitstream (length-prefixed + avcC description) is what MP4 muxers expect.
  return { ...baseEncoderConfig(options), codec: MP4_FORMAT.codec, avc: { format: 'avc' } }
}

export const isMp4Supported = () => isEncoderConfigSupported(getMp4EncoderConfig())

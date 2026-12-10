import { EXPORT_DEFAULTS, OUTPUT_HEIGHT, OUTPUT_WIDTH } from '@/config/output'

/**
 * Base WebCodecs VideoEncoderConfig for the target output.
 * Format modules extend this with codec-specific fields.
 */
export function baseEncoderConfig({ fps = EXPORT_DEFAULTS.fps, bitrate = EXPORT_DEFAULTS.bitrate } = {}) {
  return {
    width: OUTPUT_WIDTH,
    height: OUTPUT_HEIGHT,
    framerate: fps,
    bitrate,
    bitrateMode: 'variable',
    hardwareAcceleration: 'no-preference',
  }
}

/**
 * Whether this runtime can encode `config` with WebCodecs.
 * Works on the main thread and inside workers.
 *
 * @param {VideoEncoderConfig} config
 * @returns {Promise<boolean>}
 */
export async function isEncoderConfigSupported(config) {
  if (typeof VideoEncoder === 'undefined') return false
  try {
    const { supported } = await VideoEncoder.isConfigSupported(config)
    return supported === true
  } catch {
    // Malformed or unknown configs reject instead of resolving unsupported.
    return false
  }
}

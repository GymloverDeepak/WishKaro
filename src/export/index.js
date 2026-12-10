// Public API of the video export layer. Import from '@/export' only.
import { isMp4Supported, MP4_FORMAT } from './mp4'
import { isWebmAlphaSupported, WEBM_ALPHA_FORMAT } from './webm'

export { getMp4EncoderConfig, MP4_FORMAT } from './mp4'
export { getWebmAlphaEncoderConfig, WEBM_ALPHA_FORMAT } from './webm'

export const EXPORT_FORMATS = Object.freeze([MP4_FORMAT, WEBM_ALPHA_FORMAT])

const supportChecks = {
  [MP4_FORMAT.id]: isMp4Supported,
  [WEBM_ALPHA_FORMAT.id]: isWebmAlphaSupported,
}

/** Formats this device can encode, in display order. */
export async function getSupportedExportFormats() {
  const results = await Promise.all(EXPORT_FORMATS.map((format) => supportChecks[format.id]()))
  return EXPORT_FORMATS.filter((_, i) => results[i])
}

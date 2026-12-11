// Public API of the video export layer. Import from '@/export' only.
import { canRunExportWorker } from './encoderSupport'
import { GREEN_SCREEN_FORMAT, isGreenScreenSupported } from './greenscreen'
import { isMp4Supported, MP4_FORMAT } from './mp4'
import { isWebmAlphaSupported, WEBM_ALPHA_FORMAT } from './webm'

export { getMp4EncoderConfig, MP4_FORMAT } from './mp4'
export { getWebmAlphaEncoderConfig, WEBM_ALPHA_FORMAT } from './webm'
export { GREEN_SCREEN_FORMAT } from './greenscreen'
export { CHROMA_GREEN, CHROMA_GREEN_HEX, chromaSafeColor, compositeOverChromaGreen, keyDistance } from './greenscreen/chromaSafe'
export {
  createExportJob,
  EXPORT_DURATIONS,
  EXPORT_ERROR_MESSAGES,
  ExportError,
  exportProgress,
  frameCount,
  frameTimestamp,
  toExportError,
  validateDuration,
} from './exportConfig'
export { startVideoExport } from './exportVideo'
export { collectFontFaces } from './fontFaces'

export const EXPORT_FORMATS = Object.freeze([MP4_FORMAT, WEBM_ALPHA_FORMAT, GREEN_SCREEN_FORMAT])

const supportChecks = {
  [MP4_FORMAT.id]: isMp4Supported,
  [WEBM_ALPHA_FORMAT.id]: isWebmAlphaSupported,
  [GREEN_SCREEN_FORMAT.id]: isGreenScreenSupported,
}

export const getExportFormat = (formatId) => EXPORT_FORMATS.find((format) => format.id === formatId) ?? null

/**
 * Whether this device can export the given format: the codec is supported
 * by WebCodecs at 1080 × 1920 and the worker pipeline can run.
 */
export async function isFormatSupported(formatId) {
  if (!supportChecks[formatId] || !canRunExportWorker()) return false
  return supportChecks[formatId]()
}

/** Formats this device can encode, in display order. */
export async function getSupportedExportFormats() {
  const results = await Promise.all(EXPORT_FORMATS.map((format) => isFormatSupported(format.id)))
  return EXPORT_FORMATS.filter((_, i) => results[i])
}

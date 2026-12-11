import { DURATION } from '@/config/editor'
import { EXPORT_DEFAULTS, OUTPUT_HEIGHT, OUTPUT_WIDTH } from '@/config/output'

/**
 * Export settings and the frame timeline. Pure functions, shared by the UI,
 * the export worker and the tests.
 */

// The engine's default frame color, used if an opaque export gets no background.
const OPAQUE_FALLBACK_BACKGROUND = '#07060d'

/** Durations offered in the Export panel (seconds). Any whole second in DURATION's range is valid. */
export const EXPORT_DURATIONS = Object.freeze([3, 5, 8, 10, 15])

/**
 * Validate a requested video length.
 * @param {unknown} seconds
 * @returns {number} the duration as a whole number of seconds
 * @throws {ExportError} 'invalid-duration'
 */
export function validateDuration(seconds) {
  const n = Number(seconds)
  if (typeof seconds === 'boolean' || seconds === '' || seconds === null || !Number.isInteger(n) || n < DURATION.min || n > DURATION.max) {
    throw new ExportError('invalid-duration')
  }
  return n
}

/** Frames in a video of `durationSeconds` at `fps` (duration × fps, exactly). */
export const frameCount = (durationSeconds, fps = EXPORT_DEFAULTS.fps) => Math.round(durationSeconds * fps)

/**
 * Presentation time of frame `index`, in seconds: frame 0 at 0, frame 1 at
 * 1/fps, … Computed from the index (never accumulated) so there is no drift.
 */
export const frameTimestamp = (index, fps = EXPORT_DEFAULTS.fps) => index / fps

/** Share of the export done after `framesDone` of `totalFrames`, 0…1. */
export const exportProgress = (framesDone, totalFrames) => (totalFrames > 0 ? Math.min(1, Math.max(0, framesDone / totalFrames)) : 0)

/**
 * Validated, serializable description of one export, posted to the worker.
 *
 * @param {{
 *   format: { id: string, container: string, alpha: boolean, codec: string },
 *   durationSeconds: unknown,
 *   speed?: number,
 *   categoryId: string,
 *   styleId: string,
 *   effectId: string,
 *   layout: import('@/animations/text/textLayout').TextLayout | null,
 *   textStyle: import('@/animations/text/textStyles').TextStyle,
 *   textColor: string,
 *   seed: number,
 *   background: import('@/animations/engine/background').Background,
 *   fontFaces?: Array<object>,
 *   fontRequest?: { text: string, fontId: string, bold: boolean, italic: boolean },
 * }} options
 */
export function createExportJob({ format, durationSeconds, speed = 1, layout, background, ...rest }) {
  if (!format) throw new ExportError('unsupported-format')
  const duration = validateDuration(durationSeconds)
  if (!layout || layout.empty || !layout.lines?.length) throw new ExportError('empty-content')
  if (!(speed > 0)) throw new ExportError('invalid-settings')
  // The alpha format must be transparent and the opaque ones must not be; a
  // format with a fixed background (green screen) always uses it.
  const jobBackground = format.alpha ? null : (format.background ?? background ?? OPAQUE_FALLBACK_BACKGROUND)
  return {
    formatId: format.id,
    container: format.container,
    codec: format.codec,
    alpha: format.alpha,
    chromaKey: Boolean(format.chromaKey),
    width: OUTPUT_WIDTH,
    height: OUTPUT_HEIGHT,
    fps: EXPORT_DEFAULTS.fps,
    bitrate: EXPORT_DEFAULTS.bitrate,
    keyFrameIntervalSeconds: EXPORT_DEFAULTS.keyFrameIntervalSeconds,
    durationSeconds: duration,
    totalFrames: frameCount(duration, EXPORT_DEFAULTS.fps),
    speed,
    layout,
    background: jobBackground,
    ...rest,
  }
}

/** User-facing explanations, keyed by error code. */
export const EXPORT_ERROR_MESSAGES = Object.freeze({
  'unsupported-format': "This device can't create this video format. Try the other format, or use desktop Chrome or Edge.",
  'vp9-unavailable': "Transparent WebM needs a VP9 video encoder, which this browser doesn't provide. Try MP4, or use desktop Chrome or Edge.",
  'alpha-unavailable': "This browser encoded the video without its transparency, so it wasn't saved as a transparent WebM. Try desktop Chrome or Edge, or export MP4.",
  'h264-unavailable': "MP4 needs an H.264 video encoder, which this browser doesn't provide. Try Transparent WebM, or use another browser.",
  'worker-unavailable': "This browser can't render video in the background (Web Worker / OffscreenCanvas missing). Please update your browser.",
  'worker-failed': 'The video renderer stopped unexpectedly. Please try again.',
  'encoding-failed': 'The video encoder reported an error. Please try again, or choose a shorter duration.',
  'frames-dropped': 'The video encoder skipped frames twice (the device may be busy), so the video was not saved. Close other apps or tabs and try again.',
  'out-of-memory': 'The device ran out of memory while creating the video. Close other apps or tabs, or choose a shorter duration.',
  'font-failed': "The text fonts couldn't be loaded for the video, so it wasn't created (it would have used the wrong font). Check your connection and try again.",
  'invalid-duration': `Video length must be a whole number of seconds from ${DURATION.min} to ${DURATION.max}.`,
  'invalid-settings': 'Some export settings are invalid. Reset the customization and try again.',
  'empty-content': 'There is no message to animate yet. Type a message first.',
  'save-failed': "The video was created but couldn't be saved. You can try sharing it instead.",
  'storage-full': 'There is not enough free storage to save the video. Free up some space and try again.',
  'permission-denied': 'Storage permission was denied, so the video could not be saved. You can share it instead.',
  cancelled: 'Export cancelled.',
})

/** An export failure with a code the UI can explain. */
export class ExportError extends Error {
  /**
   * @param {keyof typeof EXPORT_ERROR_MESSAGES} code
   * @param {{ cause?: unknown, detail?: string }} [options] `detail` is technical, for logs
   */
  constructor(code, { cause, detail } = {}) {
    super(EXPORT_ERROR_MESSAGES[code] ?? EXPORT_ERROR_MESSAGES['encoding-failed'], { cause })
    this.name = 'ExportError'
    this.code = code in EXPORT_ERROR_MESSAGES ? code : 'encoding-failed'
    this.detail = detail ?? (cause instanceof Error ? cause.message : undefined)
  }
}

/**
 * Map any thrown value to an ExportError (keeps ExportErrors as they are).
 * @param {unknown} error
 * @param {keyof typeof EXPORT_ERROR_MESSAGES} [fallback]
 */
export function toExportError(error, fallback = 'encoding-failed') {
  if (error instanceof ExportError) return error
  const name = error?.name ?? ''
  const message = String(error?.message ?? error ?? '')
  if (name === 'AbortError') return new ExportError('cancelled', { cause: error })
  if (name === 'QuotaExceededError' || /out of memory|allocation failed|array buffer allocation/i.test(message) || error instanceof RangeError) {
    return new ExportError('out-of-memory', { cause: error })
  }
  return new ExportError(fallback, { cause: error, detail: message })
}

/** Rebuild an ExportError from its posted (structured-clone) form. */
export const exportErrorFromMessage = ({ code, detail }) => new ExportError(code, { detail })

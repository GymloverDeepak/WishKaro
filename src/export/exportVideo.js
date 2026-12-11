import { ExportError, exportErrorFromMessage } from './exportConfig'

/** Module worker, bundled by Vite for both the web build and the APK. */
export function createExportWorker() {
  return new Worker(new URL('./worker/exportWorker.js', import.meta.url), { type: 'module', name: 'wishkaro-export' })
}

/**
 * Run one export in a Web Worker.
 *
 * The worker is created for this export and always terminated afterwards
 * (success, failure or cancel), which releases its canvas, encoders and
 * any memory they held, even if something inside it misbehaved.
 *
 * @param {ReturnType<typeof import('./exportConfig').createExportJob>} job
 * @param {{
 *   onProgress?: (p: { ratio: number, framesDone: number, totalFrames: number }) => void,
 *   onStage?: (stage: 'fonts' | 'rendering' | 'retrying' | 'finalizing') => void,
 *   createWorker?: () => Worker,
 *   stallTimeoutMs?: number,
 *   cancelGraceMs?: number,
 * }} [options] `stallTimeoutMs`: fail if the worker sends nothing for this long while the page is visible.
 * @returns {{ promise: Promise<Blob>, cancel: () => void }}
 */
export function startVideoExport(
  job,
  { onProgress, onStage, createWorker = createExportWorker, stallTimeoutMs = 45_000, cancelGraceMs = 1500 } = {},
) {
  let worker = null
  let settled = false
  let stallTimer = 0
  let cancelTimer = 0
  let resolvePromise
  let rejectPromise
  const promise = new Promise((resolve, reject) => {
    resolvePromise = resolve
    rejectPromise = reject
  })

  const cleanup = () => {
    clearTimeout(stallTimer)
    clearTimeout(cancelTimer)
    globalThis.document?.removeEventListener('visibilitychange', armStallTimer)
    worker?.terminate()
    worker = null
  }
  const finish = (error, blob) => {
    if (settled) return
    settled = true
    cleanup()
    if (error) rejectPromise(error)
    else resolvePromise(blob)
  }

  // A frozen or crashed worker must not leave the app stuck in "exporting".
  // Background tabs/apps are throttled, so the timer only runs while visible.
  function armStallTimer() {
    clearTimeout(stallTimer)
    if (settled || globalThis.document?.visibilityState === 'hidden') return
    stallTimer = setTimeout(() => finish(new ExportError('worker-failed', { detail: 'Worker stopped responding' })), stallTimeoutMs)
  }

  try {
    worker = createWorker()
  } catch (error) {
    finish(new ExportError('worker-unavailable', { cause: error }))
    return { promise, cancel() {} }
  }

  worker.onmessage = ({ data }) => {
    if (settled) return
    armStallTimer()
    if (data.type === 'progress') onProgress?.(data)
    else if (data.type === 'stage') onStage?.(data.stage)
    else if (data.type === 'done') finish(null, new Blob([data.buffer], { type: data.mimeType }))
    else if (data.type === 'error') finish(exportErrorFromMessage(data))
  }
  worker.onerror = (event) => {
    event.preventDefault?.()
    finish(new ExportError('worker-failed', { detail: event.message || 'Worker error' }))
  }
  worker.onmessageerror = () => finish(new ExportError('worker-failed', { detail: 'Unreadable worker message' }))

  globalThis.document?.addEventListener('visibilitychange', armStallTimer)
  armStallTimer()

  try {
    // The background image (ImageBitmap) is cloned, not transferred: the preview keeps using it.
    worker.postMessage({ type: 'start', job })
  } catch (error) {
    finish(new ExportError('worker-failed', { cause: error }))
  }

  return {
    promise,
    cancel() {
      if (settled) return
      worker?.postMessage({ type: 'cancel' })
      // Let the worker stop its encoders cleanly; terminate regardless after a moment.
      cancelTimer = setTimeout(() => finish(new ExportError('cancelled')), cancelGraceMs)
    },
  }
}

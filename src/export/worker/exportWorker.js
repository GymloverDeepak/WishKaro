import { getStyle } from '@/animations/registry'
import { isEncoderConfigSupported } from '../encoderSupport'
import { encodeSceneVideo } from '../encodeVideo'
import { ExportError, toExportError } from '../exportConfig'
import { loadFacesForText, registerFontFaces } from '../fontFaces'

/**
 * Export worker: renders the animation on an OffscreenCanvas and encodes
 * it, off the main thread so the editor and preview stay responsive.
 *
 * Protocol (one export per worker; the main thread terminates it after):
 *   main → worker  { type: 'start', job }   job from createExportJob (+ fontFaces, fontRequest)
 *   main → worker  { type: 'cancel' }
 *   worker → main  { type: 'stage', stage: 'fonts' | 'rendering' | 'retrying' | 'finalizing' }
 *   worker → main  { type: 'progress', ratio, framesDone, totalFrames }
 *   worker → main  { type: 'done', buffer, mimeType }   buffer is transferred, not copied
 *   worker → main  { type: 'error', code, detail }
 */

let controller = null
// Progress is posted at most this often (messages are cheap, but not free).
const PROGRESS_INTERVAL_MS = 100

self.addEventListener('message', (event) => {
  const message = event.data
  if (message?.type === 'start' && !controller) run(message.job)
  else if (message?.type === 'cancel') controller?.abort()
})

async function run(job) {
  controller = new AbortController()
  const { signal } = controller
  try {
    await checkCapabilities(job)

    self.postMessage({ type: 'stage', stage: 'fonts' })
    registerFontFaces(job.fontFaces ?? [])
    const fontsOk = await loadFacesForText(job.fontRequest.text, job.fontRequest)
    if (!fontsOk) throw new ExportError('font-failed')
    signal.throwIfAborted()

    const style = getStyle(job.categoryId, job.styleId)
    if (!style?.createScene) throw new ExportError('invalid-settings', { detail: `Unknown style ${job.categoryId}/${job.styleId}` })
    // The same scene factory, inputs and seed as the preview: identical animation.
    const createScene = () =>
      style.createScene({
        layout: job.layout,
        textStyle: job.textStyle,
        textColor: job.textColor,
        effectId: job.effectId,
        durationSeconds: job.durationSeconds,
        speed: job.speed,
        seed: job.seed,
      })

    const encode = () => {
      let lastPost = 0
      return encodeSceneVideo(createScene(), job, {
        signal,
        onProgress: (ratio, framesDone, totalFrames) => {
          const now = performance.now()
          if (framesDone === totalFrames) self.postMessage({ type: 'stage', stage: 'finalizing' })
          if (now - lastPost < PROGRESS_INTERVAL_MS && framesDone !== totalFrames) return
          lastPost = now
          self.postMessage({ type: 'progress', ratio, framesDone, totalFrames })
        },
      })
    }

    self.postMessage({ type: 'stage', stage: 'rendering' })
    let buffer
    try {
      buffer = await encode()
    } catch (error) {
      // A browser encoder can skip frames under heavy load. The render is
      // deterministic, so one fresh attempt gives the identical video.
      if (error?.code !== 'frames-dropped' || signal.aborted) throw error
      self.postMessage({ type: 'stage', stage: 'retrying' })
      buffer = await encode()
    }
    const mimeType = job.container === 'webm' ? 'video/webm' : 'video/mp4'
    self.postMessage({ type: 'done', buffer, mimeType }, [buffer])
  } catch (error) {
    const exportError = signal.aborted ? new ExportError('cancelled') : toExportError(error)
    self.postMessage({ type: 'error', code: exportError.code, detail: exportError.detail ?? null })
  } finally {
    job.background?.image?.close?.()
    controller = null
  }
}

async function checkCapabilities(job) {
  if (typeof OffscreenCanvas === 'undefined') throw new ExportError('worker-unavailable')
  const missingCodec = job.container === 'webm' ? 'vp9-unavailable' : 'h264-unavailable'
  if (typeof VideoEncoder === 'undefined') throw new ExportError(missingCodec, { detail: 'WebCodecs VideoEncoder missing' })
  const config = { codec: job.codec, width: job.width, height: job.height, framerate: job.fps, bitrate: job.bitrate }
  if (!(await isEncoderConfigSupported(config))) throw new ExportError(missingCodec, { detail: `${job.codec} not supported` })
}

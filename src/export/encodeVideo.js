import {
  BufferSource,
  BufferTarget,
  CanvasSource,
  EncodedPacketSink,
  Input,
  MP4,
  Mp4OutputFormat,
  Output,
  Quality,
  WEBM,
  WebMOutputFormat,
} from 'mediabunny'
import { renderFrames } from '@/animations/engine/renderFrames'
import { exportProgress, ExportError, toExportError } from './exportConfig'
import { compositeOverChromaGreen } from './greenscreen/chromaSafe'

/**
 * Render a scene frame by frame and encode it into a video file.
 *
 * Runs in the export worker (OffscreenCanvas) and also on the main thread
 * in tests. Frames go straight from the canvas into Mediabunny's
 * CanvasSource: each `add` wraps the canvas in a GPU-backed VideoFrame and
 * resolves once the encoder has room again, so there is never more than a
 * small, bounded number of frames in flight and no raw pixels are kept.
 *
 * Transparent WebM: VP9 with `alpha: 'keep'`. WebCodecs can't encode alpha
 * itself, so Mediabunny splits each frame into a color frame and a gray
 * alpha mask, encodes both with two synchronized VP9 encoders, and writes
 * the mask as each block's BlockAdditional (Matroska AlphaMode = 1), the
 * layout Chrome's own MediaRecorder writes. The result is then checked so
 * a silent fallback to opaque frames can never be saved as "transparent".
 *
 * @param {import('@/animations/engine/scene').Scene} scene a fresh scene (this takes ownership)
 * @param {ReturnType<typeof import('./exportConfig').createExportJob>} job
 * @param {{ signal?: AbortSignal, onProgress?: (ratio: number, framesDone: number, totalFrames: number) => void }} [options]
 * @returns {Promise<ArrayBuffer>} the encoded file
 */
export async function encodeSceneVideo(scene, job, { signal, onProgress } = {}) {
  const webm = job.container === 'webm'
  const output = new Output({
    format: webm ? new WebMOutputFormat() : new Mp4OutputFormat({ fastStart: 'in-memory' }),
    target: new BufferTarget(),
  })
  let source = null
  // Green screen: render transparent, then composite over the key colour with
  // chroma-safe content colours into a separate opaque canvas that is encoded.
  const greenScreen = job.chromaKey ? createGreenScreenStage(job.width, job.height) : null

  try {
    await renderFrames(scene, {
      fps: job.fps,
      durationSeconds: job.durationSeconds,
      speed: job.speed,
      width: job.width,
      height: job.height,
      background: greenScreen ? null : job.background,
      signal,
      onFrame: async (rendered, { index, total }) => {
        const canvas = greenScreen ? greenScreen.compose(rendered) : rendered
        if (!source) {
          source = new CanvasSource(canvas, {
            codec: webm ? 'vp9' : 'avc',
            fullCodecString: job.codec,
            // An explicit bitrate (a bare number would be read as a quality level).
            quality: new Quality({ bitrate: job.bitrate, bitrateMode: 'variable' }),
            keyFrameInterval: job.keyFrameIntervalSeconds,
            latencyMode: 'quality',
            alpha: job.alpha ? 'keep' : 'discard',
          })
          output.addVideoTrack(source, { frameRate: job.fps })
          await output.start()
        }
        // Explicit timestamps from the frame index: frame i at i / fps.
        await source.add(index / job.fps, 1 / job.fps)
        onProgress?.(exportProgress(index + 1, total), index + 1, total)
      },
    })
    signal?.throwIfAborted()
    source.close()
    await output.finalize()
  } catch (error) {
    // Stops both encoders and drops everything written so far.
    if (output.state !== 'canceled' && output.state !== 'finalized') await output.cancel().catch(() => {})
    if (signal?.aborted) throw new ExportError('cancelled', { cause: error })
    throw toExportError(error)
  }

  const buffer = output.target.buffer
  if (!buffer?.byteLength) throw new ExportError('encoding-failed', { detail: 'Empty output' })
  await assertCompleteOutput(buffer, job)
  return buffer
}

/**
 * Per-frame green-screen compositing (worker). Reads the transparent frame,
 * composites it over #00FF00 with chroma-safe colours (compositeOverChromaGreen),
 * and writes it to an opaque canvas of the same size. One reusable canvas;
 * the ImageData is per frame (8 MB) and released after putImageData.
 */
function createGreenScreenStage(width, height) {
  const canvas = new OffscreenCanvas(width, height)
  const ctx = canvas.getContext('2d', { alpha: false })
  return {
    compose(rendered) {
      const frame = rendered.getContext('2d').getImageData(0, 0, width, height)
      compositeOverChromaGreen(frame.data)
      ctx.putImageData(frame, 0, 0)
      return canvas
    },
  }
}

/**
 * Confirm the file holds every frame (all formats) and, for WebM, that every
 * frame carries alpha side data (BlockAdditional). Reads packets only (no
 * decoding), so it is cheap. Under heavy load a browser encoder can skip
 * frames; that is reported as 'frames-dropped' (the worker retries once),
 * distinct from missing transparency.
 * @throws {ExportError} 'frames-dropped' | 'alpha-unavailable'
 */
export async function assertCompleteOutput(buffer, job) {
  const webm = job.container === 'webm'
  const input = new Input({ source: new BufferSource(buffer), formats: [webm ? WEBM : MP4] })
  try {
    const track = await input.getPrimaryVideoTrack()
    let frames = 0
    let withAlpha = 0
    if (track) {
      for await (const packet of new EncodedPacketSink(track).packets()) {
        frames++
        if (packet.sideData?.alpha?.byteLength) withAlpha++
      }
    }
    const detail = `frames ${frames}/${job.totalFrames}${webm ? `, with alpha ${withAlpha}` : ''}`
    if (!track || frames !== job.totalFrames) throw new ExportError('frames-dropped', { detail })
    if (webm && job.alpha && withAlpha !== frames) throw new ExportError('alpha-unavailable', { detail })
  } finally {
    input.dispose()
  }
}

import { OUTPUT_HEIGHT, OUTPUT_WIDTH } from '@/config/output'
import { drawFrame } from './scene'

function createRenderCanvas(width, height) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height)
  return Object.assign(document.createElement('canvas'), { width, height })
}

/**
 * Render a scene off-screen at a fixed timestep, one frame at a time.
 * Fixed `dt` makes the output independent of device speed.
 *
 * Each frame is handed to `onFrame` as the canvas itself, not as pixels:
 * the consumer wraps it in a VideoFrame (GPU-backed, no full-resolution
 * readback) and must finish with it before resolving, because the same
 * canvas is redrawn for the next frame. Awaiting `onFrame` is also how
 * the encoder applies backpressure, so frames are never buffered here.
 *
 * Intended to run inside the export Web Worker (OffscreenCanvas), with a
 * DOM canvas fallback for main-thread use. Takes ownership of `scene`
 * (sets it up and disposes it): pass a fresh instance, not the one
 * driving the live preview.
 *
 * @param {import('./scene').Scene} scene
 * @param {{
 *   fps: number,
 *   durationSeconds: number,
 *   speed?: number,
 *   width?: number,
 *   height?: number,
 *   background?: import('./background').Background,
 *   signal?: AbortSignal,
 *   onFrame: (
 *     canvas: OffscreenCanvas | HTMLCanvasElement,
 *     info: { index: number, total: number, timestampUs: number, durationUs: number },
 *   ) => void | Promise<void>,
 * }} options `background: null` renders with a transparent background.
 */
export async function renderFrames(
  scene,
  {
    fps,
    durationSeconds,
    speed = 1,
    width = OUTPUT_WIDTH,
    height = OUTPUT_HEIGHT,
    background = '#07060d',
    signal,
    onFrame,
  },
) {
  const canvas = createRenderCanvas(width, height)
  const ctx = canvas.getContext('2d', { alpha: background === null })
  const size = { width, height }
  const total = Math.max(1, Math.round(fps * durationSeconds))
  // Same timing model as the preview: `durationSeconds` is the video length,
  // `speed` scales how much animation time each frame advances. Frame i shows
  // animation time i × dt (frame 0 = time 0, like the preview's first frame
  // after a restart); times come from the index, never accumulated.
  const dt = speed / fps
  const durationUs = Math.round(1e6 / fps)

  scene.setup(size)
  try {
    for (let index = 0; index < total; index++) {
      signal?.throwIfAborted()
      drawFrame(ctx, scene, { dt: index === 0 ? 0 : dt, elapsed: index * dt, size, background })
      await onFrame(canvas, { index, total, timestampUs: Math.round((index * 1e6) / fps), durationUs })
    }
  } finally {
    scene.dispose?.()
  }
}

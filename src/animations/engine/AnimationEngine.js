import { OUTPUT_HEIGHT, OUTPUT_WIDTH } from '@/config/output'
import { drawFrame } from './scene'

// Clamp long gaps (tab hidden, debugger pause) so simulations don't jump.
const MAX_FRAME_DT = 1 / 20

/**
 * Real-time renderer that drives a Scene on a visible canvas.
 *
 * The canvas backing store is `logical size × pixelScale`; scenes always
 * draw in logical coordinates. Use pixelScale < 1 to make the preview
 * cheaper on low-end devices without affecting the exported video.
 */
export class AnimationEngine {
  #canvas
  #ctx
  #size
  #background
  #scene = null
  #rafId = 0
  #lastTimestamp = 0
  #elapsed = 0

  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{ width?: number, height?: number, pixelScale?: number, background?: string }} [options]
   */
  constructor(canvas, { width = OUTPUT_WIDTH, height = OUTPUT_HEIGHT, pixelScale = 1, background = '#07060d' } = {}) {
    this.#canvas = canvas
    this.#ctx = canvas.getContext('2d', { alpha: false })
    this.#size = { width, height }
    this.#background = background
    this.setPixelScale(pixelScale)
  }

  get isRunning() {
    return this.#rafId !== 0
  }

  setPixelScale(pixelScale) {
    this.#canvas.width = Math.round(this.#size.width * pixelScale)
    this.#canvas.height = Math.round(this.#size.height * pixelScale)
    this.#ctx.setTransform(pixelScale, 0, 0, pixelScale, 0, 0)
    this.#renderStatic()
  }

  /** @param {import('./scene').Scene | null} scene */
  setScene(scene) {
    this.#scene?.dispose?.()
    this.#scene = scene
    this.#elapsed = 0
    scene?.setup(this.#size)
    this.#renderStatic()
  }

  start() {
    if (this.isRunning) return
    this.#lastTimestamp = performance.now()
    this.#rafId = requestAnimationFrame(this.#tick)
  }

  stop() {
    cancelAnimationFrame(this.#rafId)
    this.#rafId = 0
  }

  destroy() {
    this.stop()
    this.#scene?.dispose?.()
    this.#scene = null
  }

  #tick = (timestamp) => {
    const dt = Math.min((timestamp - this.#lastTimestamp) / 1000, MAX_FRAME_DT)
    this.#lastTimestamp = timestamp
    this.#elapsed += dt
    drawFrame(this.#ctx, this.#scene, {
      dt,
      elapsed: this.#elapsed,
      size: this.#size,
      background: this.#background,
    })
    this.#rafId = requestAnimationFrame(this.#tick)
  }

  // Paint the background while idle so the canvas is never transparent/stale.
  #renderStatic() {
    if (this.isRunning) return
    drawFrame(this.#ctx, null, { dt: 0, elapsed: 0, size: this.#size, background: this.#background })
  }
}

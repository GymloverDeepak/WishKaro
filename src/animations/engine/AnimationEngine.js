import { OUTPUT_HEIGHT, OUTPUT_WIDTH } from '@/config/output'
import { drawFrame } from './scene'

// Clamp long gaps (tab hidden, debugger pause) so simulations don't jump.
const MAX_FRAME_DT = 1 / 20

/**
 * @typedef {{ isPlaying: boolean, time: number, duration: number }} PlaybackState
 *   `time` and `duration` are video-timeline seconds. The scene sees
 *   `time × speed`, so speed changes how fast it plays, not the video length.
 */

/**
 * Real-time renderer that drives a Scene on a visible canvas, with
 * play / pause / replay, a playback speed and a looping timeline.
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
  #time = 0
  #speed = 1
  #loopDuration = Infinity
  #listeners = new Set()
  // Static scenes (scene.isStatic) only repaint when something changed.
  #dirty = true
  // `playing` is the user's choice; `suspended` stops the loop while the
  // preview can't be seen (scrolled away, tab hidden) without changing it.
  #playing = false
  #suspended = false

  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{
   *   width?: number,
   *   height?: number,
   *   pixelScale?: number,
   *   background?: import('./background').Background,
   * }} [options]
   */
  constructor(canvas, { width = OUTPUT_WIDTH, height = OUTPUT_HEIGHT, pixelScale = 1, background = '#07060d' } = {}) {
    this.#canvas = canvas
    // Alpha so the transparent-background preview shows what WebM export keeps.
    this.#ctx = canvas.getContext('2d', { alpha: true })
    this.#size = { width, height }
    this.#background = background
    this.setPixelScale(pixelScale)
  }

  get isPlaying() {
    return this.#playing
  }

  get isSuspended() {
    return this.#suspended
  }

  /** The current scene (read-only; for diagnostics and tests). */
  get scene() {
    return this.#scene
  }

  setPixelScale(pixelScale) {
    this.#canvas.width = Math.round(this.#size.width * pixelScale)
    this.#canvas.height = Math.round(this.#size.height * pixelScale)
    this.#ctx.setTransform(pixelScale, 0, 0, pixelScale, 0, 0)
    this.redraw()
  }

  /** @param {import('./background').Background} background */
  setBackground(background) {
    this.#background = background
    this.redraw()
  }

  /** @param {number} speed animation rate, 1 = normal (does not change the timeline length) */
  setSpeed(speed) {
    this.#speed = speed
  }

  /** @param {number} seconds timeline length; playback loops back to 0 at the end */
  setLoopDuration(seconds) {
    this.#loopDuration = seconds
    if (this.#time >= seconds) this.#rewind()
    this.redraw()
    this.#emit()
  }

  /** Replace the scene and restart the timeline. Setting the current scene again just restarts it. */
  setScene(scene) {
    // Never dispose the scene we're about to play (e.g. React StrictMode runs effects twice).
    if (scene !== this.#scene) this.#scene?.dispose?.()
    this.#scene = scene
    this.#rewind()
    this.redraw()
    this.#emit()
  }

  play() {
    if (this.#playing) return
    this.#playing = true
    this.#startLoop()
    this.#emit()
  }

  pause() {
    this.#playing = false
    this.#stopLoop()
    this.#emit()
  }

  /** Stop rendering while the preview isn't visible; resumes where it left off. */
  setSuspended(suspended) {
    if (suspended === this.#suspended) return
    this.#suspended = suspended
    if (suspended) this.#stopLoop()
    else if (this.#playing) this.#startLoop()
  }

  #startLoop() {
    if (this.#rafId || this.#suspended) return
    this.#lastTimestamp = performance.now()
    this.#rafId = requestAnimationFrame(this.#tick)
  }

  #stopLoop() {
    cancelAnimationFrame(this.#rafId)
    this.#rafId = 0
  }

  /** Restart the timeline from 0 and play. */
  replay() {
    this.#rewind()
    this.redraw()
    this.play()
    this.#emit()
  }

  /** Repaint the current frame without advancing time (on the next frame while playing). */
  redraw() {
    this.#dirty = true
    if (!this.#rafId) this.#draw(0)
  }

  /**
   * @param {(state: PlaybackState) => void} listener called on every frame and state change
   * @returns {() => void} unsubscribe
   */
  subscribe(listener) {
    this.#listeners.add(listener)
    listener(this.#state())
    return () => this.#listeners.delete(listener)
  }

  destroy() {
    this.pause()
    this.#listeners.clear()
    this.#scene?.dispose?.()
    this.#scene = null
  }

  #tick = (timestamp) => {
    const dt = Math.min((timestamp - this.#lastTimestamp) / 1000, MAX_FRAME_DT)
    this.#lastTimestamp = timestamp
    this.#time += dt
    if (this.#time >= this.#loopDuration) {
      this.#rewind()
      this.#draw(0)
    } else if (this.#dirty || !this.#scene?.isStatic) {
      this.#draw(dt * this.#speed)
    }
    this.#emit()
    this.#rafId = requestAnimationFrame(this.#tick)
  }

  #rewind() {
    this.#time = 0
    this.#scene?.setup(this.#size)
  }

  #draw(dt) {
    this.#dirty = false
    drawFrame(this.#ctx, this.#scene, {
      dt,
      elapsed: this.#time * this.#speed,
      size: this.#size,
      background: this.#background,
    })
  }

  #state() {
    return { isPlaying: this.isPlaying, time: this.#time, duration: this.#loopDuration }
  }

  #emit() {
    if (this.#listeners.size === 0) return
    const state = this.#state()
    for (const listener of this.#listeners) listener(state)
  }
}

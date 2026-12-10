/**
 * Scene contract shared by every animation type.
 *
 * Scenes draw in logical output coordinates (OUTPUT_WIDTH × OUTPUT_HEIGHT);
 * the engine handles device pixel scaling. A scene must be deterministic
 * for a given sequence of `update` calls so that video export reproduces
 * exactly what the preview shows. Scenes must not touch the DOM: export
 * runs them on an OffscreenCanvas inside a Web Worker.
 *
 * @typedef {Object} SceneSize
 * @property {number} width
 * @property {number} height
 *
 * @typedef {Object} Scene
 * @property {(size: SceneSize) => void} setup
 *   Called once before the first frame (and again after a resize/reset).
 * @property {(dt: number, elapsed: number) => void} update
 *   Advance simulation by `dt` seconds; `elapsed` is total seconds since setup.
 * @property {(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, size: SceneSize) => void} render
 *   Draw the current state. The background is already cleared by the engine.
 * @property {() => void} [dispose]
 *   Release any resources (offscreen canvases, cached gradients, …).
 */

/**
 * Advance a scene one step and draw it. Used by both the live loop and
 * frame rendering for export so the two code paths can never drift apart.
 *
 * @param {CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D} ctx
 * @param {Scene | null} scene
 * @param {{ dt: number, elapsed: number, size: SceneSize, background: string | null }} frame
 *   `background: null` clears to fully transparent (for alpha video export).
 */
export function drawFrame(ctx, scene, { dt, elapsed, size, background }) {
  if (background === null) {
    ctx.clearRect(0, 0, size.width, size.height)
  } else {
    ctx.fillStyle = background
    ctx.fillRect(0, 0, size.width, size.height)
  }

  if (!scene) return
  scene.update(dt, elapsed)
  ctx.save()
  scene.render(ctx, size)
  ctx.restore()
}

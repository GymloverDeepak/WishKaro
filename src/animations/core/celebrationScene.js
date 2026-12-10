import { createRandom } from '@/utils/random'
import { baseTransform, createCanvas, SpriteCache } from '../shared/canvas'
import { createTextAnimator } from './textAnimator'
import { createTimeline } from './timeline'

/**
 * @typedef {{
 *   layer: 'back' | 'front',
 *   reset(): void,
 *   update(dt: number, t: number): void,
 *   draw(ctx: CanvasRenderingContext2D, base: { s: number, e: number, f: number }, t: number): void,
 *   onEvent?(type: 'reveal' | 'climax', info: { x: number, y: number }): void,
 *   dispose?(): void,
 * }} ParticleSystem
 *
 * @typedef {{
 *   rng: () => number,
 *   frame: { width: number, height: number },
 *   timeline: ReturnType<typeof createTimeline>,
 *   sprites: SpriteCache,
 *   textColor: string,
 *   effectId: string,
 *   text: { block: { x: number, y: number, width: number, height: number }, center: { x: number, y: number }, pieces: object[] },
 * }} SceneEnv
 *
 * @typedef {{
 *   id: string,
 *   name: string,
 *   effects: string[],
 *   createSystems: (env: SceneEnv) => ParticleSystem[],
 *   text?: {
 *     granularity?: 'auto' | 'grapheme',
 *     idle?: 'none' | 'bob' | 'flicker' | 'pulse',
 *     style?: (userStyle: import('../text/textStyles').TextStyle, color: string) => import('../text/textStyles').TextStyle,
 *     decorate?: (env: SceneEnv) => (ctx, base, piece, tf, t) => void,
 *     alpha?: (t: number, env: SceneEnv) => number,
 *     clip?: (t: number, env: SceneEnv) => { x0: number, x1: number } | null,
 *     post?: (layerCtx: CanvasRenderingContext2D, base: object, t: number, env: SceneEnv) => void,
 *   },
 * }} StyleDefinition
 */

const DEFAULT_TEXT_BLOCK = Object.freeze({ x: 140, y: 760, width: 800, height: 400 })

/**
 * Build a Scene from a style definition: the style's particle systems
 * (behind and in front of the text), the message animated with the chosen
 * effect, and the style's text hooks (custom look, clip, post-processing).
 *
 * @param {{
 *   styleDef: StyleDefinition,
 *   effectId: string,
 *   layout: import('../text/textLayout').TextLayout | null,
 *   textStyle: import('../text/textStyles').TextStyle,
 *   textColor: string,
 *   durationSeconds: number,
 *   speed?: number,
 *   seed: number,
 * }} options
 * @returns {import('../engine/scene').Scene & { readonly debug: object }}
 */
export function createCelebrationScene({ styleDef, effectId, layout, textStyle, textColor, durationSeconds, speed = 1, seed }) {
  const timeline = createTimeline(durationSeconds * speed)
  const sprites = new SpriteCache()
  const hooks = styleDef.text ?? {}
  const style = hooks.style ? hooks.style(textStyle, textColor) : textStyle
  const base = { s: 1, e: 0, f: 0 }
  let env = null
  let systems = null
  let text = null
  let firedReveal = false
  let firedClimax = false
  let time = 0
  let textLayer = null

  const hasText = layout && !layout.empty

  function fire(type) {
    const info = env.text.center
    for (const system of systems) system.onEvent?.(type, info)
  }

  return {
    setup(frame) {
      const rng = createRandom(seed)
      if (!systems) {
        const block = hasText ? layout.block : DEFAULT_TEXT_BLOCK
        env = {
          rng,
          frame,
          timeline,
          sprites,
          textColor,
          effectId,
          text: { block, center: { x: block.x + block.width / 2, y: block.y + block.height / 2 }, pieces: [] },
        }
        if (hasText) {
          text = createTextAnimator({
            layout,
            textStyle: style,
            effectId,
            rng,
            timeline,
            frame,
            granularity: hooks.granularity,
            idle: hooks.idle,
            decorate: hooks.decorate?.(env),
          })
          env.text = text
        }
        systems = styleDef.createSystems(env)
      }
      // Every run (first play, replay, loop) resets the same objects with an
      // identical fresh random stream, so frames are reproducible for export.
      env.rng = createRandom((seed ^ 0x9e3779b9) >>> 0)
      for (const system of systems) system.reset()
      firedReveal = false
      firedClimax = false
      time = 0
    },

    update(dt, elapsed) {
      if (!systems) return // disposed and not set up again
      time = elapsed
      if (!firedReveal && elapsed >= timeline.revealStart) {
        firedReveal = true
        fire('reveal')
      }
      if (!firedClimax && elapsed >= timeline.climaxStart) {
        firedClimax = true
        fire('climax')
      }
      for (const system of systems) system.update(dt, elapsed)
      text?.update(elapsed)
    },

    render(ctx) {
      if (!systems) return
      baseTransform(ctx, base)
      for (const system of systems) if (system.layer === 'back') system.draw(ctx, base, time)
      if (text) drawMessage(ctx)
      for (const system of systems) if (system.layer === 'front') system.draw(ctx, base, time)
      ctx.setTransform(base.s, 0, 0, base.s, base.e, base.f)
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    },

    /**
     * Free all pixel memory. The scene stays usable: the next setup() rebuilds
     * systems and sprites (React may hand a disposed scene to a remounted engine).
     */
    dispose() {
      text?.dispose()
      for (const system of systems ?? []) system.dispose?.()
      sprites.dispose()
      if (textLayer) textLayer.canvas.width = textLayer.canvas.height = 0
      textLayer = null
      text = null
      systems = null
      env = null
    },

    /** Introspection for tests and the performance audit. */
    get debug() {
      return {
        timeline,
        systems: systems?.length ?? 0,
        particles: systems?.reduce((n, s) => n + (s.pool?.count ?? s.count ?? 0), 0) ?? 0,
        capacity: systems?.reduce((n, s) => n + (s.pool?.capacity ?? 0), 0) ?? 0,
        sprites: sprites.size,
        text,
      }
    },
  }

  function drawMessage(ctx) {
    const alpha = hooks.alpha ? hooks.alpha(time, env) : 1
    if (alpha <= 0) return
    const clip = hooks.clip?.(time, env)

    if (hooks.post) {
      // Draw the text alone into a frame-sized layer, post-process it, composite.
      const { width, height } = ctx.canvas
      if (!textLayer || textLayer.canvas.width !== width || textLayer.canvas.height !== height) {
        textLayer = createCanvas(width, height).getContext('2d')
      }
      textLayer.setTransform(1, 0, 0, 1, 0, 0)
      textLayer.clearRect(0, 0, width, height)
      text.draw(textLayer, base, alpha)
      textLayer.setTransform(base.s, 0, 0, base.s, base.e, base.f)
      hooks.post(textLayer, base, time, env)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.drawImage(textLayer.canvas, 0, 0)
      return
    }

    if (clip) {
      ctx.save()
      ctx.setTransform(base.s, 0, 0, base.s, base.e, base.f)
      ctx.beginPath()
      ctx.rect(clip.x0, 0, Math.max(0, clip.x1 - clip.x0), env.frame.height)
      ctx.clip()
      text.draw(ctx, base, alpha)
      ctx.restore()
      return
    }
    text.draw(ctx, base, alpha)
  }
}

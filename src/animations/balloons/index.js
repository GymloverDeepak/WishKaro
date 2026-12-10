import { createTextStyle } from '../text/textStyles'
import { drawSpriteCentered, place, resetTransform } from '../shared/canvas'
import { darken, lighten, mix, rainbow } from '../shared/color'
import { between, TAU } from '../shared/math'
import { ParticlePool } from '../shared/pool'
import { balloonPath, heartPath } from '../shared/shapes'
import { createDriftSystem, createSpawner } from '../shared/systems'

/**
 * BALLOONS: shaded balloons (round, heart, gold foil) float up with sway,
 * tilt and swinging strings. Letter Balloons turn the message itself into
 * foil letter balloons that bob on their strings.
 */

const SPRITE_W = 120
const SPRITE_H = 150

/** Pre-rendered balloon body: gradient shading, highlight, knot. */
function balloonSprite(cache, color, shape, foil = false) {
  return cache.get(`balloon:${shape}:${color}:${foil}`, SPRITE_W, SPRITE_H, (ctx, w, h) => {
    const path = shape === 'heart' ? heartPath() : balloonPath()
    ctx.setTransform(w * 0.92, 0, 0, w * 0.92, w / 2, h * 0.46)
    const g = ctx.createRadialGradient(-0.16, -0.22, 0.02, 0, 0, 0.62)
    g.addColorStop(0, lighten(color, foil ? 0.75 : 0.55))
    g.addColorStop(foil ? 0.35 : 0.45, color)
    g.addColorStop(1, darken(color, foil ? 0.45 : 0.35))
    ctx.fillStyle = g
    ctx.fill(path)
    // Glossy highlight.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)'
    ctx.beginPath()
    ctx.ellipse(-0.17, -0.22, 0.06, 0.12, -0.5, 0, TAU)
    ctx.fill()
    if (shape !== 'heart') {
      ctx.fillStyle = darken(color, 0.3)
      ctx.beginPath()
      ctx.moveTo(-0.05, 0.52)
      ctx.lineTo(0.05, 0.52)
      ctx.lineTo(0, 0.46)
      ctx.fill()
    }
  })
}

/**
 * @param {import('../core/celebrationScene').SceneEnv} env
 * @param {{ colors: string[], shapes?: Array<'round' | 'heart'>, foil?: boolean, rate: number,
 *   size: [number, number], capacity?: number, alpha?: number, layer?: 'back' | 'front', prefill?: number }} cfg
 */
function createBalloons(env, cfg) {
  const { frame, sprites } = env
  const shapes = cfg.shapes ?? ['round']
  const kinds = []
  for (const shape of shapes) for (const color of cfg.colors) kinds.push(balloonSprite(sprites, color, shape, cfg.foil))
  const pool = new ParticlePool(cfg.capacity ?? 40)
  const spawner = createSpawner()

  function spawn(x, y) {
    const p = pool.spawn()
    if (!p) return
    const rng = env.rng
    p.depth = between(rng, 0.55, 1)
    p.size = between(rng, cfg.size[0], cfg.size[1]) * p.depth
    p.a = x ?? between(rng, 0.05, 0.95) * frame.width
    p.x = p.a
    p.y = y ?? frame.height + p.size * 1.4
    p.vy = -between(rng, 110, 190) * (0.6 + 0.4 * p.depth)
    p.phase = rng() * TAU
    p.kind = Math.floor(rng() * kinds.length)
    p.age = 0
  }

  return {
    layer: cfg.layer ?? 'back',
    pool,
    reset() {
      pool.clear()
      spawner.reset()
      for (let i = 0; i < (cfg.prefill ?? 0); i++) spawn(undefined, between(env.rng, 0.3, 1.1) * frame.height)
    },
    update(dt, t) {
      const n = spawner.take(cfg.rate * env.timeline.energy(t), dt)
      for (let i = 0; i < n; i++) spawn()
      for (let i = pool.count - 1; i >= 0; i--) {
        const p = pool.items[i]
        p.age += dt
        p.y += p.vy * dt
        p.x = p.a + Math.sin(p.age * 0.9 + p.phase) * 26 * p.depth
        p.rot = Math.cos(p.age * 0.9 + p.phase) * 0.12
        if (p.y < -p.size * 3) pool.kill(i)
      }
    },
    draw(ctx, base) {
      // Strings first, all in one path.
      resetTransform(ctx, base)
      ctx.globalAlpha = 0.55 * (cfg.alpha ?? 1)
      ctx.strokeStyle = '#e8e4f5'
      ctx.lineWidth = 1.6
      ctx.beginPath()
      for (let i = 0; i < pool.count; i++) {
        const p = pool.items[i]
        const kx = p.x - Math.sin(p.rot) * p.size * 0.62
        const ky = p.y + p.size * 0.62
        const len = p.size * 1.7
        ctx.moveTo(kx, ky)
        ctx.quadraticCurveTo(kx + Math.sin(p.age * 2.1 + p.phase) * 22, ky + len * 0.5, kx + Math.sin(p.age * 1.4 + p.phase) * 12, ky + len)
      }
      ctx.stroke()
      for (let i = 0; i < pool.count; i++) {
        const p = pool.items[i]
        ctx.globalAlpha = (cfg.alpha ?? 1) * (0.7 + 0.3 * p.depth) * Math.min(1, p.age / 0.4)
        place(ctx, base, p.x, p.y, p.rot, p.size)
        drawSpriteCentered(ctx, kinds[p.kind], 1)
      }
      ctx.globalAlpha = 1
    },
    onEvent(type, at) {
      const count = type === 'climax' ? 9 : 5
      for (let i = 0; i < count; i++) spawn(at.x + between(env.rng, -320, 320), frame.height + between(env.rng, 40, 420))
    },
  }
}

/** Tumbling confetti (rectangles that flip as they fall). */
function createConfetti(env, colors, rate = 26) {
  return createDriftSystem(env, {
    layer: 'front',
    capacity: 220,
    rate,
    speed: [120, 230],
    size: [10, 18],
    sway: 30,
    swayFrequency: 0.6,
    spin: [1, 4],
    flutter: 1.6,
    depth: [0.6, 1],
    colors,
    draw(ctx) {
      ctx.fillRect(-0.5, -0.22, 1, 0.44)
    },
  })
}

/** Puffy foil letters: deep rim, bright face, glossy top. */
function foilLetterStyle(userStyle, color) {
  return createTextStyle({
    opacity: userStyle.opacity,
    layers: [
      // Thin rims: letters keep their normal spacing, so wide outlines would
      // merge neighbours and fill in Hindi conjuncts and matras.
      { type: 'shadow', color: 'rgba(0, 0, 0, 0.45)', blurEm: 0.1, offsetXEm: 0.02, offsetYEm: 0.07 },
      { type: 'stroke', paint: darken(color, 0.4), widthEm: 0.09 },
      { type: 'stroke', paint: mix(color, '#ffffff', 0.55), widthEm: 0.035 },
      { type: 'fill', paint: { type: 'linear-gradient', angle: 180, stops: [[0, lighten(color, 0.7)], [0.45, color], [1, darken(color, 0.25)]] } },
    ],
  })
}

/** Strings hanging from each letter balloon, swaying with it. */
function letterStrings() {
  return (ctx, base, piece, tf, t) => {
    const len = 210
    const kx = tf.x
    // Tie the string just below the letter's baseline (piece.cy is its vertical middle).
    const ky = tf.y + (piece.baseline - piece.cy + 14) * tf.scale
    ctx.setTransform(base.s, 0, 0, base.s, base.e, base.f)
    ctx.globalAlpha = 0.42 * tf.alpha
    ctx.strokeStyle = '#efeaff'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(kx, ky)
    ctx.quadraticCurveTo(kx + Math.sin(t * 2 + piece.r1 * TAU) * 18, ky + len * 0.5, kx + Math.sin(t * 1.3 + piece.r2 * TAU) * 10, ky + len)
    ctx.stroke()
  }
}

const BRIGHT = ['#ff4f6d', '#4fa3ff', '#ffd24f', '#58d68d', '#b07bff', '#ff8c42']
const PASTEL = ['#ffc8dd', '#bde0fe', '#cdb4db', '#caffbf', '#fdffb6', '#ffd6a5']
const GOLD = ['#f5c451', '#e7b13c', '#ffd98a']

export const balloons = {
  id: 'balloons',
  name: 'Balloons',
  styles: [
    {
      id: 'letter-balloons',
      name: 'Letter Balloons',
      effects: ['float-assemble', 'rise-up', 'fly-formation', 'pop-reveal'],
      text: { granularity: 'grapheme', idle: 'bob', style: foilLetterStyle, decorate: letterStrings },
      createSystems: (env) => [createBalloons(env, { colors: BRIGHT, rate: 0.9, size: [70, 110], prefill: 4, alpha: 0.85 })],
    },
    {
      id: 'round-balloons',
      name: 'Round Balloons',
      effects: ['rise-up', 'float-assemble', 'pop-reveal'],
      createSystems: (env) => [createBalloons(env, { colors: BRIGHT, rate: 2.6, size: [90, 150], prefill: 6 })],
    },
    {
      id: 'heart-balloons',
      name: 'Heart Balloons',
      effects: ['float-assemble', 'rise-up', 'pop-reveal'],
      createSystems: (env) => [createBalloons(env, { colors: ['#ff3d6e', '#ff7aa2', '#e11d48', '#ffb3c7'], shapes: ['heart'], rate: 2.4, size: [90, 150], prefill: 6 })],
    },
    {
      id: 'golden-balloons',
      name: 'Golden Balloons',
      effects: ['float-assemble', 'rise-up', 'fly-formation', 'pop-reveal'],
      createSystems: (env) => [
        createBalloons(env, { colors: GOLD, foil: true, rate: 2.2, size: [95, 150], prefill: 5 }),
        createConfetti(env, ['#f5c451', '#fff1c1', '#e3a03a', '#ffffff']),
      ],
    },
    {
      id: 'pastel-balloons',
      name: 'Pastel Balloons',
      effects: ['float-assemble', 'rise-up', 'fade-in'],
      createSystems: (env) => [createBalloons(env, { colors: PASTEL, shapes: ['round', 'heart'], rate: 2.2, size: [85, 140], prefill: 6, alpha: 0.92 })],
    },
    {
      id: 'rainbow-balloons',
      name: 'Rainbow Balloons',
      effects: ['rise-up', 'float-assemble', 'fly-formation', 'pop-reveal'],
      createSystems: (env) => [
        createBalloons(env, { colors: rainbow(7, 0.85, 0.58), rate: 3, size: [85, 145], prefill: 7 }),
        createConfetti(env, rainbow(6, 0.9, 0.65), 14),
      ],
    },
  ],
}

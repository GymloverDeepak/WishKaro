import { createRandom } from '@/utils/random'
import { colorWithAlpha, glowSprite, place, resetTransform } from '../shared/canvas'
import { darken, lighten } from '../shared/color'
import { between, clamp, easeInOutCubic, progress, TAU } from '../shared/math'
import { ParticlePool } from '../shared/pool'
import { sparklePath } from '../shared/shapes'
import { createDriftSystem, createTwinkleSystem } from '../shared/systems'

/**
 * CLOUDS: soft volumetric clouds in parallax layers drifting across the
 * frame; a front layer parts to reveal the message. Storm clouds add
 * lightning and rain, Fog Reveal thins a fog bank off the message.
 */

const CLOUD_W = 512
const CLOUD_H = 288

/**
 * A soft, fluffy cloud: many overlapping feathered puffs form one silhouette
 * (dense core, wispy edges), then a single vertical shading pass lights the
 * top and shadows the base, so it reads as one volume, not stacked balls.
 */
function cloudSprite(cache, tint, variant) {
  return cache.get(`cloud:${tint.top}:${tint.base}:${variant}`, CLOUD_W, CLOUD_H, (ctx, w, h) => {
    const rng = createRandom(1000 + variant)
    const puffs = 22 + variant * 4
    for (let i = 0; i < puffs; i++) {
      const u = rng()
      const hump = 1 - Math.abs(u - 0.5) * 1.5 // taller in the middle
      const r = h * between(rng, 0.16, 0.3) * (0.55 + 0.45 * hump)
      const x = w * (0.12 + 0.76 * u)
      const y = h * 0.66 - r * between(rng, 0, 0.9) * hump
      const g = ctx.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, 'rgba(255, 255, 255, 0.95)')
      g.addColorStop(0.55, 'rgba(255, 255, 255, 0.7)')
      g.addColorStop(1, 'rgba(255, 255, 255, 0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(x, y, r, 0, TAU)
      ctx.fill()
    }
    // Light from above: tint only where the cloud already is.
    const shade = ctx.createLinearGradient(0, h * 0.15, 0, h * 0.85)
    shade.addColorStop(0, tint.top)
    shade.addColorStop(0.55, tint.top)
    shade.addColorStop(1, tint.base)
    ctx.globalCompositeOperation = 'source-atop'
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, w, h)
  })
}

const tintFrom = (top, base) => ({ top, mid: colorWithAlpha(base, 0.85), base })

/**
 * @param {import('../core/celebrationScene').SceneEnv} env
 * @param {{ tint: object, count: number, layer: 'back' | 'front', depth: [number, number], speed: number,
 *   alpha: number, part?: boolean, size: [number, number] }} cfg
 *   `part`: start over the message and move aside during the reveal.
 */
function createCloudLayer(env, cfg) {
  const { frame, sprites, timeline } = env
  const variants = [0, 1, 2, 3].map((v) => cloudSprite(sprites, cfg.tint, v))
  const pool = new ParticlePool(cfg.count)

  return {
    layer: cfg.layer,
    pool,
    reset() {
      pool.clear()
      const rng = env.rng
      const c = env.text.center
      for (let i = 0; i < cfg.count; i++) {
        const p = pool.spawn()
        p.depth = between(rng, cfg.depth[0], cfg.depth[1])
        p.size = between(rng, cfg.size[0], cfg.size[1]) * p.depth
        p.kind = Math.floor(rng() * variants.length)
        p.vx = cfg.speed * p.depth * (rng() < 0.5 ? -1 : 1)
        if (cfg.part) {
          // Cover the message, then part left and right.
          p.a = c.x + between(rng, -260, 260)
          p.y = c.y + between(rng, -220, 220)
          p.b = p.a < c.x ? -1 : 1
        } else {
          p.a = between(rng, -0.2, 1.2) * frame.width
          p.y = between(rng, 0.03, 0.97) * frame.height
        }
        p.phase = rng() * TAU
      }
    },
    update(dt, t) {
      const part = cfg.part ? easeInOutCubic(progress(t, timeline.revealStart, timeline.revealEnd)) : 0
      const b = env.text.block
      const cx = b.x + b.width / 2
      const cy = b.y + b.height / 2
      for (let i = 0; i < pool.count; i++) {
        const p = pool.items[i]
        p.a += p.vx * dt
        const span = frame.width + p.size * 2
        if (p.a > frame.width + p.size) p.a -= span
        if (p.a < -p.size) p.a += span
        p.x = p.a + (cfg.part ? p.b * part * (frame.width * 0.75) : 0)
        p.alpha = cfg.alpha * (0.6 + 0.4 * p.depth) * (cfg.part ? 1 - part * 0.85 : 1)
        if (!cfg.part) {
          // Clouds drifting behind the message fade back so the text keeps its contrast.
          const nx = clamp(1 - (Math.abs(p.x - cx) - b.width / 2) / (p.size * 0.5), 0, 1)
          const ny = clamp(1 - (Math.abs(p.y - cy) - b.height / 2) / (p.size * 0.3), 0, 1)
          p.alpha *= 1 - 0.7 * nx * ny
        }
      }
    },
    draw(ctx, base, t) {
      const intro = Math.min(1, t / 0.8)
      for (let i = 0; i < pool.count; i++) {
        const p = pool.items[i]
        ctx.globalAlpha = p.alpha * intro
        place(ctx, base, p.x, p.y + Math.sin(t * 0.4 + p.phase) * 8, 0, p.size / CLOUD_W)
        ctx.drawImage(variants[p.kind], -CLOUD_W / 2, -CLOUD_H / 2)
      }
      ctx.globalAlpha = 1
    },
  }
}

/** Slowly rotating light rays behind the message. */
function createSunRays(env, color) {
  return {
    layer: 'back',
    reset() {},
    update() {},
    draw(ctx, base, t) {
      const c = env.text.center
      const k = env.timeline.energy(t)
      ctx.globalCompositeOperation = 'lighter'
      place(ctx, base, c.x, c.y, t * 0.08)
      for (let i = 0; i < 12; i++) {
        ctx.globalAlpha = 0.07 * k * (i % 2 ? 0.6 : 1)
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.arc(0, 0, 1300, (i * TAU) / 12, (i * TAU) / 12 + 0.16)
        ctx.closePath()
        ctx.fill()
      }
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    },
  }
}

const BOLT = 18 // points in the main bolt
const FORK = 9 // points in the side branch

/**
 * Lightning: a jagged bolt with a forked branch, the classic double flash
 * (strike, near-dark, re-strike, decay) and a soft glow lighting the sky
 * around it.
 */
function createLightning(env) {
  const { frame, sprites } = env
  const glow = glowSprite(sprites, '#bcd4ff', 64, 0.3)
  const bolt = new Float32Array(2 * BOLT)
  const fork = new Float32Array(2 * FORK)
  let next = 0
  let boltAge = 9

  function strike() {
    const rng = env.rng
    let x = between(rng, 0.15, 0.85) * frame.width
    let y = 0
    const endY = between(rng, 0.38, 0.62) * frame.height
    for (let i = 0; i < BOLT; i++) {
      bolt[i * 2] = x
      bolt[i * 2 + 1] = y
      x += between(rng, -60, 60)
      y += endY / (BOLT - 1)
    }
    // A branch splits off part-way down and heads away to one side.
    const from = 5 + Math.floor(rng() * 6)
    const side = rng() < 0.5 ? -1 : 1
    x = bolt[from * 2]
    y = bolt[from * 2 + 1]
    for (let i = 0; i < FORK; i++) {
      fork[i * 2] = x
      fork[i * 2 + 1] = y
      x += side * between(rng, 15, 55)
      y += between(rng, 18, 42)
    }
    boltAge = 0
  }

  // Double flash: bright, almost out, bright again, then decay.
  const intensity = (age) => (age < 0.06 ? 1 : age < 0.1 ? 0.15 : age < 0.16 ? 1 : Math.max(0, 1 - (age - 0.16) / 0.3))

  function strokeLine(ctx, points, count, scale) {
    for (const [width, alpha] of [[16, 0.22], [7, 0.55], [2.8, 1]]) {
      ctx.globalAlpha = alpha * scale
      ctx.lineWidth = width
      ctx.beginPath()
      for (let i = 0; i < count; i++) {
        if (i === 0) ctx.moveTo(points[0], points[1])
        else ctx.lineTo(points[i * 2], points[i * 2 + 1])
      }
      ctx.stroke()
    }
  }

  return {
    layer: 'back',
    reset() {
      next = env.timeline.at(0.1)
      boltAge = 9
    },
    update(dt, t) {
      boltAge += dt
      if (t >= next) {
        strike()
        next = t + between(env.rng, 0.9, 2.2) / Math.max(0.4, env.timeline.energy(t))
      }
    },
    draw(ctx, base) {
      const k = intensity(boltAge)
      if (k <= 0) return
      resetTransform(ctx, base)
      ctx.globalCompositeOperation = 'lighter'
      // The strike lights up the sky around it: a large soft glow that fades
      // to nothing, not a full-frame fill (which would become a painted
      // background in transparent exports).
      const size = frame.width * 1.6
      ctx.globalAlpha = 0.5 * k
      ctx.drawImage(glow, bolt[0] - size / 2, bolt[1] + frame.height * 0.2 - size / 2, size, size)
      ctx.strokeStyle = '#e3eeff'
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      strokeLine(ctx, bolt, BOLT, k)
      strokeLine(ctx, fork, FORK, k * 0.7)
      const end = (BOLT - 1) * 2
      ctx.globalAlpha = 0.85 * k
      ctx.drawImage(glow, bolt[end] - 70, bolt[end + 1] - 70, 140, 140)
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
    },
  }
}

function createRain(env) {
  return createDriftSystem(env, {
    layer: 'front',
    capacity: 260,
    rate: 160,
    speed: [1300, 1700],
    size: [26, 42],
    wind: -220,
    depth: [0.5, 1],
    colors: ['#a9c1e8'],
    alpha: 0.45,
    energyFollow: 0.3,
    draw(ctx) {
      ctx.fillRect(-0.02, -0.5, 0.04, 1)
    },
  })
}

const WHITE = tintFrom('#ffffff', '#c9d6ea')
const GOLDEN = tintFrom('#fff3d1', '#e9a23b')
const PINK = tintFrom('#fff0f7', '#d59ad9')
const STORM = tintFrom('#6f778c', '#1a1f2e')
const FOG = tintFrom('#eef1f8', '#b8c0d4')

const sparkle = (ctx, p, alpha) => {
  ctx.globalAlpha = alpha
  ctx.fill(sparklePath())
}

export const clouds = {
  id: 'clouds',
  name: 'Clouds',
  styles: [
    {
      id: 'white-fluffy-clouds',
      name: 'White Fluffy Clouds',
      effects: ['fade-in', 'float-assemble', 'zoom-reveal'],
      createSystems: (env) => [
        createCloudLayer(env, { tint: WHITE, count: 9, layer: 'back', depth: [0.5, 0.85], speed: 22, alpha: 0.8, size: [560, 960] }),
        createCloudLayer(env, { tint: WHITE, count: 7, layer: 'front', depth: [0.85, 1], speed: 30, alpha: 0.95, size: [640, 1000], part: true }),
      ],
    },
    {
      id: 'golden-clouds',
      name: 'Golden Clouds',
      effects: ['fade-in', 'float-assemble', 'rise-up'],
      createSystems: (env) => [
        createSunRays(env, '#ffd98a'),
        createCloudLayer(env, { tint: GOLDEN, count: 9, layer: 'back', depth: [0.5, 0.85], speed: 20, alpha: 0.85, size: [560, 960] }),
        createCloudLayer(env, { tint: GOLDEN, count: 7, layer: 'front', depth: [0.85, 1], speed: 26, alpha: 0.95, size: [640, 1000], part: true }),
      ],
    },
    {
      id: 'dreamy-pink-clouds',
      name: 'Dreamy Pink Clouds',
      effects: ['fade-in', 'float-assemble', 'zoom-reveal'],
      createSystems: (env) => [
        createCloudLayer(env, { tint: PINK, count: 9, layer: 'back', depth: [0.5, 0.85], speed: 18, alpha: 0.85, size: [560, 960] }),
        createCloudLayer(env, { tint: PINK, count: 7, layer: 'front', depth: [0.85, 1], speed: 24, alpha: 0.92, size: [640, 1000], part: true }),
        createTwinkleSystem(env, { capacity: 60, rate: 14, life: [0.8, 1.6], size: [14, 30], region: 'text', margin: 220, colors: ['#ffffff', '#ffd6f0'], draw: sparkle }),
      ],
    },
    {
      id: 'storm-clouds',
      name: 'Storm Clouds',
      effects: ['fade-in', 'explosion-reveal', 'zoom-reveal'],
      createSystems: (env) => [
        createLightning(env),
        createCloudLayer(env, { tint: STORM, count: 11, layer: 'back', depth: [0.55, 0.9], speed: 40, alpha: 0.9, size: [620, 1050] }),
        createCloudLayer(env, { tint: { ...STORM, top: lighten(STORM.top, 0.15), base: darken(STORM.base, 0.2) }, count: 6, layer: 'front', depth: [0.85, 1], speed: 55, alpha: 0.92, size: [700, 1100], part: true }),
        createRain(env),
      ],
    },
    {
      id: 'fog-reveal',
      name: 'Fog Reveal',
      effects: ['fade-in', 'zoom-reveal'],
      createSystems: (env) => [
        createCloudLayer(env, { tint: FOG, count: 9, layer: 'back', depth: [0.6, 0.9], speed: 14, alpha: 0.42, size: [1000, 1500] }),
        createCloudLayer(env, { tint: FOG, count: 14, layer: 'front', depth: [0.9, 1.1], speed: 18, alpha: 0.9, size: [1100, 1700], part: true }),
      ],
    },
  ],
}

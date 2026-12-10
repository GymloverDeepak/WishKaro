import { createRandom } from '@/utils/random'
import { glowSprite, place, resetTransform } from '../shared/canvas'
import { darken, lighten } from '../shared/color'
import { between, easeOutBack, easeOutCubic, progress, TAU } from '../shared/math'
import { ParticlePool } from '../shared/pool'
import { leafPath, leafVeinPath, looseLeafPetalPath, petalPath, pinePath, sparklePath } from '../shared/shapes'
import { createDriftSystem, createTwinkleSystem } from '../shared/systems'

/**
 * NATURE: growing, blooming flowers; tumbling leaves and rose petals;
 * layered forests with fireflies; a magical glowing garden.
 */

/**
 * Flowers that grow a stem from the ground, then open their petals.
 * @param {import('../core/celebrationScene').SceneEnv} env
 * @param {{ count: number, colors: string[], centers: string[], petals: [number, number],
 *   size: [number, number], stem: [number, number], layer?: 'back' | 'front', glow?: boolean }} cfg
 */
function createFlowers(env, cfg) {
  const { frame, timeline, sprites } = env
  const pool = new ParticlePool(cfg.count)
  const halo = cfg.glow ? glowSprite(sprites, '#fff6c9', 64, 0.25) : null
  const lighter = cfg.colors.map((c) => lighten(c, 0.45))
  const stems = cfg.colors.map(() => '#3f8f4a')

  return {
    layer: cfg.layer ?? 'back',
    pool,
    reset() {
      pool.clear()
      const rng = env.rng
      for (let i = 0; i < cfg.count; i++) {
        const f = pool.spawn()
        // Spread along the bottom edge, avoiding the very center below the message.
        const u = (i + 0.5) / cfg.count
        f.x = (u * 0.96 + 0.02) * frame.width + between(rng, -25, 25)
        f.y = frame.height + 10
        f.a = between(rng, cfg.stem[0], cfg.stem[1]) * (0.7 + 0.6 * Math.abs(u - 0.5)) // stem length
        f.b = between(rng, -90, 90) // bend
        f.size = between(rng, cfg.size[0], cfg.size[1])
        f.kind = Math.round(between(rng, cfg.petals[0], cfg.petals[1])) // petal count
        f.color = Math.floor(rng() * cfg.colors.length)
        f.c = Math.floor(rng() * cfg.centers.length)
        f.phase = rng() * TAU
        f.d = timeline.at(between(rng, 0.04, 0.45)) // start growing
      }
    },
    update() {},
    draw(ctx, base, t) {
      for (let i = 0; i < pool.count; i++) {
        const f = pool.items[i]
        const grow = easeOutCubic(progress(t, f.d, f.d + 0.9))
        if (grow <= 0) continue
        const sway = Math.sin(t * 1.1 + f.phase) * 0.045
        const x0 = f.x
        const y0 = f.y
        const cx = f.x + f.b
        const cy = f.y - f.a * 0.55
        const x2 = f.x + f.b * 0.4 + Math.sin(sway) * f.a
        const y2 = f.y - f.a
        // Partial quadratic Bézier (de Casteljau) so the stem grows.
        const qx = x0 + (cx - x0) * grow
        const qy = y0 + (cy - y0) * grow
        const hx = (1 - grow) ** 2 * x0 + 2 * (1 - grow) * grow * cx + grow * grow * x2
        const hy = (1 - grow) ** 2 * y0 + 2 * (1 - grow) * grow * cy + grow * grow * y2
        resetTransform(ctx, base)
        ctx.globalAlpha = 1
        ctx.strokeStyle = stems[f.color]
        ctx.lineWidth = 6
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(x0, y0)
        ctx.quadraticCurveTo(qx, qy, hx, hy)
        ctx.stroke()
        // A leaf on the stem.
        if (grow > 0.5) {
          place(ctx, base, qx, qy + 20, -0.9 + sway, f.size * 0.55 * (grow - 0.5) * 2)
          ctx.fillStyle = '#4caf50'
          ctx.fill(leafPath())
        }
        const bloom = easeOutBack(progress(t, f.d + 0.55, f.d + 1.45), 2)
        if (bloom <= 0) continue
        const s = f.size * bloom
        if (halo) {
          ctx.globalCompositeOperation = 'lighter'
          ctx.globalAlpha = 0.5
          place(ctx, base, hx, hy, 0, s * 2.6)
          ctx.drawImage(halo, -0.5, -0.5, 1, 1)
          ctx.globalCompositeOperation = 'source-over'
          ctx.globalAlpha = 1
        }
        for (let k = 0; k < f.kind; k++) {
          const angle = (k / f.kind) * TAU + sway * 4 + f.phase
          place(ctx, base, hx, hy, angle, s)
          ctx.fillStyle = cfg.colors[f.color]
          ctx.fill(petalPath())
          place(ctx, base, hx, hy, angle, s * 0.6)
          ctx.fillStyle = lighter[f.color]
          ctx.fill(petalPath())
        }
        place(ctx, base, hx, hy, 0, s)
        ctx.fillStyle = cfg.centers[f.c]
        ctx.beginPath()
        ctx.arc(0, 0, 0.17, 0, TAU)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    },
  }
}

/** Glowing fireflies wandering on smooth random paths. */
function createFireflies(env, { count = 26, color = '#d9ff7a', layer = 'front' } = {}) {
  const { frame, sprites } = env
  const pool = new ParticlePool(count)
  const glow = glowSprite(sprites, color, 64, 0.2)
  return {
    layer,
    pool,
    reset() {
      pool.clear()
      const rng = env.rng
      for (let i = 0; i < count; i++) {
        const p = pool.spawn()
        p.x = rng() * frame.width
        p.y = between(rng, 0.25, 0.98) * frame.height
        p.rot = rng() * TAU // heading
        p.phase = rng() * TAU
        p.size = between(rng, 26, 46)
      }
    },
    update(dt, t) {
      for (let i = 0; i < pool.count; i++) {
        const p = pool.items[i]
        p.rot += Math.sin(t * 0.7 + p.phase) * 1.6 * dt
        p.x += Math.cos(p.rot) * 40 * dt
        p.y += Math.sin(p.rot) * 30 * dt
        if (p.x < -40) p.x = frame.width + 40
        if (p.x > frame.width + 40) p.x = -40
        if (p.y < frame.height * 0.15 || p.y > frame.height) p.rot = -p.rot
      }
    },
    draw(ctx, base, t) {
      ctx.globalCompositeOperation = 'lighter'
      const fade = Math.min(1, t / 1.2)
      for (let i = 0; i < pool.count; i++) {
        const p = pool.items[i]
        ctx.globalAlpha = fade * (0.35 + 0.65 * Math.max(0, Math.sin(t * 2.2 + p.phase)))
        place(ctx, base, p.x, p.y, 0, p.size)
        ctx.drawImage(glow, -0.5, -0.5, 1, 1)
      }
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    },
  }
}

/**
 * Layered pine silhouettes rising from the bottom edge. Each row of trees is
 * pre-rendered once into a sprite, so a frame costs three image draws
 * instead of two dozen large polygon fills.
 */
function createForest(env) {
  const { frame, timeline, sprites } = env
  const rows = [
    { count: 9, height: [380, 560], color: '#173d2a', offset: 0 },
    { count: 8, height: [300, 440], color: '#1f5236', offset: 0.04 },
    { count: 7, height: [200, 320], color: '#2b6b44', offset: 0.08 },
  ]
  // Sprites are drawn at half the logical size and scaled up (silhouettes stay crisp enough).
  const k = 0.5
  const rowSprites = rows.map((row, r) => {
    const height = row.height[1] + 10
    return {
      height,
      image: sprites.get(`forest-row:${r}`, frame.width * k, height * k, (ctx) => {
        const rng = createRandom(77 + r) // fixed: the treeline doesn't change between replays
        ctx.fillStyle = row.color
        for (let i = 0; i < row.count; i++) {
          const h = between(rng, row.height[0], row.height[1])
          const x = ((i + 0.5) / row.count) * frame.width + between(rng, -40, 40)
          ctx.setTransform(h * 0.75 * k, 0, 0, h * k, x * k, height * k)
          ctx.fill(pinePath())
        }
      }),
    }
  })
  return {
    layer: 'back',
    reset() {},
    update() {},
    draw(ctx, base, t) {
      resetTransform(ctx, base)
      ctx.globalAlpha = 1
      rows.forEach((row, r) => {
        const rise = easeOutCubic(progress(t, timeline.at(row.offset), timeline.at(row.offset + 0.18)))
        if (rise <= 0) return
        const { image, height } = rowSprites[r]
        ctx.drawImage(image, 0, frame.height + 6 - height * rise, frame.width, height)
      })
    },
  }
}

function leafDrift(env, colors, { rate = 9, layer = 'front', capacity = 70 } = {}) {
  const veins = colors.map((c) => darken(c, 0.35))
  return createDriftSystem(env, {
    layer,
    capacity,
    rate,
    prefill: 8,
    speed: [70, 130],
    size: [50, 88],
    sway: 70,
    swayFrequency: 0.35,
    spin: [0.6, 2],
    flutter: 0.6,
    depth: [0.55, 1],
    colors,
    draw(ctx, p) {
      ctx.fill(leafPath())
      ctx.strokeStyle = veins[p.color]
      ctx.lineWidth = 0.035
      ctx.stroke(leafVeinPath())
    },
  })
}

function petalDrift(env, colors, rate = 11) {
  const edges = colors.map((c) => darken(c, 0.25))
  return createDriftSystem(env, {
    layer: 'front',
    capacity: 110,
    rate,
    prefill: 12,
    speed: [60, 120],
    size: [34, 56],
    sway: 60,
    swayFrequency: 0.45,
    spin: [0.8, 2.6],
    flutter: 0.9,
    depth: [0.5, 1],
    colors,
    draw(ctx, p) {
      ctx.fill(looseLeafPetalPath())
      ctx.strokeStyle = edges[p.color]
      ctx.lineWidth = 0.05
      ctx.stroke(looseLeafPetalPath())
    },
  })
}

const sparkle = (ctx, p, alpha) => {
  ctx.globalAlpha = alpha
  ctx.fill(sparklePath())
}

const AUTUMN = ['#e8743b', '#d94f2b', '#f2a541', '#b5651d', '#e0a526']
const GREEN = ['#4caf50', '#7cc36a', '#2e7d32', '#9ccc65']
const ROSE = ['#e11d48', '#f43f5e', '#be123c', '#fb7185']

export const nature = {
  id: 'nature',
  name: 'Nature',
  styles: [
    {
      id: 'flower-bloom',
      name: 'Flower Bloom',
      effects: ['pop-reveal', 'rise-up', 'spiral-formation', 'fade-in'],
      createSystems: (env) => [
        createFlowers(env, { count: 13, colors: ['#ff6fa3', '#ffb347', '#ff5f6d', '#c084fc', '#fde047'], centers: ['#fde68a', '#f59e0b'], petals: [5, 8], size: [70, 120], stem: [260, 520] }),
        petalDrift(env, ['#ffc2d9', '#ffe0b3'], 3),
      ],
    },
    {
      id: 'falling-leaves',
      name: 'Falling Leaves',
      effects: ['float-assemble', 'fly-formation', 'fade-in'],
      createSystems: (env) => [leafDrift(env, AUTUMN, { rate: 6, layer: 'back', capacity: 50 }), leafDrift(env, AUTUMN, { rate: 5 })],
    },
    {
      id: 'green-forest',
      name: 'Green Forest',
      effects: ['rise-up', 'fade-in', 'zoom-reveal'],
      createSystems: (env) => [createForest(env), createFireflies(env, { count: 22 }), leafDrift(env, GREEN, { rate: 4 })],
    },
    {
      id: 'rose-petals',
      name: 'Rose Petals',
      effects: ['float-assemble', 'spiral-formation', 'fly-formation', 'fade-in'],
      createSystems: (env) => [petalDrift(env, ROSE, 9), petalDrift(env, ['#fda4af', '#e11d48'], 5)],
    },
    {
      id: 'magical-garden',
      name: 'Magical Garden',
      effects: ['spiral-formation', 'pop-reveal', 'rise-up', 'fade-in'],
      createSystems: (env) => [
        createFlowers(env, { count: 12, colors: ['#a78bfa', '#67e8f9', '#f0abfc', '#fda4af'], centers: ['#fef08a'], petals: [6, 9], size: [70, 115], stem: [240, 500], glow: true }),
        createFireflies(env, { count: 30, color: '#f5d0fe' }),
        createTwinkleSystem(env, { capacity: 70, rate: 16, life: [0.7, 1.4], size: [14, 30], region: 'text', margin: 240, colors: ['#ffffff', '#e9d5ff', '#a5f3fc'], composite: 'lighter', draw: sparkle }),
      ],
    },
  ],
}

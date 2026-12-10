import { glowSprite, place, resetTransform } from '../shared/canvas'
import { hslToHex } from '../shared/color'
import { between, pick } from '../shared/math'
import { ParticlePool } from '../shared/pool'
import { createBurstSystem, createSpawner, drawStreaks } from '../shared/systems'

/**
 * FIREWORKS: rockets launch, climb with a spark trail and explode into
 * real particle bursts (sphere, ring, willow, heart patterns) with
 * gravity, drag, fading trails and crackle; sparklers emit live sparks.
 */

const FLASH_LIFE = 0.35

/**
 * @param {import('../core/celebrationScene').SceneEnv} env
 * @param {{
 *   palette: string[],
 *   patterns: Array<'sphere' | 'ring' | 'willow' | 'heart'>,
 *   perBurstColor?: 'single' | 'mixed',
 *   launchRate: number,
 *   sparks: number,
 *   speed: number,
 *   life: [number, number],
 *   crackle?: boolean,
 *   trail?: number,
 * }} cfg
 */
function createFireworks(env, cfg) {
  const { frame, sprites } = env
  const palette = cfg.palette
  const glows = palette.map((c) => glowSprite(sprites, c, 64, 0.2))
  const trail = cfg.trail ?? 0.045

  const sparks = createBurstSystem(env, {
    capacity: 1800,
    gravity: 140,
    drag: 1.25,
    composite: 'lighter',
    drawAll(ctx, pool) {
      drawStreaks(ctx, pool, palette, trail, sparkAlpha, 4.2)
      // Glowing heads only on fresh, bright sparks.
      for (let i = 0; i < pool.count; i++) {
        const p = pool.items[i]
        const life = p.age / p.life
        if (life > 0.4) continue
        ctx.globalAlpha = 1 - life * 2.2
        const g = p.size * 6.5
        ctx.drawImage(glows[p.color], p.x - g / 2, p.y - g / 2, g, g)
      }
    },
  })

  function sparkAlpha(p) {
    const life = p.age / p.life
    const a = 1 - life * life
    // Crackle: late in life, sparks flicker on and off.
    return cfg.crackle && life > 0.45 && Math.sin(p.age * 47 + p.phase) <= -0.2 ? a * 0.15 : a
  }

  // Rockets: climb from the bottom, then explode.
  const rockets = new ParticlePool(24)
  const flashes = new ParticlePool(24)
  const launcher = createSpawner()

  function launch(x, targetY) {
    const r = rockets.spawn()
    if (!r) return
    const rng = env.rng
    r.x = x ?? between(rng, 0.12, 0.88) * frame.width
    r.y = frame.height + 20
    r.a = targetY ?? between(rng, 0.08, 0.48) * frame.height // apex
    r.vy = -between(rng, 900, 1150)
    r.vx = between(rng, -60, 60)
    r.color = Math.floor(rng() * palette.length)
    r.age = 0
  }

  function explode(x, y, colorIndex, scale = 1) {
    const rng = env.rng
    const pattern = pick(rng, cfg.patterns)
    const colors = cfg.perBurstColor === 'mixed' ? palette.map((_, i) => i) : [colorIndex]
    const willow = pattern === 'willow'
    sparks.burst({
      x,
      y,
      count: Math.round(cfg.sparks * scale * (pattern === 'ring' ? 0.7 : 1)),
      speed: cfg.speed * scale * (pattern === 'heart' ? 1.15 : 1),
      life: willow ? [cfg.life[0] * 1.5, cfg.life[1] * 1.6] : cfg.life,
      size: willow ? [2.2, 3.4] : [2.6, 4.2],
      colors,
      pattern,
    })
    if (pattern === 'ring' && rng() < 0.6) {
      // Double ring: a smaller, differently colored inner ring.
      sparks.burst({ x, y, count: Math.round(cfg.sparks * 0.4 * scale), speed: cfg.speed * 0.55 * scale, life: cfg.life, size: [2.4, 3.6], colors: [(colorIndex + 2) % palette.length], pattern: 'ring' })
    }
    const f = flashes.spawn()
    if (f) {
      f.x = x
      f.y = y
      f.size = 260 * scale
      f.color = colorIndex
      f.age = 0
    }
  }

  const rocketSystem = {
    layer: 'back',
    pool: rockets,
    reset() {
      rockets.clear()
      flashes.clear()
      launcher.reset()
      // Opening volley: the show starts immediately, from both sides.
      const rng = env.rng
      for (const u of [0.2, 0.8, 0.5]) launch(u * frame.width + between(rng, -60, 60), between(rng, 0.1, 0.3) * frame.height)
    },
    update(dt, t) {
      const n = launcher.take(cfg.launchRate * (0.45 + 0.55 * env.timeline.energy(t)), dt)
      for (let i = 0; i < n; i++) launch()
      for (let i = rockets.count - 1; i >= 0; i--) {
        const r = rockets.items[i]
        r.age += dt
        r.px = r.x
        r.py = r.y
        r.vy += 260 * dt
        r.x += r.vx * dt
        r.y += r.vy * dt
        if (r.y <= r.a || r.vy >= -120) {
          explode(r.x, r.y, r.color)
          rockets.kill(i)
        }
      }
      for (let i = flashes.count - 1; i >= 0; i--) {
        const f = flashes.items[i]
        f.age += dt
        if (f.age >= FLASH_LIFE) flashes.kill(i)
      }
    },
    draw(ctx, base) {
      ctx.globalCompositeOperation = 'lighter'
      resetTransform(ctx, base)
      for (let i = 0; i < flashes.count; i++) {
        const f = flashes.items[i]
        const k = 1 - f.age / FLASH_LIFE
        ctx.globalAlpha = 0.55 * k * k
        const s = f.size * (0.6 + 0.4 * (1 - k))
        ctx.drawImage(glows[f.color], f.x - s / 2, f.y - s / 2, s, s)
      }
      for (let i = 0; i < rockets.count; i++) {
        const r = rockets.items[i]
        ctx.globalAlpha = 0.9
        ctx.strokeStyle = '#ffe9b0'
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.moveTo(r.x - r.vx * 0.06, r.y - r.vy * 0.06)
        ctx.lineTo(r.x, r.y)
        ctx.stroke()
        ctx.drawImage(glows[r.color], r.x - 14, r.y - 14, 28, 28)
      }
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    },
    onEvent(type, at) {
      const rng = env.rng
      if (type === 'reveal') {
        // A burst right behind the message as it appears.
        explode(at.x, at.y - 40, Math.floor(rng() * palette.length), 1.25)
      } else if (type === 'climax') {
        // Finale volley.
        for (let i = 0; i < 6; i++) launch(between(rng, 0.1, 0.9) * frame.width, between(rng, 0.1, 0.4) * frame.height)
      }
    },
  }

  return [rocketSystem, sparks]
}

/** Handheld-sparkler sparks streaming from points circling the message. */
function createSparklers(env, { palette }) {
  const { sprites } = env
  const glows = palette.map((c) => glowSprite(sprites, c, 48, 0.25))
  const sparks = createBurstSystem(env, {
    capacity: 1600,
    gravity: 260,
    drag: 2.6,
    composite: 'lighter',
    drawAll(ctx, pool) {
      drawStreaks(ctx, pool, palette, 0.035, (p) => 1 - p.age / p.life, 2.2)
      for (let i = 0; i < pool.count; i++) {
        const p = pool.items[i]
        if (p.kind !== 1) continue
        ctx.globalAlpha = 1 - p.age / p.life
        ctx.drawImage(glows[p.color], p.x - 9, p.y - 9, 18, 18)
      }
    },
  })
  const emitters = 3
  const heads = Array.from({ length: emitters }, () => ({ x: 0, y: 0 }))
  const glowHead = glowSprite(sprites, '#fff4c2', 96, 0.3)

  const emitterSystem = {
    layer: 'front',
    pool: sparks.pool,
    reset() {
      sparks.reset()
    },
    update(dt, t) {
      const b = env.text.block
      const cx = b.x + b.width / 2
      const cy = b.y + b.height / 2
      const rx = b.width / 2 + 110
      const ry = b.height / 2 + 120
      const energy = env.timeline.energy(t)
      for (let i = 0; i < emitters; i++) {
        // Emitters trace an ellipse around the message, out of phase.
        const a = t * 0.9 + (i * Math.PI * 2) / emitters
        heads[i].x = cx + Math.cos(a) * rx
        heads[i].y = cy + Math.sin(a) * ry
        const count = Math.round(between(env.rng, 6, 10) * energy)
        sparks.burst({ x: heads[i].x, y: heads[i].y, count, speed: 520, life: [0.18, 0.5], size: [1.6, 2.6], colors: [0, 1, 2], pattern: 'sphere', kind: env.rng() < 0.2 ? 1 : 0 })
      }
      sparks.update(dt, t)
    },
    draw(ctx, base, t) {
      sparks.draw(ctx, base, t)
      ctx.globalCompositeOperation = 'lighter'
      for (const h of heads) {
        place(ctx, base, h.x, h.y)
        ctx.globalAlpha = 0.9
        ctx.drawImage(glowHead, -40, -40, 80, 80)
      }
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    },
  }
  return [emitterSystem]
}

const GOLD = ['#ffd36e', '#f5b942', '#ffe9b0', '#e89b2d']
const CLASSIC = ['#ff4d4d', '#ffffff', '#4d8bff', '#ffd36e', '#4dff9a']

export const fireworks = {
  id: 'fireworks',
  name: 'Fireworks',
  styles: [
    {
      id: 'classic-fireworks',
      name: 'Classic Fireworks',
      effects: ['explosion-reveal', 'rise-up', 'pop-reveal', 'fade-in', 'zoom-reveal'],
      createSystems: (env) =>
        createFireworks(env, { palette: CLASSIC, patterns: ['sphere', 'sphere', 'ring'], launchRate: 2.6, sparks: 140, speed: 540, life: [1.2, 2] }),
    },
    {
      id: 'golden-fireworks',
      name: 'Golden Fireworks',
      effects: ['explosion-reveal', 'rise-up', 'fade-in', 'zoom-reveal'],
      createSystems: (env) =>
        createFireworks(env, { palette: GOLD, patterns: ['willow', 'willow', 'sphere'], perBurstColor: 'mixed', launchRate: 2.2, sparks: 150, speed: 480, life: [1.5, 2.4], crackle: true, trail: 0.07 }),
    },
    {
      id: 'colorful-fireworks',
      name: 'Colorful Fireworks',
      effects: ['explosion-reveal', 'rise-up', 'pop-reveal', 'spiral-formation'],
      createSystems: (env) =>
        createFireworks(env, {
          palette: Array.from({ length: 8 }, (_, i) => hslToHex(i / 8, 0.95, 0.62)),
          patterns: ['ring', 'sphere', 'ring'],
          perBurstColor: 'mixed',
          launchRate: 3,
          sparks: 130,
          speed: 540,
          life: [1.1, 1.8],
        }),
    },
    {
      id: 'heart-fireworks',
      name: 'Heart Fireworks',
      effects: ['explosion-reveal', 'pop-reveal', 'zoom-reveal', 'fade-in'],
      createSystems: (env) =>
        createFireworks(env, { palette: ['#ff4f8b', '#ff8fb8', '#ffffff', '#ff2e63'], patterns: ['heart', 'heart', 'sphere'], launchRate: 2.2, sparks: 150, speed: 470, life: [1.3, 2] }),
    },
    {
      id: 'sparkler-fireworks',
      name: 'Sparkler Fireworks',
      effects: ['spiral-formation', 'rise-up', 'fade-in'],
      createSystems: (env) => [
        ...createSparklers(env, { palette: ['#fff4c2', '#ffd36e', '#ffffff'] }),
        ...createFireworks(env, { palette: GOLD, patterns: ['sphere'], perBurstColor: 'mixed', launchRate: 1.2, sparks: 90, speed: 420, life: [1, 1.6], crackle: true }),
      ],
    },
  ],
}

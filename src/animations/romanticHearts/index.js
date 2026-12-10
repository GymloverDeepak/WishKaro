import { glowSprite, place, resetTransform } from '../shared/canvas'
import { darken, lighten } from '../shared/color'
import { between, easeInOutCubic, easeOutBack, heartPoint, lerp, progress, TAU } from '../shared/math'
import { heartAroundText } from '../shared/layout'
import { ParticlePool } from '../shared/pool'
import { heartPath, looseLeafPetalPath, petalPath } from '../shared/shapes'
import { createBurstSystem, createDriftSystem } from '../shared/systems'

/**
 * ROMANTIC HEARTS: rising shaded hearts, heart-shaped explosions, roses
 * with petals, and love particles that form a beating heart around the message.
 */

const PINKS = ['#ff3d6e', '#ff7aa2', '#e11d48', '#ffb3c7', '#ff5c8a']

/** Heart with a soft highlight (two fills, no gradients per frame). */
function drawHeart(ctx, highlight) {
  ctx.fill(heartPath())
  ctx.fillStyle = highlight
  ctx.globalAlpha *= 0.55
  ctx.beginPath()
  ctx.ellipse(-0.2, -0.22, 0.09, 0.05, -0.6, 0, TAU)
  ctx.fill()
}

function floatingHearts(env, { rate = 9, layer = 'back', size = [40, 90], capacity = 80 } = {}) {
  return createDriftSystem(env, {
    layer,
    capacity,
    rate,
    prefill: 10,
    direction: 'up',
    speed: [90, 170],
    size,
    sway: 40,
    swayFrequency: 0.5,
    spin: [0, 0.5],
    depth: [0.45, 1],
    colors: PINKS,
    alpha: 0.9,
    draw(ctx) {
      drawHeart(ctx, '#ffffff')
    },
  })
}

function heartBursts(env, { auto = 0.7 } = {}) {
  const glow = glowSprite(env.sprites, '#ff7aa2', 64, 0.25)
  const bursts = createBurstSystem(env, {
    capacity: 700,
    gravity: 60,
    drag: 1.6,
    draw(ctx, p, base) {
      const life = p.age / p.life
      const a = 1 - life * life
      if (p.kind === 1) {
        // Glow dot sparks.
        ctx.globalCompositeOperation = 'lighter'
        ctx.globalAlpha = a
        ctx.drawImage(glow, p.x - p.size, p.y - p.size, p.size * 2, p.size * 2)
        ctx.globalCompositeOperation = 'source-over'
        return
      }
      ctx.globalAlpha = a
      place(ctx, base, p.x, p.y, p.rot * 0.2, p.size)
      ctx.fillStyle = PINKS[p.color]
      drawHeart(ctx, '#ffffff')
      ctx.setTransform(base.s, 0, 0, base.s, base.e, base.f)
    },
  })
  let next = 0
  const fire = (x, y, scale) => {
    bursts.burst({ x, y, count: Math.round(60 * scale), speed: 420 * scale, life: [1.2, 2.2], size: [22, 46], colors: [0, 1, 2, 3, 4], pattern: 'heart' })
    bursts.burst({ x, y, count: Math.round(40 * scale), speed: 520 * scale, life: [0.6, 1.2], size: [10, 22], colors: [0], pattern: 'sphere', kind: 1 })
  }
  return {
    layer: 'front',
    pool: bursts.pool,
    reset() {
      bursts.reset()
      next = env.timeline.at(0.08)
    },
    update(dt, t) {
      if (auto && t >= next) {
        const rng = env.rng
        fire(between(rng, 0.2, 0.8) * env.frame.width, between(rng, 0.15, 0.85) * env.frame.height, 0.6)
        next = t + between(rng, 1.1, 2) / auto / Math.max(0.4, env.timeline.energy(t))
      }
      bursts.update(dt, t)
    },
    draw: (ctx, base, t) => bursts.draw(ctx, base, t),
    onEvent(type, at) {
      fire(at.x, at.y, type === 'climax' ? 1.6 : 1.3)
    },
  }
}

/** Roses that open in the corners: layered spiral of petals. */
function createRoses(env) {
  const { frame, timeline } = env
  const spots = [
    [0.12, 0.1, 1],
    [0.88, 0.12, 0.85],
    [0.1, 0.9, 0.9],
    [0.9, 0.88, 1.1],
    [0.5, 0.94, 0.7],
  ]
  const outer = '#be123c'
  const inner = lighten(outer, 0.25)
  const deep = darken(outer, 0.35)
  return {
    layer: 'back',
    reset() {},
    update() {},
    draw(ctx, base, t) {
      spots.forEach(([u, v, scale], i) => {
        const open = easeOutBack(progress(t, timeline.at(0.05 + i * 0.06), timeline.at(0.3 + i * 0.06)), 1.4)
        if (open <= 0) return
        const x = u * frame.width
        const y = v * frame.height
        const size = 170 * scale
        ctx.globalAlpha = 1
        // Leaves.
        for (const a of [2.2, 4.0]) {
          place(ctx, base, x, y, a, size * 0.9 * open)
          ctx.fillStyle = '#2f7d4a'
          ctx.fill(petalPath())
        }
        // Petals spiral inward, darker at the heart of the rose.
        for (let k = 0; k < 16; k++) {
          const ring = k / 16
          const s = size * (1 - ring * 0.72) * open
          place(ctx, base, x, y, k * 2.4 + t * 0.05, s)
          ctx.fillStyle = k < 6 ? outer : k < 12 ? inner : deep
          ctx.fill(petalPath())
        }
      })
    },
  }
}

function roseDrift(env) {
  return createDriftSystem(env, {
    layer: 'front',
    capacity: 70,
    rate: 7,
    prefill: 8,
    speed: [70, 120],
    size: [32, 52],
    sway: 55,
    swayFrequency: 0.45,
    spin: [0.8, 2.4],
    flutter: 0.9,
    depth: [0.5, 1],
    colors: ['#e11d48', '#be123c', '#fb7185'],
    draw(ctx) {
      ctx.fill(looseLeafPetalPath())
    },
  })
}

/** Glowing particles that swarm in and settle on a beating heart outline around the message. */
function loveParticles(env, { count = 240 } = {}) {
  const { frame, timeline, sprites } = env
  const pool = new ParticlePool(count)
  const glows = ['#ff5c8a', '#ffb3c7', '#ffffff'].map((c) => glowSprite(sprites, c, 32, 0.3))
  const point = { x: 0, y: 0 }

  return {
    layer: 'back',
    pool,
    reset() {
      pool.clear()
      const rng = env.rng
      for (let i = 0; i < count; i++) {
        const p = pool.spawn()
        p.x = rng() * frame.width
        p.y = rng() * frame.height
        p.a = (i / count) * TAU // position on the heart curve
        p.b = between(rng, -16, 16) // thickness offset
        p.size = between(rng, 12, 26)
        p.color = Math.floor(rng() * glows.length)
        p.phase = rng() * TAU
        p.vx = between(rng, -40, 40)
        p.vy = between(rng, -40, 40)
      }
    },
    update(dt, t) {
      // Frames the message: inside the frame, notch above the first line.
      const heart = heartAroundText(env.text.block, frame, { swell: 1.06, thickness: 16 })
      const form = easeInOutCubic(progress(t, timeline.at(0.12), timeline.revealEnd))
      const beat = 1 + 0.06 * Math.max(0, Math.sin(t * 6.5)) * (t > timeline.climaxStart ? 1 : 0.3)
      for (let i = 0; i < pool.count; i++) {
        const p = pool.items[i]
        p.x += p.vx * dt
        p.y += p.vy * dt
        if (p.x < 0 || p.x > frame.width) p.vx = -p.vx
        if (p.y < 0 || p.y > frame.height) p.vy = -p.vy
        p.a += dt * 0.15
        heartPoint(p.a, point)
        const hx = heart.cx + point.x * (heart.radius + p.b) * beat
        const hy = heart.cy + point.y * (heart.radius + p.b) * beat
        p.px = lerp(p.x, hx, form)
        p.py = lerp(p.y, hy, form)
      }
    },
    draw(ctx, base, t) {
      resetTransform(ctx, base)
      ctx.globalCompositeOperation = 'lighter'
      for (let i = 0; i < pool.count; i++) {
        const p = pool.items[i]
        ctx.globalAlpha = (0.55 + 0.45 * Math.sin(t * 4 + p.phase)) * Math.min(1, t / 0.6)
        ctx.drawImage(glows[p.color], p.px - p.size / 2, p.py - p.size / 2, p.size, p.size)
      }
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    },
  }
}

export const romanticHearts = {
  id: 'romantic-hearts',
  name: 'Romantic Hearts',
  styles: [
    {
      id: 'floating-hearts',
      name: 'Floating Hearts',
      effects: ['float-assemble', 'rise-up', 'fly-formation', 'fade-in'],
      text: { idle: 'pulse' },
      createSystems: (env) => [floatingHearts(env), floatingHearts(env, { rate: 4, layer: 'front', size: [24, 50], capacity: 40 })],
    },
    {
      id: 'heart-explosion',
      name: 'Heart Explosion',
      effects: ['explosion-reveal', 'pop-reveal', 'zoom-reveal'],
      text: { idle: 'pulse' },
      createSystems: (env) => [floatingHearts(env, { rate: 4, size: [30, 60], capacity: 40 }), heartBursts(env)],
    },
    {
      id: 'rose-hearts',
      name: 'Rose Hearts',
      effects: ['float-assemble', 'rise-up', 'spiral-formation', 'fade-in'],
      createSystems: (env) => [createRoses(env), floatingHearts(env, { rate: 5, size: [30, 70], capacity: 50 }), roseDrift(env)],
    },
    {
      id: 'love-particles',
      name: 'Love Particles',
      effects: ['float-assemble', 'spiral-formation', 'explosion-reveal', 'fade-in'],
      text: { idle: 'pulse' },
      createSystems: (env) => [loveParticles(env), floatingHearts(env, { rate: 3, layer: 'front', size: [20, 40], capacity: 30 })],
    },
  ],
}

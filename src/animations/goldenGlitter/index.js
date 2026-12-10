import { glowSprite, place, resetTransform } from '../shared/canvas'
import { between, easeInOutCubic, lerp, progress, TAU } from '../shared/math'
import { ParticlePool } from '../shared/pool'
import { diamondPath, sparklePath, starPath } from '../shared/shapes'
import { createBurstSystem, createTwinkleSystem } from '../shared/systems'

/**
 * GOLDEN GLITTER: drifting gold dust that gathers around the message,
 * diamond glints with lens flares, a shimmer sweep across the text and
 * exploding, tumbling glitter confetti.
 */

const GOLDS = ['#ffd36e', '#f5c451', '#fff1c1', '#e3a03a']

/** Dust motes: scattered at first, gathering into a halo around the message. */
function createGoldDust(env, { count = 420 } = {}) {
  const { frame, timeline, sprites } = env
  const pool = new ParticlePool(count)
  const glows = GOLDS.map((c) => glowSprite(sprites, c, 32, 0.25))

  return {
    layer: 'front',
    pool,
    reset() {
      pool.clear()
      const rng = env.rng
      const b = env.text.block
      for (let i = 0; i < count; i++) {
        const p = pool.spawn()
        p.x = rng() * frame.width
        p.y = rng() * frame.height
        // Home: a random point on an ellipse around the message.
        const a = rng() * TAU
        const r = 0.75 + 0.5 * Math.sqrt(rng())
        p.a = b.x + b.width / 2 + Math.cos(a) * (b.width / 2 + 90) * r
        p.b = b.y + b.height / 2 + Math.sin(a) * (b.height / 2 + 110) * r
        p.c = a
        p.size = between(rng, 6, 16)
        p.phase = rng() * TAU
        p.color = Math.floor(rng() * GOLDS.length)
        p.vx = between(rng, -12, 12)
        p.vy = between(rng, -20, -4)
      }
    },
    update(dt, t) {
      const gather = easeInOutCubic(progress(t, timeline.at(0.1), timeline.revealEnd))
      for (let i = 0; i < pool.count; i++) {
        const p = pool.items[i]
        p.x += p.vx * dt
        p.y += p.vy * dt
        if (p.y < -10) p.y = frame.height + 10
        p.c += dt * 0.25 // slow orbit of the home point
        const hx = p.a + Math.cos(p.c) * 26
        const hy = p.b + Math.sin(p.c) * 18
        p.d = gather
        p.px = lerp(p.x, hx, gather)
        p.py = lerp(p.y, hy, gather)
      }
    },
    draw(ctx, base, t) {
      ctx.globalCompositeOperation = 'lighter'
      resetTransform(ctx, base)
      for (let i = 0; i < pool.count; i++) {
        const p = pool.items[i]
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 3 + p.phase))
        ctx.globalAlpha = tw * Math.min(1, t / 0.6)
        const s = p.size * (0.7 + 0.5 * tw)
        ctx.drawImage(glows[p.color], p.px - s / 2, p.py - s / 2, s, s)
      }
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    },
  }
}

/** Diamond glints: four-point star, lens-flare cross and a soft halo. */
function createDiamonds(env, { region = 'text', rate = 18, capacity = 70 } = {}) {
  const halo = glowSprite(env.sprites, '#e6f2ff', 64, 0.15)
  const rainbowTint = ['#ffffff', '#e0f2ff', '#fff1c1', '#ffe4f3']
  return createTwinkleSystem(env, {
    capacity,
    rate,
    life: [0.6, 1.3],
    size: [26, 58],
    region,
    margin: 260,
    colors: rainbowTint,
    composite: 'lighter',
    draw(ctx, p, alpha) {
      ctx.globalAlpha = alpha * 0.6
      ctx.drawImage(halo, -1, -1, 2, 2)
      ctx.globalAlpha = alpha
      ctx.fillRect(-1.1, -0.012, 2.2, 0.024) // flare cross
      ctx.fillRect(-0.012, -1.1, 0.024, 2.2)
      ctx.fill(sparklePath())
      ctx.fillStyle = '#ffffff'
      ctx.globalAlpha = alpha * 0.8
      ctx.fill(diamondPath())
    },
  })
}

/** Glitter confetti: squares, stars and dots that tumble and catch the light. */
function createGlitterBursts(env, { auto = 0.9 } = {}) {
  const colors = ['#ffd36e', '#f5c451', '#ffffff', '#d7dde8', '#e3a03a']
  const bursts = createBurstSystem(env, {
    capacity: 900,
    gravity: 230,
    drag: 1.5,
    draw(ctx, p, base) {
      const life = p.age / p.life
      const flip = Math.cos(p.age * 9 + p.phase) // tumbling: catches light when face-on
      ctx.globalAlpha = (1 - life * life) * (0.45 + 0.55 * Math.abs(flip))
      place(ctx, base, p.x, p.y, p.rot, p.size, p.size * Math.max(0.12, Math.abs(flip)))
      ctx.fillStyle = colors[p.color]
      if (p.kind === 0) ctx.fillRect(-0.5, -0.5, 1, 1)
      else if (p.kind === 1) ctx.fill(starPath(5, 0.5))
      else {
        ctx.beginPath()
        ctx.arc(0, 0, 0.5, 0, TAU)
        ctx.fill()
      }
    },
  })
  let next = 0
  const fire = (x, y, count, speed) => {
    for (let kind = 0; kind < 3; kind++) {
      bursts.burst({ x, y, count: Math.round(count / 3), speed, life: [1.4, 2.6], size: [9, 18], colors: [0, 1, 2, 3, 4], pattern: 'sphere', kind })
    }
  }
  return {
    layer: 'front',
    pool: bursts.pool,
    reset() {
      bursts.reset()
      next = env.timeline.at(0.06)
    },
    update(dt, t) {
      if (auto && t >= next) {
        const rng = env.rng
        fire(between(rng, 0.15, 0.85) * env.frame.width, between(rng, 0.2, 0.8) * env.frame.height, 90, 520)
        next = t + between(rng, 1, 1.8) / auto / Math.max(0.4, env.timeline.energy(t))
      }
      bursts.update(dt, t)
    },
    draw: (ctx, base, t) => bursts.draw(ctx, base, t),
    onEvent(type, at) {
      fire(at.x, at.y, type === 'climax' ? 300 : 240, type === 'climax' ? 900 : 780)
    },
  }
}

/** A diagonal band of light sweeping across the text (applied to the text pixels only). */
function shimmerPost(layerCtx, base, t, env) {
  const b = env.text.block
  const period = 2.2
  const u = (t % period) / period
  const x = lerp(b.x - 400, b.x + b.width + 400, u)
  const g = layerCtx.createLinearGradient(x - 160, b.y, x + 160, b.y + b.height * 0.4)
  g.addColorStop(0, 'rgba(255, 255, 255, 0)')
  g.addColorStop(0.5, 'rgba(255, 255, 255, 0.85)')
  g.addColorStop(1, 'rgba(255, 255, 255, 0)')
  layerCtx.globalCompositeOperation = 'source-atop'
  layerCtx.fillStyle = g
  layerCtx.fillRect(b.x - 200, b.y - 200, b.width + 400, b.height + 400)
  layerCtx.globalCompositeOperation = 'source-over'
}

export const goldenGlitter = {
  id: 'golden-glitter',
  name: 'Golden Glitter',
  styles: [
    {
      id: 'gold-dust',
      name: 'Gold Dust',
      effects: ['float-assemble', 'spiral-formation', 'fade-in', 'explosion-reveal'],
      createSystems: (env) => [createGoldDust(env), createDiamonds(env, { rate: 6, capacity: 30 })],
    },
    {
      id: 'diamond-sparkles',
      name: 'Diamond Sparkles',
      effects: ['pop-reveal', 'fade-in', 'zoom-reveal', 'explosion-reveal'],
      createSystems: (env) => [createDiamonds(env, { region: 'frame', rate: 14, capacity: 60 }), createDiamonds(env, { region: 'text', rate: 22, capacity: 70 })],
    },
    {
      id: 'shimmer-reveal',
      name: 'Shimmer Reveal',
      effects: ['fade-in', 'zoom-reveal'],
      text: { post: shimmerPost },
      createSystems: (env) => [createGoldDust(env, { count: 220 }), createDiamonds(env, { rate: 8, capacity: 30 })],
    },
    {
      id: 'glitter-explosion',
      name: 'Glitter Explosion',
      effects: ['explosion-reveal', 'spiral-formation', 'pop-reveal'],
      createSystems: (env) => [createGlitterBursts(env), createDiamonds(env, { rate: 10, capacity: 40 })],
    },
  ],
}

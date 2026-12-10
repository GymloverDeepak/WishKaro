import { place } from './canvas'
import { between, heartPoint, TAU } from './math'
import { ParticlePool } from './pool'

/**
 * Reusable particle systems. Category styles configure these with their
 * own shapes, colors and numbers. All share the ParticleSystem interface
 * (see core/celebrationScene) and allocate nothing per frame.
 *
 * Particle drawers receive the transform already set at the particle's
 * position/rotation/size, so they draw a unit-size shape at the origin.
 */

const scratch = { x: 0, y: 0 }

/** Turns a rate (per second) into whole spawns per frame, carrying fractions. */
export function createSpawner() {
  let carry = 0
  return {
    take(ratePerSecond, dt) {
      carry += ratePerSecond * dt
      const n = Math.floor(carry)
      carry -= n
      return n
    },
    reset() {
      carry = 0
    },
  }
}

/**
 * Objects drifting across the frame: falling (leaves, petals, dust) or
 * rising (balloons, hearts, bubbles), with sway, spin and an optional
 * 3D "flutter" flip.
 *
 * @param {import('../core/celebrationScene').SceneEnv} env
 * @param {{
 *   layer?: 'back' | 'front',
 *   capacity: number,
 *   rate: number,                 // spawns per second at full energy
 *   direction?: 'down' | 'up',
 *   speed: [number, number],      // px/s
 *   size: [number, number],       // px
 *   sway?: number, swayFrequency?: number,
 *   spin?: [number, number],      // rad/s
 *   flutter?: number,             // flip frequency (Hz), 0 = none
 *   wind?: number,                // px/s sideways drift
 *   depth?: [number, number],     // scales size, speed and alpha for parallax
 *   prefill?: number,             // particles already on screen at t = 0
 *   colors: string[],
 *   alpha?: number,
 *   energyFollow?: number,        // 0 = constant rate, 1 = rate follows timeline energy
 *   draw: (ctx: CanvasRenderingContext2D, p: object) => void,
 * }} o
 */
export function createDriftSystem(env, o) {
  const pool = new ParticlePool(o.capacity)
  const spawner = createSpawner()
  const { frame } = env
  const down = (o.direction ?? 'down') === 'down'
  const [d0, d1] = o.depth ?? [1, 1]
  const follow = o.energyFollow ?? 1

  function spawn(anywhere) {
    const p = pool.spawn()
    if (!p) return
    const rng = env.rng
    p.depth = between(rng, d0, d1)
    p.size = between(rng, o.size[0], o.size[1]) * p.depth
    p.x = between(rng, -0.05, 1.05) * frame.width
    // New particles start at a random distance outside the frame so they
    // trickle in, instead of lining up along the edge when spawning fast.
    const outside = p.size * 1.5 + between(rng, 0, 260)
    p.y = anywhere ? between(rng, 0, frame.height) : down ? -outside : frame.height + outside
    p.vy = between(rng, o.speed[0], o.speed[1]) * p.depth * (down ? 1 : -1)
    p.vx = (o.wind ?? 0) * p.depth
    p.rot = between(rng, 0, TAU)
    p.vrot = o.spin ? between(rng, o.spin[0], o.spin[1]) * (rng() < 0.5 ? -1 : 1) : 0
    p.phase = between(rng, 0, TAU)
    p.color = Math.floor(rng() * o.colors.length)
    p.alpha = (o.alpha ?? 1) * (0.55 + 0.45 * p.depth)
    p.a = p.x // sway center
    p.age = 0
  }

  const system = {
    layer: o.layer ?? 'back',
    pool,
    reset() {
      pool.clear()
      spawner.reset()
      for (let i = 0; i < (o.prefill ?? 0); i++) spawn(true)
    },
    update(dt, t) {
      const energy = env.timeline.energy(t)
      const n = spawner.take(o.rate * (1 - follow + follow * energy), dt)
      for (let i = 0; i < n; i++) spawn(false)
      const sway = o.sway ?? 0
      const swayF = o.swayFrequency ?? 0.8
      for (let i = pool.count - 1; i >= 0; i--) {
        const p = pool.items[i]
        p.age += dt
        p.a += p.vx * dt
        p.x = p.a + Math.sin(p.age * swayF * TAU + p.phase) * sway * p.depth
        p.y += p.vy * dt
        p.rot += p.vrot * dt
        if ((down && p.y > frame.height + p.size * 2) || (!down && p.y < -p.size * 3)) pool.kill(i)
      }
    },
    draw(ctx, base) {
      const flutter = o.flutter ?? 0
      for (let i = 0; i < pool.count; i++) {
        const p = pool.items[i]
        const fadeIn = p.age < 0.4 ? p.age / 0.4 : 1
        ctx.globalAlpha = p.alpha * fadeIn
        const flip = flutter ? Math.cos(p.age * flutter * TAU + p.phase) : 1
        place(ctx, base, p.x, p.y, p.rot, p.size * (Math.abs(flip) < 0.08 ? 0.08 : flip), p.size)
        ctx.fillStyle = o.colors[p.color]
        o.draw(ctx, p)
      }
      ctx.globalAlpha = 1
    },
  }
  system.reset()
  return system
}

/**
 * Burst particles: fireworks sparks, heart explosions, confetti.
 * Call `burst(...)` to emit; particles then fly with gravity and drag.
 *
 * @param {import('../core/celebrationScene').SceneEnv} env
 * @param {{
 *   layer?: 'back' | 'front',
 *   capacity: number,
 *   gravity?: number, drag?: number,
 *   composite?: GlobalCompositeOperation,
 *   draw: (ctx: CanvasRenderingContext2D, p: object, base: object) => void, // positions itself
 * }} o
 */
export function createBurstSystem(env, o) {
  const pool = new ParticlePool(o.capacity)
  const gravity = o.gravity ?? 120
  const drag = o.drag ?? 1.2

  return {
    layer: o.layer ?? 'back',
    pool,
    reset() {
      pool.clear()
    },
    /**
     * @param {{ x: number, y: number, count: number, speed: number, life: [number, number],
     *   size: [number, number], colors: number[] | number, pattern?: 'sphere' | 'ring' | 'heart' | 'willow' | 'fountain',
     *   kind?: number, spread?: number }} b
     */
    burst(b) {
      const rng = env.rng
      const pattern = b.pattern ?? 'sphere'
      for (let i = 0; i < b.count; i++) {
        const p = pool.spawn()
        if (!p) return
        const angle = pattern === 'fountain' ? -Math.PI / 2 + (rng() - 0.5) * (b.spread ?? 0.6) : (i / b.count) * TAU + rng() * 0.2
        let speed = b.speed
        let vx
        let vy
        if (pattern === 'heart') {
          heartPoint((i / b.count) * TAU, scratch)
          vx = scratch.x * speed
          vy = scratch.y * speed
        } else {
          if (pattern === 'sphere' || pattern === 'willow') speed *= 0.35 + 0.65 * Math.sqrt(rng())
          else if (pattern === 'fountain') speed *= 0.6 + 0.4 * rng()
          else speed *= 0.95 + 0.1 * rng() // ring
          vx = Math.cos(angle) * speed
          vy = Math.sin(angle) * speed
        }
        p.x = p.px = b.x
        p.y = p.py = b.y
        p.vx = vx
        p.vy = vy
        p.life = between(rng, b.life[0], b.life[1])
        p.age = 0
        p.size = between(rng, b.size[0], b.size[1])
        p.color = Array.isArray(b.colors) ? b.colors[Math.floor(rng() * b.colors.length)] : b.colors
        p.kind = b.kind ?? 0
        p.rot = rng() * TAU
        p.vrot = (rng() - 0.5) * 12
        p.phase = rng() * TAU
        p.d = pattern === 'willow' ? 1 : 0
      }
    },
    update(dt) {
      for (let i = pool.count - 1; i >= 0; i--) {
        const p = pool.items[i]
        p.age += dt
        if (p.age >= p.life) {
          pool.kill(i)
          continue
        }
        p.px = p.x
        p.py = p.y
        const k = Math.exp(-(p.d ? drag * 1.8 : drag) * dt)
        p.vx *= k
        p.vy = p.vy * k + gravity * (p.d ? 0.55 : 1) * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.rot += p.vrot * dt
      }
    },
    draw(ctx, base, t) {
      if (o.composite) ctx.globalCompositeOperation = o.composite
      // Frame coordinates by default; drawers that rotate/scale call place() themselves.
      ctx.setTransform(base.s, 0, 0, base.s, base.e, base.f)
      if (o.drawAll) o.drawAll(ctx, pool, base, t)
      else for (let i = 0; i < pool.count; i++) o.draw(ctx, pool.items[i], base, t)
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
    },
  }
}

const STREAK_LEVELS = 4

/**
 * Draw motion streaks for many particles with few canvas calls: particles
 * are grouped by color and (quantized) brightness, and each group is one
 * path stroked once, instead of one stroke per particle.
 *
 * @param {CanvasRenderingContext2D} ctx frame-coordinate transform already set
 * @param {ParticlePool} pool
 * @param {string[]} colors indexed by particle.color
 * @param {number} trail streak length in seconds of velocity
 * @param {(p: object) => number} alphaOf brightness 0–1
 * @param {number} lineWidth
 */
export function drawStreaks(ctx, pool, colors, trail, alphaOf, lineWidth) {
  const items = pool.items
  for (let i = 0; i < pool.count; i++) {
    const p = items[i]
    const a = alphaOf(p)
    p.c = a <= 0.02 ? -1 : Math.min(STREAK_LEVELS - 1, Math.floor(a * STREAK_LEVELS))
  }
  ctx.lineCap = 'round'
  ctx.lineWidth = lineWidth
  for (let color = 0; color < colors.length; color++) {
    ctx.strokeStyle = colors[color]
    for (let level = 0; level < STREAK_LEVELS; level++) {
      let any = false
      ctx.beginPath()
      for (let i = 0; i < pool.count; i++) {
        const p = items[i]
        if (p.color !== color || p.c !== level) continue
        ctx.moveTo(p.x - p.vx * trail, p.y - p.vy * trail)
        ctx.lineTo(p.x, p.y)
        any = true
      }
      if (any) {
        ctx.globalAlpha = (level + 1) / STREAK_LEVELS
        ctx.stroke()
      }
    }
  }
  ctx.globalAlpha = 1
}

/**
 * Sparkles that appear, twinkle and fade at random spots: in the whole
 * frame, or in a band around the message.
 *
 * @param {import('../core/celebrationScene').SceneEnv} env
 * @param {{
 *   layer?: 'back' | 'front',
 *   capacity: number,
 *   rate: number,
 *   life: [number, number],
 *   size: [number, number],
 *   region?: 'frame' | 'text',
 *   margin?: number,
 *   drift?: number,
 *   colors: string[],
 *   composite?: GlobalCompositeOperation,
 *   draw: (ctx: CanvasRenderingContext2D, p: object, alpha: number) => void,
 * }} o
 */
export function createTwinkleSystem(env, o) {
  const pool = new ParticlePool(o.capacity)
  const spawner = createSpawner()
  const margin = o.margin ?? 160

  return {
    layer: o.layer ?? 'front',
    pool,
    reset() {
      pool.clear()
      spawner.reset()
    },
    update(dt, t) {
      const n = spawner.take(o.rate * env.timeline.energy(t), dt)
      const rng = env.rng
      for (let i = 0; i < n; i++) {
        const p = pool.spawn()
        if (!p) break
        if (o.region === 'text') {
          const b = env.text.block
          p.x = between(rng, b.x - margin, b.x + b.width + margin)
          p.y = between(rng, b.y - margin, b.y + b.height + margin)
        } else {
          p.x = rng() * env.frame.width
          p.y = rng() * env.frame.height
        }
        p.life = between(rng, o.life[0], o.life[1])
        p.size = between(rng, o.size[0], o.size[1])
        p.color = Math.floor(rng() * o.colors.length)
        p.rot = rng() * TAU
        p.vx = (rng() - 0.5) * (o.drift ?? 0)
        p.vy = (rng() - 0.5) * (o.drift ?? 0)
        p.phase = rng() * TAU
      }
      for (let i = pool.count - 1; i >= 0; i--) {
        const p = pool.items[i]
        p.age += dt
        if (p.age >= p.life) pool.kill(i)
        else {
          p.x += p.vx * dt
          p.y += p.vy * dt
        }
      }
    },
    draw(ctx, base) {
      if (o.composite) ctx.globalCompositeOperation = o.composite
      for (let i = 0; i < pool.count; i++) {
        const p = pool.items[i]
        const life = p.age / p.life
        // Quick rise, slow fade, with a shimmer.
        const env01 = life < 0.2 ? life / 0.2 : 1 - (life - 0.2) / 0.8
        const alpha = env01 * (0.75 + 0.25 * Math.sin(p.age * 14 + p.phase))
        place(ctx, base, p.x, p.y, p.rot, p.size * (0.6 + 0.4 * env01))
        ctx.fillStyle = o.colors[p.color]
        o.draw(ctx, p, alpha)
      }
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
    },
  }
}

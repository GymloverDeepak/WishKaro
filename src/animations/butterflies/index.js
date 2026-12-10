import { glowSprite, place, resetTransform } from '../shared/canvas'
import { darken, lighten } from '../shared/color'
import { between, clamp, easeInOutCubic, heartPoint, lerp, progress, TAU } from '../shared/math'
import { fitRadius, heartAroundText } from '../shared/layout'
import { ParticlePool } from '../shared/pool'
import { wingLowerPath, wingUpperPath } from '../shared/shapes'
import { createBurstSystem } from '../shared/systems'

/**
 * BUTTERFLIES: butterflies with flapping, patterned wings fly smooth
 * wandering paths; golden ones leave glitter, fairies leave glowing dust,
 * and a swarm flies as a flock that forms shapes around the message.
 */

/** Shortest signed turn from heading `from` to heading `to` (radians). */
const angleDiff = (to, from) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

/**
 * Draw one butterfly at the current transform origin, heading "up" (-y).
 * `flap` in [0, 1]: 1 = wings fully open (seen from above).
 */
function drawButterfly(ctx, base, x, y, heading, size, flap, look, alpha) {
  const open = 0.18 + 0.82 * flap
  for (const side of [1, -1]) {
    place(ctx, base, x, y, heading, size * open * side, size)
    ctx.globalAlpha = alpha
    ctx.fillStyle = look.wing
    ctx.fill(wingUpperPath())
    ctx.fillStyle = look.lower
    ctx.fill(wingLowerPath())
    // Wing pattern: a bright spot on the upper wing and a dark edge.
    ctx.fillStyle = look.spot
    ctx.beginPath()
    ctx.arc(0.36, -0.24, 0.07, 0, TAU)
    ctx.fill()
    ctx.strokeStyle = look.edge
    ctx.lineWidth = 0.035
    ctx.stroke(wingUpperPath())
  }
  place(ctx, base, x, y, heading, size)
  ctx.fillStyle = look.body
  ctx.beginPath()
  ctx.ellipse(0, 0.02, 0.035, 0.26, 0, 0, TAU)
  ctx.fill()
  // Antennae.
  ctx.strokeStyle = look.body
  ctx.lineWidth = 0.02
  ctx.beginPath()
  ctx.moveTo(0, -0.22)
  ctx.quadraticCurveTo(0.06, -0.36, 0.12, -0.42)
  ctx.moveTo(0, -0.22)
  ctx.quadraticCurveTo(-0.06, -0.36, -0.12, -0.42)
  ctx.stroke()
}

const lookFrom = (wing, { body = '#2b1d14', spot = '#ffffff', translucent = false } = {}) => ({
  wing,
  lower: darken(wing, 0.15),
  spot: translucent ? lighten(wing, 0.7) : spot,
  edge: darken(wing, 0.55),
  body,
})

/**
 * Free-flying butterflies wandering on smooth curving paths.
 * @param {import('../core/celebrationScene').SceneEnv} env
 */
function createFlutter(env, { count, looks, size, trail = null, composite, alpha = 1 }) {
  const { frame, timeline } = env
  const pool = new ParticlePool(count)
  let last = 0

  return {
    layer: 'front',
    pool,
    reset() {
      pool.clear()
      last = 0
      const rng = env.rng
      for (let i = 0; i < count; i++) {
        const p = pool.spawn()
        // Enter from the left/right edges during the intro.
        const fromLeft = i % 2 === 0
        p.x = fromLeft ? -80 : frame.width + 80
        p.y = between(rng, 0.15, 0.9) * frame.height
        p.rot = fromLeft ? Math.PI / 2 : -Math.PI / 2 // heading (0 = up)
        p.size = between(rng, size[0], size[1])
        p.phase = rng() * TAU
        p.a = between(rng, 9, 14) // flap speed
        p.b = between(rng, 150, 230) // flight speed
        p.color = Math.floor(rng() * looks.length)
        p.d = timeline.at(between(rng, 0, 0.3)) // entry time
      }
    },
    update(dt, t) {
      const c = env.text.center
      const b = env.text.block
      for (let i = 0; i < pool.count; i++) {
        const p = pool.items[i]
        if (t < p.d) continue
        // Smooth wandering turn plus a gentle pull to stay in frame around the message.
        p.rot += Math.sin(t * 0.8 + p.phase) * 1.4 * dt
        const toX = c.x - p.x
        const toY = c.y - p.y
        const dist = Math.hypot(toX, toY)
        const pull = clamp((dist - (Math.max(b.width, b.height) / 2 + 260)) / 500, 0, 1)
        p.rot += angleDiff(Math.atan2(toX, -toY), p.rot) * pull * 1.8 * dt
        // No-fly zone over the message: turn away, harder the deeper they are,
        // so butterflies circle the text instead of settling on it.
        const ex = (p.x - c.x) / (b.width / 2 + 60)
        const ey = (p.y - c.y) / (b.height / 2 + 70)
        const depth = clamp((1.6 - (ex * ex + ey * ey)) / 0.6, 0, 1)
        if (depth > 0) p.rot += angleDiff(Math.atan2(-toX, toY), p.rot) * depth * 5 * dt
        p.px = p.x
        p.py = p.y
        p.x += Math.sin(p.rot) * p.b * dt
        p.y -= Math.cos(p.rot) * p.b * dt
      }
      if (trail && t - last > 0.05) {
        last = t
        for (let i = 0; i < pool.count; i++) {
          const p = pool.items[i]
          if (t >= p.d) trail.emit(p.x, p.y)
        }
      }
    },
    draw(ctx, base, t) {
      if (composite) ctx.globalCompositeOperation = composite
      for (let i = 0; i < pool.count; i++) {
        const p = pool.items[i]
        if (t < p.d) continue
        const flap = Math.abs(Math.sin(t * p.a + p.phase))
        drawButterfly(ctx, base, p.x, p.y, p.rot, p.size, flap, looks[p.color], alpha)
      }
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
    },
  }
}

/** Glittering dust left behind by golden butterflies and fairies. */
function createDustTrail(env, colors) {
  const glows = colors.map((c) => glowSprite(env.sprites, c, 32, 0.3))
  const bursts = createBurstSystem(env, {
    layer: 'back',
    capacity: 600,
    gravity: 40,
    drag: 1.4,
    composite: 'lighter',
    draw(ctx, p) {
      ctx.globalAlpha = 1 - p.age / p.life
      ctx.drawImage(glows[p.color], p.x - p.size / 2, p.y - p.size / 2, p.size, p.size)
    },
  })
  const indices = colors.map((_, i) => i)
  bursts.emit = (x, y) =>
    bursts.burst({ x, y, count: 2, speed: 40, life: [0.6, 1.3], size: [10, 22], colors: indices, pattern: 'sphere' })
  return bursts
}

/** A flock of small butterflies that forms a ring, then a heart, around the message. */
function createSwarm(env, { count = 46, looks }) {
  const { frame, timeline } = env
  const pool = new ParticlePool(count)
  const target = { x: 0, y: 0 }
  return {
    layer: 'front',
    pool,
    reset() {
      pool.clear()
      const rng = env.rng
      for (let i = 0; i < count; i++) {
        const p = pool.spawn()
        p.x = -100 - rng() * 300
        p.y = frame.height * (0.7 + rng() * 0.25)
        p.vx = 0
        p.vy = 0
        p.size = between(rng, 48, 72)
        p.phase = rng() * TAU
        p.a = (i / count) * TAU // slot in the formation
        p.color = Math.floor(rng() * looks.length)
        p.b = between(rng, 10, 15)
      }
    },
    update(dt, t) {
      const c = env.text.center
      const blk = env.text.block
      // Ring: an ellipse through the corners of the text box (padded), kept inside the frame.
      const ringX = Math.min((blk.width / 2 + 50) * Math.SQRT2, fitRadius(c.x, frame, 40))
      const ringY = (blk.height / 2 + 70) * Math.SQRT2
      // Heart: frames the message with its notch above the first line. A
      // message too wide and tall for a heart that fits the frame keeps the ring.
      const heart = heartAroundText(blk, frame, { thickness: 36, pieces: env.text.pieces })
      const formRing = easeInOutCubic(progress(t, timeline.revealStart, timeline.revealEnd))
      const formHeart = heart.encloses
        ? easeInOutCubic(progress(t, timeline.climaxStart, timeline.climaxStart + timeline.total * 0.12))
        : 0
      // Before forming, the flock follows a looping path across the frame.
      const leadX = frame.width * (0.5 + 0.4 * Math.sin(t * 0.55))
      const leadY = frame.height * (0.5 + 0.32 * Math.sin(t * 0.9))
      for (let i = 0; i < pool.count; i++) {
        const p = pool.items[i]
        const slot = p.a + t * 0.25
        heartPoint(slot, target)
        const onRingX = c.x + Math.cos(slot) * ringX
        const onRingY = c.y + Math.sin(slot) * ringY
        const onHeartX = heart.cx + target.x * heart.radius
        const onHeartY = heart.cy + target.y * heart.radius
        const shapeX = lerp(onRingX, onHeartX, formHeart)
        const shapeY = lerp(onRingY, onHeartY, formHeart)
        const flockX = leadX + Math.cos(p.a * 3 + t) * 120
        const flockY = leadY + Math.sin(p.a * 2 + t) * 90
        const tx = lerp(flockX, shapeX, formRing)
        const ty = lerp(flockY, shapeY, formRing)
        // Spring toward the target with damping: natural, slightly lagging flight.
        p.vx += ((tx - p.x) * 3.2 - p.vx * 2.2) * dt
        p.vy += ((ty - p.y) * 3.2 - p.vy * 2.2) * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        const speed = Math.hypot(p.vx, p.vy)
        if (speed > 5) p.rot = Math.atan2(p.vx, -p.vy)
      }
    },
    draw(ctx, base, t) {
      for (let i = 0; i < pool.count; i++) {
        const p = pool.items[i]
        drawButterfly(ctx, base, p.x, p.y, p.rot, p.size, Math.abs(Math.sin(t * p.b + p.phase)), looks[p.color], 1)
      }
      ctx.globalAlpha = 1
      resetTransform(ctx, base)
    },
  }
}

const COLORFUL = ['#ff8c42', '#4fc3f7', '#ba68c8', '#ffd54f', '#ef5350', '#66bb6a'].map((c) => lookFrom(c))
const GOLDEN = ['#f5c451', '#e3a03a', '#ffd98a'].map((c) => lookFrom(c, { body: '#5a3b0a', spot: '#fff6d6' }))
const FAIRY = ['#c4b5fd', '#a5f3fc', '#fbcfe8', '#bbf7d0'].map((c) => lookFrom(c, { body: '#ffffff', translucent: true }))

export const butterflies = {
  id: 'butterflies',
  name: 'Butterflies',
  styles: [
    {
      id: 'colorful-butterflies',
      name: 'Colorful Butterflies',
      effects: ['fly-formation', 'float-assemble', 'spiral-formation', 'fade-in'],
      createSystems: (env) => [createFlutter(env, { count: 14, looks: COLORFUL, size: [100, 150] })],
    },
    {
      id: 'golden-butterflies',
      name: 'Golden Butterflies',
      effects: ['fly-formation', 'float-assemble', 'rise-up'],
      createSystems: (env) => {
        const trail = createDustTrail(env, ['#ffd36e', '#fff1c1'])
        return [trail, createFlutter(env, { count: 12, looks: GOLDEN, size: [95, 145], trail })]
      },
    },
    {
      id: 'fairy-wings',
      name: 'Fairy Wings',
      effects: ['fade-in', 'spiral-formation', 'float-assemble'],
      createSystems: (env) => {
        const trail = createDustTrail(env, ['#e9d5ff', '#a5f3fc', '#ffffff'])
        return [trail, createFlutter(env, { count: 10, looks: FAIRY, size: [110, 160], trail, composite: 'lighter', alpha: 0.75 })]
      },
    },
    {
      id: 'butterfly-swarm',
      name: 'Butterfly Swarm',
      effects: ['fly-formation', 'spiral-formation', 'explosion-reveal'],
      createSystems: (env) => [createSwarm(env, { looks: COLORFUL })],
    },
  ],
}

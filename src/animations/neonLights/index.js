import { createTextStyle } from '../text/textStyles'
import { glowSprite, resetTransform } from '../shared/canvas'
import { hslToHex, lighten } from '../shared/color'
import { between, clamp, easeInOutCubic, lerp, progress, TAU } from '../shared/math'
import { createBurstSystem, createTwinkleSystem, drawStreaks } from '../shared/systems'

/**
 * NEON LIGHTS: the message becomes a glowing neon tube that flickers on;
 * neon frames, laser sweeps, electric arcs and flowing rainbow neon.
 */

/** Hollow neon tube: colored glow and tube with a white-hot core. */
function neonStyle(userStyle, color) {
  return createTextStyle({
    opacity: userStyle.opacity,
    layers: [
      { type: 'glow', color, blurEm: 0.42, passes: 2 },
      { type: 'stroke', paint: color, widthEm: 0.075 },
      { type: 'stroke', paint: lighten(color, 0.85), widthEm: 0.028 },
    ],
  })
}

/** Neon "ignition": the tube stutters on when the message is revealed. */
function ignition(t, env) {
  const since = t - env.timeline.revealStart
  if (since < 0) return 0.15
  if (since > 0.9) return 1
  // On/off stutter pattern.
  const steps = [1, 0.1, 0.9, 0.2, 1, 0.4, 1]
  return steps[Math.min(steps.length - 1, Math.floor(since / 0.13))]
}

/** A neon rectangle around the safe area that powers on segment by segment. */
function createNeonFrame(env, colors) {
  const { frame, timeline } = env
  const inset = 46
  const w = frame.width - inset * 2
  const h = frame.height - inset * 2
  const perimeter = 2 * (w + h)
  const cores = colors.map((c) => lighten(c, 0.7))
  return {
    layer: 'back',
    reset() {},
    update() {},
    draw(ctx, base, t) {
      const on = easeInOutCubic(progress(t, timeline.at(0.04), timeline.at(0.3)))
      if (on <= 0) return
      resetTransform(ctx, base)
      ctx.globalCompositeOperation = 'lighter'
      ctx.lineJoin = 'round'
      colors.forEach((color, i) => {
        const k = i * 22
        // The tube powers on around the frame…
        ctx.setLineDash([perimeter * on, perimeter])
        ctx.lineDashOffset = 0
        for (const [width, alpha] of [[22, 0.12], [9, 0.35], [3, 0.95]]) {
          ctx.globalAlpha = alpha * (0.85 + 0.15 * Math.sin(t * 9 + i))
          ctx.strokeStyle = width === 3 ? cores[i] : color
          ctx.lineWidth = width
          ctx.beginPath()
          ctx.roundRect(inset + k, inset + k, w - k * 2, h - k * 2, 48)
          ctx.stroke()
        }
        // …then a bright pulse keeps running around it.
        if (on >= 1) {
          ctx.setLineDash([160, perimeter])
          ctx.lineDashOffset = -((t * 700 + i * perimeter * 0.5) % perimeter)
          ctx.globalAlpha = 0.9
          ctx.strokeStyle = '#ffffff'
          ctx.lineWidth = 6
          ctx.beginPath()
          ctx.roundRect(inset + k, inset + k, w - k * 2, h - k * 2, 48)
          ctx.stroke()
        }
      })
      ctx.setLineDash([])
      ctx.lineDashOffset = 0
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    },
  }
}

/** Laser beams converging on a point that sweeps across the message. */
function createLasers(env, color) {
  const { frame, timeline, sprites } = env
  const spot = glowSprite(sprites, color, 64, 0.25)
  return {
    layer: 'front',
    reset() {},
    update() {},
    draw(ctx, base, t) {
      const b = env.text.block
      const sweep = progress(t, timeline.revealStart, timeline.revealEnd)
      const sweeping = sweep > 0 && sweep < 1
      // During the reveal the beams track the reveal edge; afterwards they scan around.
      const tx = sweeping ? lerp(b.x - 40, b.x + b.width + 40, sweep) : frame.width / 2 + Math.sin(t * 1.3) * frame.width * 0.35
      const ty = sweeping ? b.y + b.height / 2 + Math.sin(t * 20) * b.height * 0.4 : frame.height * 0.5 + Math.cos(t * 0.9) * frame.height * 0.3
      const energy = env.timeline.energy(t)
      resetTransform(ctx, base)
      ctx.globalCompositeOperation = 'lighter'
      for (const [sx, sy] of [[0, 0], [frame.width, 0], [0, frame.height], [frame.width, frame.height]]) {
        for (const [width, alpha] of [[16, 0.1], [5, 0.35], [1.6, 0.9]]) {
          ctx.globalAlpha = alpha * (sweeping ? 1 : 0.55 * energy)
          ctx.strokeStyle = width < 2 ? '#ffffff' : color
          ctx.lineWidth = width
          ctx.beginPath()
          ctx.moveTo(sx, sy)
          ctx.lineTo(tx, ty)
          ctx.stroke()
        }
      }
      ctx.globalAlpha = sweeping ? 1 : 0.6
      ctx.drawImage(spot, tx - 90, ty - 90, 180, 180)
      if (sweeping) {
        // Vertical scan line at the reveal edge.
        ctx.globalAlpha = 0.75
        ctx.fillStyle = color
        ctx.fillRect(tx - 2, b.y - 80, 4, b.height + 160)
      }
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    },
  }
}

/** Reveal the message left to right behind the laser sweep. */
function laserClip(t, env) {
  const b = env.text.block
  const sweep = progress(t, env.timeline.revealStart, env.timeline.revealEnd)
  if (sweep >= 1) return null
  return { x0: 0, x1: lerp(b.x - 40, b.x + b.width + 40, sweep) }
}

/** Electric arcs crackling between points around the message. */
function createArcs(env, color) {
  const { frame, sprites } = env
  const arcs = 4
  const segments = 12
  const pts = new Float32Array(arcs * segments * 2)
  const glow = glowSprite(sprites, color, 64, 0.3)
  let regen = 0

  function regenerate() {
    const rng = env.rng
    const b = env.text.block
    const edge = () => {
      const a = rng() * TAU
      return [b.x + b.width / 2 + Math.cos(a) * (b.width / 2 + 60), b.y + b.height / 2 + Math.sin(a) * (b.height / 2 + 70)]
    }
    for (let i = 0; i < arcs; i++) {
      const [x0, y0] = edge()
      const toFrame = rng() < 0.4
      const [x1, y1] = toFrame ? [rng() * frame.width, rng() < 0.5 ? 0 : frame.height] : edge()
      for (let k = 0; k < segments; k++) {
        const u = k / (segments - 1)
        const jitter = k === 0 || k === segments - 1 ? 0 : 1
        pts[(i * segments + k) * 2] = lerp(x0, x1, u) + between(rng, -36, 36) * jitter
        pts[(i * segments + k) * 2 + 1] = lerp(y0, y1, u) + between(rng, -36, 36) * jitter
      }
    }
  }

  return {
    layer: 'front',
    reset() {
      regen = 0
    },
    update(dt, t) {
      regen -= dt
      if (regen <= 0) {
        regenerate()
        regen = 0.07
      }
      this.alpha = clamp(env.timeline.energy(t) * 1.2, 0, 1) * (t > env.timeline.revealStart ? 1 : 0.35)
    },
    alpha: 0,
    draw(ctx, base) {
      resetTransform(ctx, base)
      ctx.globalCompositeOperation = 'lighter'
      ctx.lineJoin = 'round'
      for (let i = 0; i < arcs; i++) {
        if ((i + Math.floor(regen * 100)) % 5 === 0) continue // some arcs blink out
        for (const [width, alpha] of [[12, 0.18], [4, 0.5], [1.6, 1]]) {
          ctx.globalAlpha = alpha * this.alpha
          ctx.strokeStyle = width < 2 ? '#ffffff' : color
          ctx.lineWidth = width
          ctx.beginPath()
          for (let k = 0; k < segments; k++) {
            const x = pts[(i * segments + k) * 2]
            const y = pts[(i * segments + k) * 2 + 1]
            if (k === 0) ctx.moveTo(x, y)
            else ctx.lineTo(x, y)
          }
          ctx.stroke()
        }
        const end = (i * segments + segments - 1) * 2
        ctx.globalAlpha = this.alpha
        ctx.drawImage(glow, pts[end] - 40, pts[end + 1] - 40, 80, 80)
      }
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    },
  }
}

function createSparkBursts(env, color) {
  const sparks = createBurstSystem(env, {
    capacity: 500,
    gravity: 380,
    drag: 1.8,
    composite: 'lighter',
    drawAll(ctx, pool) {
      drawStreaks(ctx, pool, sparkColors, 0.03, (p) => 1 - p.age / p.life, 2.4)
    },
  })
  const sparkColors = [color, '#ffffff']
  let next = 0
  return {
    layer: 'front',
    pool: sparks.pool,
    reset() {
      sparks.reset()
      next = env.timeline.revealStart
    },
    update(dt, t) {
      if (t >= next) {
        const b = env.text.block
        const rng = env.rng
        sparks.burst({ x: between(rng, b.x, b.x + b.width), y: between(rng, b.y, b.y + b.height), count: 26, speed: 520, life: [0.3, 0.7], size: [2, 3], colors: [0, 1], pattern: 'sphere' })
        next = t + between(rng, 0.25, 0.6)
      }
      sparks.update(dt, t)
    },
    draw: (ctx, base, t) => sparks.draw(ctx, base, t),
  }
}

/** Concentric neon rings cycling through the hues. */
function createRainbowRings(env) {
  const { frame } = env
  return {
    layer: 'back',
    reset() {},
    update() {},
    draw(ctx, base, t) {
      const c = env.text.center
      resetTransform(ctx, base)
      ctx.globalCompositeOperation = 'lighter'
      for (let i = 0; i < 5; i++) {
        const r = ((t * 160 + i * 190) % 950) + 120
        const fade = 1 - r / 1070
        const color = hslToHex(((t * 0.15 + i * 0.2) % 1 + 1) % 1, 1, 0.6)
        for (const [width, alpha] of [[18, 0.12], [5, 0.45]]) {
          ctx.globalAlpha = alpha * fade * Math.min(1, t / 0.8)
          ctx.strokeStyle = color
          ctx.lineWidth = width
          ctx.beginPath()
          ctx.ellipse(c.x, c.y, r, r * (frame.height / frame.width) * 0.62, 0, 0, TAU)
          ctx.stroke()
        }
      }
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    },
  }
}

/**
 * Rainbow neon tube: the rainbow is the tube's own stroke gradient, so color
 * emoji keep their colors (recoloring the finished text layer would tint them).
 */
function rainbowNeonStyle(userStyle) {
  const rainbow = { type: 'linear-gradient', angle: 90, stops: Array.from({ length: 7 }, (_, i) => [i / 6, hslToHex(i / 7, 1, 0.62)]) }
  return createTextStyle({
    opacity: userStyle.opacity,
    layers: [
      { type: 'glow', color: '#d580ff', blurEm: 0.38, passes: 2 },
      { type: 'stroke', paint: rainbow, widthEm: 0.075 },
      { type: 'stroke', paint: '#ffffff', widthEm: 0.024 },
    ],
  })
}

/** A bright band of current running along the tube (brightens, never recolors). */
function currentPost(layerCtx, base, t, env) {
  const b = env.text.block
  const x = b.x - 300 + ((t * 420) % (b.width + 600))
  const g = layerCtx.createLinearGradient(x - 140, 0, x + 140, 0)
  g.addColorStop(0, 'rgba(255, 255, 255, 0)')
  g.addColorStop(0.5, 'rgba(255, 255, 255, 0.55)')
  g.addColorStop(1, 'rgba(255, 255, 255, 0)')
  layerCtx.globalCompositeOperation = 'source-atop'
  layerCtx.fillStyle = g
  layerCtx.fillRect(x - 140, b.y - 200, 280, b.height + 400)
  layerCtx.globalCompositeOperation = 'source-over'
}

const dot = (ctx, p, alpha) => {
  ctx.globalAlpha = alpha
  ctx.beginPath()
  ctx.arc(0, 0, 0.18, 0, TAU)
  ctx.fill()
}

const NEON_TEXT = { style: neonStyle, alpha: ignition, idle: 'flicker' }

export const neonLights = {
  id: 'neon-lights',
  name: 'Neon Lights',
  styles: [
    {
      id: 'neon-glow',
      name: 'Neon Glow',
      effects: ['fade-in', 'zoom-reveal', 'pop-reveal'],
      text: NEON_TEXT,
      createSystems: (env) => [
        createNeonFrame(env, ['#ff3dbb', '#36e0ff']),
        createTwinkleSystem(env, { capacity: 40, rate: 10, life: [0.6, 1.2], size: [20, 40], region: 'frame', colors: ['#ff3dbb', '#36e0ff'], composite: 'lighter', draw: dot }),
      ],
    },
    {
      id: 'laser-reveal',
      name: 'Laser Reveal',
      effects: ['fly-formation', 'zoom-reveal', 'fade-in'],
      text: { ...NEON_TEXT, alpha: undefined, clip: laserClip },
      createSystems: (env) => [createLasers(env, '#39ff88')],
    },
    {
      id: 'electric-text',
      name: 'Electric Text',
      effects: ['pop-reveal', 'explosion-reveal', 'zoom-reveal'],
      text: NEON_TEXT,
      createSystems: (env) => [createArcs(env, '#7df9ff'), createSparkBursts(env, '#7df9ff')],
    },
    {
      id: 'rainbow-neon',
      name: 'Rainbow Neon',
      effects: ['fade-in', 'spiral-formation', 'zoom-reveal'],
      text: { ...NEON_TEXT, style: rainbowNeonStyle, post: currentPost },
      createSystems: (env) => [createRainbowRings(env)],
    },
  ],
}

import {
  clamp,
  easeInOutCubic,
  easeOutBack,
  easeOutCubic,
  easeOutElastic,
  lerp,
  smoothstep,
  TAU,
} from '../shared/math'

/**
 * Message entrance effects. Each one is a different motion model that
 * moves text pieces (letters, or whole Hindi words) from a start state to
 * their laid-out position.
 *
 * - `order`: which pieces go first ('reading', 'random', 'leftToRight', 'together').
 * - `span`: share of the reveal window used to stagger piece starts.
 * - `duration`: each piece's own motion time, as a share of the reveal window.
 * - `apply(p, piece, ctx, out)`: write the transform at piece progress p (0–1).
 *   Writes into `out` ({ x, y, scale, rotation, alpha }) so nothing is allocated.
 */

export const EFFECTS = Object.freeze([
  { id: 'float-assemble', name: 'Float & Assemble' },
  { id: 'fly-formation', name: 'Fly In Formation' },
  { id: 'pop-reveal', name: 'Pop Reveal' },
  { id: 'rise-up', name: 'Rise Up' },
  { id: 'spiral-formation', name: 'Spiral Formation' },
  { id: 'explosion-reveal', name: 'Explosion Reveal' },
  { id: 'fade-in', name: 'Fade In' },
  { id: 'zoom-reveal', name: 'Zoom Reveal' },
])

export const EFFECT_MOTIONS = Object.freeze({
  // Scattered pieces drift across the frame on wobbling paths and gather.
  'float-assemble': {
    order: 'random',
    span: 0.45,
    duration: 0.55,
    apply(p, piece, { frame }, out) {
      const e = easeInOutCubic(p)
      const sx = frame.width * (0.08 + 0.84 * piece.r1)
      const sy = frame.height * (0.12 + 0.76 * piece.r2)
      const wobble = 1 - e
      out.x = lerp(sx, piece.cx, e) + Math.sin(p * TAU * 1.5 + piece.r3 * TAU) * 70 * wobble
      out.y = lerp(sy, piece.cy, e) + Math.cos(p * TAU + piece.r4 * TAU) * 45 * wobble
      out.scale = 0.55 + 0.45 * e
      out.rotation = (piece.r3 - 0.5) * 1.4 * wobble
      out.alpha = smoothstep(clamp(p * 3, 0, 1))
    },
  },

  // Pieces arrive one after another from off-screen left, banking along a wave like a flock.
  'fly-formation': {
    order: 'reading',
    span: 0.5,
    duration: 0.45,
    apply(p, piece, { frame }, out) {
      const e = easeOutCubic(p)
      const rest = 1 - e
      const startX = -0.2 * frame.width - piece.lineIndex * 60
      const wave = Math.sin(rest * TAU * 1.2 + piece.order * 0.55)
      out.x = lerp(startX, piece.cx, e)
      out.y = piece.cy + (piece.r1 - 0.5) * 260 * rest + wave * 60 * rest
      out.scale = 0.75 + 0.25 * e
      out.rotation = -Math.cos(rest * TAU * 1.2 + piece.order * 0.55) * 0.45 * rest
      out.alpha = clamp(p * 4, 0, 1)
    },
  },

  // Each piece pops into place with an elastic overshoot, in random order.
  'pop-reveal': {
    order: 'random',
    span: 0.55,
    duration: 0.3,
    apply(p, piece, ctx, out) {
      out.x = piece.cx
      out.y = piece.cy
      out.scale = Math.max(0, easeOutElastic(p))
      out.rotation = (piece.r1 - 0.5) * 0.7 * (1 - p)
      out.alpha = clamp(p * 5, 0, 1)
    },
  },

  // Pieces rise from below the frame in a left-to-right wave and settle with a small bounce.
  'rise-up': {
    order: 'leftToRight',
    span: 0.45,
    duration: 0.5,
    apply(p, piece, { frame }, out) {
      const startY = piece.cy + frame.height * 0.45 + piece.r1 * 220
      out.x = piece.cx + Math.sin(p * TAU + piece.r2 * TAU) * 28 * (1 - p)
      out.y = lerp(startY, piece.cy, easeOutBack(p, 1.1))
      out.scale = 1
      out.rotation = (piece.r3 - 0.5) * 0.3 * (1 - p)
      out.alpha = clamp(p * 2.5, 0, 1)
    },
  },

  // Pieces travel in converging spirals around their destination, spinning as they go.
  'spiral-formation': {
    order: 'reading',
    span: 0.4,
    duration: 0.6,
    apply(p, piece, ctx, out) {
      const e = easeOutCubic(p)
      const rest = 1 - e
      const theta = piece.r1 * TAU + rest * TAU * 2.2
      const radius = (420 + piece.r2 * 220) * rest
      out.x = piece.cx + Math.cos(theta) * radius
      out.y = piece.cy + Math.sin(theta) * radius * 0.8
      out.scale = 0.3 + 0.7 * e
      out.rotation = rest * TAU * 1.5 * (piece.r3 < 0.5 ? -1 : 1)
      out.alpha = clamp(p * 3, 0, 1)
    },
  },

  // Everything bursts out from the text center, overshoots, then settles.
  'explosion-reveal': {
    order: 'together',
    span: 0.06,
    duration: 0.35,
    apply(p, piece, { center }, out) {
      const e = easeOutBack(p, 2.6)
      const jitter = (1 - easeOutCubic(p)) * 90
      out.x = center.x + (piece.cx - center.x) * e + (piece.r1 - 0.5) * jitter
      out.y = center.y + (piece.cy - center.y) * e + (piece.r2 - 0.5) * jitter
      out.scale = 0.2 + 0.8 * clamp(p * 2.2, 0, 1)
      out.rotation = (piece.r3 - 0.5) * 2.4 * (1 - easeOutCubic(p))
      out.alpha = clamp(p * 6, 0, 1)
    },
  },

  // A soft fade with a slight upward drift, in reading order.
  'fade-in': {
    order: 'reading',
    span: 0.5,
    duration: 0.55,
    apply(p, piece, ctx, out) {
      const e = easeInOutCubic(p)
      out.x = piece.cx
      out.y = piece.cy + (1 - e) * 22
      out.scale = 1 + (1 - e) * 0.06
      out.rotation = 0
      out.alpha = e
    },
  },

  // The whole message zooms in from far bigger than the frame, like a camera move.
  'zoom-reveal': {
    order: 'together',
    span: 0,
    duration: 0.6,
    apply(p, piece, { center }, out) {
      const e = easeOutCubic(p)
      const s = lerp(3.2, 1, e)
      out.x = center.x + (piece.cx - center.x) * s
      out.y = center.y + (piece.cy - center.y) * s
      out.scale = s
      out.rotation = -0.12 * (1 - e)
      out.alpha = smoothstep(clamp(p * 1.6, 0, 1))
    },
  },
})

export const getEffect = (effectId) => EFFECTS.find((effect) => effect.id === effectId) ?? null
export const getEffectMotion = (effectId) => EFFECT_MOTIONS[effectId] ?? EFFECT_MOTIONS['fade-in']

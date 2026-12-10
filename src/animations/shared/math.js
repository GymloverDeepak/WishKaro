// Small math + easing helpers shared by every animation. Allocation-free.

export const TAU = Math.PI * 2

export const clamp = (v, min, max) => (v < min ? min : v > max ? max : v)
export const lerp = (a, b, t) => a + (b - a) * t
/** 0→1 as t goes from a to b (clamped). */
export const progress = (t, a, b) => (b <= a ? (t >= b ? 1 : 0) : clamp((t - a) / (b - a), 0, 1))
export const smoothstep = (t) => t * t * (3 - 2 * t)

export const easeInQuad = (t) => t * t
export const easeOutQuad = (t) => 1 - (1 - t) * (1 - t)
export const easeInCubic = (t) => t * t * t
export const easeOutCubic = (t) => 1 - (1 - t) ** 3
export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
export const easeOutBack = (t, s = 1.70158) => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2
export const easeOutElastic = (t) =>
  t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-10 * t) * Math.sin(((t * 10 - 0.75) * TAU) / 3) + 1

/** Random float in [min, max) from a seeded rng. */
export const between = (rng, min, max) => min + (max - min) * rng()
/** Random array element. */
export const pick = (rng, list) => list[Math.floor(rng() * list.length)]

/** Point on a heart curve (unit ~ [-1, 1]), t in [0, TAU). */
export function heartPoint(t, out) {
  const s = Math.sin(t)
  out.x = (16 * s * s * s) / 17
  out.y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17
  return out
}

// Unit-size vector shapes (≈ 1 unit across, centered on the origin), built
// once as Path2D and drawn scaled through the transform (see canvas.place).

const cache = new Map()
const memo = (key, build) => {
  let path = cache.get(key)
  if (!path) cache.set(key, (path = build()))
  return path
}

export const heartPath = () =>
  memo('heart', () => {
    const p = new Path2D()
    p.moveTo(0, 0.32)
    p.bezierCurveTo(-0.08, 0.24, -0.5, -0.02, -0.5, -0.24)
    p.bezierCurveTo(-0.5, -0.46, -0.24, -0.56, 0, -0.32)
    p.bezierCurveTo(0.24, -0.56, 0.5, -0.46, 0.5, -0.24)
    p.bezierCurveTo(0.5, -0.02, 0.08, 0.24, 0, 0.32)
    p.closePath()
    return p
  })

export const starPath = (points = 5, inner = 0.45) =>
  memo(`star:${points}:${inner}`, () => {
    const p = new Path2D()
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? 0.5 : 0.5 * inner
      const a = (i * Math.PI) / points - Math.PI / 2
      if (i === 0) p.moveTo(Math.cos(a) * r, Math.sin(a) * r)
      else p.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    p.closePath()
    return p
  })

/** Four-point twinkle star with concave sides. */
export const sparklePath = () =>
  memo('sparkle', () => {
    const p = new Path2D()
    p.moveTo(0, -0.5)
    p.quadraticCurveTo(0.06, -0.06, 0.5, 0)
    p.quadraticCurveTo(0.06, 0.06, 0, 0.5)
    p.quadraticCurveTo(-0.06, 0.06, -0.5, 0)
    p.quadraticCurveTo(-0.06, -0.06, 0, -0.5)
    p.closePath()
    return p
  })

export const diamondPath = () =>
  memo('diamond', () => {
    const p = new Path2D()
    p.moveTo(0, -0.5)
    p.lineTo(0.32, -0.12)
    p.lineTo(0, 0.5)
    p.lineTo(-0.32, -0.12)
    p.closePath()
    return p
  })

export const leafPath = () =>
  memo('leaf', () => {
    const p = new Path2D()
    p.moveTo(0, -0.5)
    p.bezierCurveTo(0.32, -0.3, 0.32, 0.25, 0, 0.5)
    p.bezierCurveTo(-0.32, 0.25, -0.32, -0.3, 0, -0.5)
    p.closePath()
    return p
  })

export const leafVeinPath = () =>
  memo('leaf-vein', () => {
    const p = new Path2D()
    p.moveTo(0, -0.42)
    p.lineTo(0, 0.48)
    for (const y of [-0.2, 0, 0.2]) {
      p.moveTo(0, y)
      p.lineTo(0.16, y - 0.12)
      p.moveTo(0, y)
      p.lineTo(-0.16, y - 0.12)
    }
    return p
  })

/** Rose/flower petal: rounded tip at the top, narrow at the base (origin). */
export const petalPath = () =>
  memo('petal', () => {
    const p = new Path2D()
    p.moveTo(0, 0)
    p.bezierCurveTo(0.3, -0.1, 0.32, -0.55, 0, -0.7)
    p.bezierCurveTo(-0.32, -0.55, -0.3, -0.1, 0, 0)
    p.closePath()
    return p
  })

/** Loose falling rose petal (cupped oval). */
export const looseLeafPetalPath = () =>
  memo('loose-petal', () => {
    const p = new Path2D()
    p.moveTo(0, -0.5)
    p.bezierCurveTo(0.42, -0.42, 0.45, 0.3, 0.05, 0.5)
    p.bezierCurveTo(-0.2, 0.42, -0.45, 0.1, -0.3, -0.25)
    p.quadraticCurveTo(-0.2, -0.45, 0, -0.5)
    p.closePath()
    return p
  })

/** Balloon body (egg shape, 0.8 wide × 1 tall) with its knot at the bottom. */
export const balloonPath = () =>
  memo('balloon', () => {
    const p = new Path2D()
    p.moveTo(0, -0.5)
    p.bezierCurveTo(0.42, -0.5, 0.46, 0.1, 0.08, 0.42)
    p.lineTo(0.1, 0.5)
    p.lineTo(-0.1, 0.5)
    p.lineTo(-0.08, 0.42)
    p.bezierCurveTo(-0.46, 0.1, -0.42, -0.5, 0, -0.5)
    p.closePath()
    return p
  })

/** One butterfly wing pair half (right side); mirror with scaleX = -1. */
export const wingUpperPath = () =>
  memo('wing-upper', () => {
    const p = new Path2D()
    p.moveTo(0.02, -0.02)
    p.bezierCurveTo(0.2, -0.5, 0.62, -0.52, 0.56, -0.2)
    p.bezierCurveTo(0.52, 0.02, 0.2, 0.04, 0.02, 0.02)
    p.closePath()
    return p
  })

export const wingLowerPath = () =>
  memo('wing-lower', () => {
    const p = new Path2D()
    p.moveTo(0.02, 0.02)
    p.bezierCurveTo(0.3, 0.06, 0.46, 0.3, 0.3, 0.44)
    p.bezierCurveTo(0.18, 0.52, 0.06, 0.3, 0.02, 0.04)
    p.closePath()
    return p
  })

/** Conifer silhouette, origin at the base center, 1 unit tall. */
export const pinePath = () =>
  memo('pine', () => {
    // Three stacked tiers and a trunk, traced down the right side and back up the left.
    const right = [[0, -1], [0.22, -0.66], [0.1, -0.66], [0.32, -0.36], [0.16, -0.36], [0.42, -0.08], [0.06, -0.08], [0.06, 0]]
    const p = new Path2D()
    right.forEach(([x, y], i) => (i === 0 ? p.moveTo(x, y) : p.lineTo(x, y)))
    for (let i = right.length - 1; i > 0; i--) p.lineTo(-right[i][0], right[i][1])
    p.closePath()
    return p
  })

// Offscreen canvases, sprite caching and fast per-particle transforms.

export function createCanvas(width, height) {
  const w = Math.max(1, Math.ceil(width))
  const h = Math.max(1, Math.ceil(height))
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h)
  return Object.assign(document.createElement('canvas'), { width: w, height: h })
}

/**
 * Pre-rendered images (glow dots, clouds, text pieces…) owned by one scene.
 * Drawing a sprite with drawImage is far cheaper per frame than redrawing
 * blurred or gradient shapes. `dispose()` frees the pixel memory.
 */
export class SpriteCache {
  constructor() {
    this.map = new Map()
  }

  /** @param {(ctx: CanvasRenderingContext2D, w: number, h: number) => void} draw */
  get(key, width, height, draw) {
    let sprite = this.map.get(key)
    if (!sprite) {
      const canvas = createCanvas(width, height)
      draw(canvas.getContext('2d'), canvas.width, canvas.height)
      sprite = toDrawable(canvas)
      this.map.set(key, sprite)
    }
    return sprite
  }

  get size() {
    return this.map.size
  }

  dispose() {
    for (const sprite of this.map.values()) releaseDrawable(sprite)
    this.map.clear()
  }
}

/**
 * Finished sprite → fastest source for repeated drawImage. An ImageBitmap
 * draws many times faster than an OffscreenCanvas source (measured ~0.3 ms
 * per draw for canvases in Chrome), which matters with hundreds of particles.
 */
export function toDrawable(canvas) {
  return typeof canvas.transferToImageBitmap === 'function' ? canvas.transferToImageBitmap() : canvas
}

export function releaseDrawable(sprite) {
  if (!sprite) return
  if (typeof sprite.close === 'function') sprite.close()
  else {
    sprite.width = 0
    sprite.height = 0
  }
}

/**
 * Base transform of the frame (the engine only ever uses a uniform scale).
 * Read once per render, then position many particles with `place`.
 */
export function baseTransform(ctx, out = { s: 1, e: 0, f: 0 }) {
  const m = ctx.getTransform()
  out.s = m.a
  out.e = m.e
  out.f = m.f
  return out
}

/** Set the transform for drawing at (x, y) in frame units, rotated and scaled. */
export function place(ctx, base, x, y, rotation = 0, scaleX = 1, scaleY = scaleX) {
  const s = base.s
  if (rotation === 0) {
    ctx.setTransform(s * scaleX, 0, 0, s * scaleY, base.e + s * x, base.f + s * y)
  } else {
    const c = Math.cos(rotation)
    const n = Math.sin(rotation)
    ctx.setTransform(s * c * scaleX, s * n * scaleX, -s * n * scaleY, s * c * scaleY, base.e + s * x, base.f + s * y)
  }
}

export function resetTransform(ctx, base) {
  ctx.setTransform(base.s, 0, 0, base.s, base.e, base.f)
}

/** Soft radial glow dot: `color` at the center fading to transparent. */
export function glowSprite(cache, color, size = 64, core = 0.15) {
  return cache.get(`glow:${color}:${size}:${core}`, size, size, (ctx, w) => {
    const r = w / 2
    const g = ctx.createRadialGradient(r, r, 0, r, r, r)
    g.addColorStop(0, '#ffffff')
    g.addColorStop(core, color)
    g.addColorStop(0.45, colorWithAlpha(color, 0.35))
    g.addColorStop(1, colorWithAlpha(color, 0))
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, w)
  })
}

/** `#rrggbb` → `rgba(r, g, b, a)` (setup-time helper). */
export function colorWithAlpha(hex, alpha) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

/** Draw a sprite centered on the current transform's origin, `size` frame units wide. */
export function drawSpriteCentered(ctx, sprite, size) {
  const h = (size * sprite.height) / sprite.width
  ctx.drawImage(sprite, -size / 2, -h / 2, size, h)
}

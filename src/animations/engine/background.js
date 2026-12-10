/**
 * Frame backgrounds. Drawn by the engine before every scene render.
 *
 * @typedef {null
 *   | string
 *   | { type: 'color', color: string }
 *   | { type: 'gradient', angle: number, stops: Array<[number, string]> }
 *   | { type: 'image', image: CanvasImageSource & { width: number, height: number } }
 * } Background
 *   `null` = fully transparent (alpha export); a string is shorthand for a solid color.
 */

// Gradient line matching CSS `linear-gradient(<angle>deg, …)` for a w×h box at the origin.
export function cssGradientLine(angleDeg, width, height) {
  const rad = (angleDeg * Math.PI) / 180
  const dx = Math.sin(rad)
  const dy = -Math.cos(rad)
  const half = (Math.abs(width * dx) + Math.abs(height * dy)) / 2
  const cx = width / 2
  const cy = height / 2
  return [cx - dx * half, cy - dy * half, cx + dx * half, cy + dy * half]
}

// Scale the image to cover the frame, centered (CSS `object-fit: cover`).
function drawCover(ctx, image, width, height) {
  const scale = Math.max(width / image.width, height / image.height)
  const w = image.width * scale
  const h = image.height * scale
  ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h)
}

/**
 * @param {CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D} ctx
 * @param {Background} background
 * @param {{ width: number, height: number }} size
 */
export function drawBackground(ctx, background, { width, height }) {
  ctx.clearRect(0, 0, width, height)
  if (background === null) return

  if (typeof background === 'string' || background.type === 'color') {
    ctx.fillStyle = typeof background === 'string' ? background : background.color
    ctx.fillRect(0, 0, width, height)
    return
  }

  if (background.type === 'gradient') {
    const gradient = ctx.createLinearGradient(...cssGradientLine(background.angle, width, height))
    for (const [offset, color] of background.stops) gradient.addColorStop(offset, color)
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, width, height)
    return
  }

  if (background.type === 'image') {
    drawCover(ctx, background.image, width, height)
  }
}

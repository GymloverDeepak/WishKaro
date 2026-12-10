import { cssGradientLine } from '../engine/background'

/**
 * Draws a TextLayout with a TextStyle onto any 2D canvas context
 * (preview canvas, OffscreenCanvas in an export worker).
 */

// Shadow-only drawing: the glyphs go this far off-canvas and the shadow is
// offset back into place, so a shadow/glow layer never paints the text itself.
const OFFSCREEN_SHIFT = 10000

const gradientCache = new WeakMap() // ctx → WeakMap(layout → Map(paint → CanvasGradient))

// shadowBlur/shadowOffset ignore the canvas transform; scale them by hand
// so effects look the same in the reduced-resolution preview and the export.
const deviceScale = (ctx) => {
  const t = ctx.getTransform?.()
  return t ? Math.hypot(t.a, t.b) : 1
}

function resolvePaint(ctx, layout, paint) {
  if (typeof paint === 'string') return paint
  let byLayout = gradientCache.get(ctx)
  if (!byLayout) gradientCache.set(ctx, (byLayout = new WeakMap()))
  let byPaint = byLayout.get(layout)
  if (!byPaint) byLayout.set(layout, (byPaint = new Map()))
  let gradient = byPaint.get(paint)
  if (!gradient) {
    const { x, y, width, height } = layout.block
    const [x0, y0, x1, y1] = cssGradientLine(paint.angle, width, height)
    gradient = ctx.createLinearGradient(x + x0, y + y0, x + x1, y + y1)
    for (const [offset, color] of paint.stops) gradient.addColorStop(offset, color)
    byPaint.set(paint, gradient)
  }
  return gradient
}

function eachLine(ctx, layout, draw) {
  const spacing = 'letterSpacing' in ctx
  for (const line of layout.lines) {
    if (!line.text) continue
    if (spacing) ctx.letterSpacing = `${line.letterSpacing}px`
    draw(line)
  }
}

function drawShadowOnly(ctx, layout, { color, blur, offsetX, offsetY }, scale) {
  ctx.fillStyle = '#000'
  ctx.shadowColor = color
  ctx.shadowBlur = blur * scale
  ctx.shadowOffsetX = (offsetX + OFFSCREEN_SHIFT) * scale
  ctx.shadowOffsetY = offsetY * scale
  eachLine(ctx, layout, (line) => ctx.fillText(line.text, line.x - OFFSCREEN_SHIFT, line.baseline))
}

/**
 * @param {CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D} ctx
 * @param {import('./textLayout').TextLayout | null} layout
 * @param {import('./textStyles').TextStyle} style
 */
export function drawText(ctx, layout, style) {
  if (!layout || layout.empty || !style) return
  if (style.opacity >= 1) {
    drawLayers(ctx, layout, style)
    return
  }

  // Group opacity (like CSS `opacity`): render opaque into a layer, then
  // composite once. Applying alpha per glyph would double it where glyphs
  // overlap, e.g. along the joined Devanagari headline (शिरोरेखा).
  const layer = layerFor(ctx)
  layer.setTransform(1, 0, 0, 1, 0, 0)
  layer.clearRect(0, 0, layer.canvas.width, layer.canvas.height)
  layer.setTransform(ctx.getTransform())
  drawLayers(layer, layout, style)

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha *= style.opacity
  ctx.drawImage(layer.canvas, 0, 0)
  ctx.restore()
}

const opacityLayers = new WeakMap() // target canvas → same-size scratch context

function layerFor(ctx) {
  const { width, height } = ctx.canvas
  let layer = opacityLayers.get(ctx.canvas)
  if (!layer || layer.canvas.width !== width || layer.canvas.height !== height) {
    const canvas =
      typeof OffscreenCanvas !== 'undefined'
        ? new OffscreenCanvas(width, height)
        : Object.assign(document.createElement('canvas'), { width, height })
    layer = canvas.getContext('2d')
    opacityLayers.set(ctx.canvas, layer)
  }
  return layer
}

function drawLayers(ctx, layout, style) {
  const em = layout.fontSize
  const scale = deviceScale(ctx)

  ctx.save()
  ctx.font = layout.font
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.direction = 'ltr'

  for (const layer of style.layers) {
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.shadowOffsetX = 0
    ctx.shadowOffsetY = 0

    if (layer.type === 'shadow') {
      const shadow = { color: layer.color, blur: layer.blurEm * em, offsetX: layer.offsetXEm * em, offsetY: layer.offsetYEm * em }
      drawShadowOnly(ctx, layout, shadow, scale)
    } else if (layer.type === 'glow') {
      const glow = { color: layer.color, blur: layer.blurEm * em, offsetX: 0, offsetY: 0 }
      for (let pass = 0; pass < layer.passes; pass++) drawShadowOnly(ctx, layout, glow, scale)
    } else if (layer.type === 'stroke') {
      ctx.lineJoin = 'round'
      ctx.miterLimit = 2
      ctx.lineWidth = layer.widthEm * em
      ctx.strokeStyle = resolvePaint(ctx, layout, layer.paint)
      eachLine(ctx, layout, (line) => ctx.strokeText(line.text, line.x, line.baseline))
    } else if (layer.type === 'fill') {
      ctx.fillStyle = resolvePaint(ctx, layout, layer.paint)
      eachLine(ctx, layout, (line) => ctx.fillText(line.text, line.x, line.baseline))
    }
  }

  ctx.restore()
}

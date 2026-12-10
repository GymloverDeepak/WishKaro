import { createTextMeasurer } from '../text/textMeasurement'
import { drawText } from '../text/textRenderer'
import { effectPaddingEm } from '../text/textStyles'
import { graphemes, hasComplexScript } from '../text/textUtils'
import { releaseDrawable, toDrawable } from '../shared/canvas'
import { clamp, TAU } from '../shared/math'
import { getEffectMotion } from './effects'

/**
 * Animates the laid-out message with an entrance effect.
 *
 * The text is split into pieces: Latin letters and emoji individually, and
 * words in joining scripts (Hindi) as whole words so their shaping is never
 * broken (granularity 'grapheme' splits Hindi into whole aksharas instead,
 * e.g. for letter balloons). Each piece is rendered once with the Phase 3
 * text renderer into a sprite; frames only move sprites around. Once every
 * piece has settled, the full layout is drawn from one sprite, pixel-identical
 * to the static Phase 3 rendering.
 *
 * @param {{
 *   layout: import('../text/textLayout').TextLayout,
 *   textStyle: import('../text/textStyles').TextStyle,
 *   effectId: string,
 *   rng: () => number,
 *   timeline: ReturnType<typeof import('./timeline').createTimeline>,
 *   frame: { width: number, height: number },
 *   granularity?: 'auto' | 'grapheme',
 *   idle?: 'none' | 'bob' | 'flicker' | 'pulse',
 *   decorate?: (ctx, base, piece, tf, t) => void,
 * }} options `decorate` draws behind each piece (e.g. balloon strings).
 */
export function createTextAnimator({ layout, textStyle, effectId, rng, timeline, frame, granularity = 'auto', idle = 'none', decorate }) {
  const motion = getEffectMotion(effectId)
  const opaqueStyle = { opacity: 1, layers: textStyle.layers }
  const pad = Math.ceil(effectPaddingEm(textStyle) * layout.fontSize) + 4
  const pieces = buildPieces(layout, granularity)
  const center = { x: layout.block.x + layout.block.width / 2, y: layout.block.y + layout.block.height / 2 }

  // Per-piece randomness and start times, fixed for the life of the animator.
  const order = orderPieces(pieces, motion.order, rng)
  const windowStart = timeline.revealStart
  const windowLength = timeline.revealEnd - timeline.revealStart
  const duration = motion.duration * windowLength
  pieces.forEach((piece) => {
    piece.r1 = rng()
    piece.r2 = rng()
    piece.r3 = rng()
    piece.r4 = rng()
  })
  order.forEach((piece, i) => {
    piece.order = i
    const share = order.length > 1 ? i / (order.length - 1) : 0
    piece.start = windowStart + share * motion.span * windowLength
  })
  const settleTime = Math.max(...pieces.map((p) => p.start + duration), windowStart)
  const motionContext = { frame, center }

  let sprites = null
  let spriteScale = 0
  let settled = false
  let currentTime = 0

  function buildSprites(scale) {
    releaseSprites()
    const ascent = layout.ascent
    const descent = layout.descent
    for (const piece of pieces) {
      const originX = piece.x - Math.max(0, piece.inkLeft) - pad
      const originY = piece.baseline - ascent - pad
      const width = Math.max(piece.width, piece.inkLeft + piece.inkRight) + pad * 2
      const height = ascent + descent + pad * 2
      piece.sprite = renderSprite(width, height, scale, originX, originY, {
        ...layout,
        lines: [{ text: piece.text, x: piece.x, baseline: piece.baseline, letterSpacing: piece.letterSpacing }],
      })
      piece.anchorX = (piece.cx - originX) * scale
      piece.anchorY = (piece.cy - originY) * scale
    }
    const b = layout.block
    sprites = {
      full: renderSprite(b.width + pad * 2, b.height + pad * 2, scale, b.x - pad, b.y - pad, layout),
      fullX: b.x - pad,
      fullY: b.y - pad,
    }
    spriteScale = scale
  }

  function renderSprite(width, height, scale, originX, originY, spriteLayout) {
    const canvas = createSpriteCanvas(width * scale, height * scale)
    const ctx = canvas.getContext('2d')
    ctx.setTransform(scale, 0, 0, scale, -originX * scale, -originY * scale)
    drawText(ctx, spriteLayout, opaqueStyle)
    return toDrawable(canvas)
  }

  function releaseSprites() {
    for (const piece of pieces) {
      releaseDrawable(piece.sprite)
      piece.sprite = null
    }
    if (sprites) releaseDrawable(sprites.full)
    sprites = null
  }

  return {
    pieces,
    center,
    block: layout.block,
    get settled() {
      return settled
    },

    /** Compute every piece's transform at animation time t. */
    update(t) {
      currentTime = t
      settled = t >= settleTime
      for (const piece of pieces) {
        const p = duration > 0 ? clamp((t - piece.start) / duration, 0, 1) : 1
        const tf = piece.tf
        motion.apply(p, piece, motionContext, tf)
        tf.visible = p > 0 && tf.alpha > 0.001
        if (p >= 1) applyIdle(idle, piece, tf, t, t - piece.start - duration)
      }
    },

    draw(ctx, base, alpha = 1) {
      if (spriteScale !== base.s) buildSprites(base.s)
      const opacity = textStyle.opacity * alpha
      if (opacity <= 0) return

      if (settled && idle === 'none' && !decorate) {
        ctx.globalAlpha = opacity
        ctx.setTransform(1, 0, 0, 1, base.e + base.s * sprites.fullX, base.f + base.s * sprites.fullY)
        ctx.drawImage(sprites.full, 0, 0)
        ctx.globalAlpha = 1
        return
      }

      for (const piece of pieces) {
        const tf = piece.tf
        if (!tf.visible) continue
        if (decorate) decorate(ctx, base, piece, tf, currentTime)
        ctx.globalAlpha = opacity * tf.alpha
        const k = tf.scale / base.s
        const c = Math.cos(tf.rotation) * base.s
        const s = Math.sin(tf.rotation) * base.s
        ctx.setTransform(c * k, s * k, -s * k, c * k, base.e + base.s * tf.x, base.f + base.s * tf.y)
        ctx.drawImage(piece.sprite, -piece.anchorX, -piece.anchorY)
      }
      ctx.globalAlpha = 1
    },

    dispose() {
      releaseSprites()
      spriteScale = 0
    },
  }
}

function createSpriteCanvas(width, height) {
  const w = Math.max(1, Math.ceil(width))
  const h = Math.max(1, Math.ceil(height))
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h)
  return Object.assign(document.createElement('canvas'), { width: w, height: h })
}

/** Split layout lines into animatable pieces at their exact laid-out positions. */
function buildPieces(layout, granularity) {
  const measurer = createTextMeasurer()
  const pieces = []
  const middle = (layout.ascent - layout.descent) / 2
  layout.lines.forEach((line, lineIndex) => {
    const re = /\S+/gu
    let match
    while ((match = re.exec(line.text))) {
      const word = match[0]
      const whole = granularity !== 'grapheme' && hasComplexScript(word)
      const parts = whole ? [word] : graphemes(word)
      let offset = match.index
      for (const text of parts) {
        const prefix = measurer.measure(line.text.slice(0, offset), layout.font, line.letterSpacing)
        const m = measurer.measure(text, layout.font, line.letterSpacing)
        const x = line.x + prefix.width
        pieces.push({
          text,
          x,
          baseline: line.baseline,
          width: m.width,
          inkLeft: m.inkLeft,
          inkRight: m.inkRight,
          letterSpacing: line.letterSpacing,
          cx: x + (m.inkRight - m.inkLeft) / 2,
          cy: line.baseline - middle,
          lineIndex,
          order: 0,
          start: 0,
          r1: 0,
          r2: 0,
          r3: 0,
          r4: 0,
          sprite: null,
          anchorX: 0,
          anchorY: 0,
          tf: { x: 0, y: 0, scale: 1, rotation: 0, alpha: 0, visible: false },
        })
        offset += text.length
      }
    }
  })
  return pieces
}

function orderPieces(pieces, mode, rng) {
  const list = [...pieces]
  if (mode === 'random') {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1))
      ;[list[i], list[j]] = [list[j], list[i]]
    }
  } else if (mode === 'leftToRight') {
    list.sort((a, b) => a.cx - b.cx)
  }
  // 'reading' and 'together' keep reading order.
  return list
}

/** Gentle motion after a piece has arrived (balloon bob, neon flicker, heartbeat). */
function applyIdle(idle, piece, tf, t, since) {
  if (idle === 'none') return
  const ramp = clamp(since / 0.6, 0, 1)
  if (idle === 'bob') {
    tf.y += Math.sin(t * 1.8 + piece.r1 * TAU) * 9 * ramp
    tf.rotation += Math.sin(t * 1.3 + piece.r2 * TAU) * 0.05 * ramp
  } else if (idle === 'pulse') {
    tf.scale *= 1 + 0.035 * Math.max(0, Math.sin(t * 4 + piece.order * 0.25)) * ramp
  } else if (idle === 'flicker') {
    // Steady, with a rare, gentle buzz on one letter now and then (frequent or
    // deep dropouts read as missing letters, e.g. "H ppy").
    const buzz = Math.sin(t * 23 + piece.r1 * 40) * Math.sin(t * 1.7 + piece.r2 * TAU)
    if (buzz > 0.985) tf.alpha *= 0.7
  }
}

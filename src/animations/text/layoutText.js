/**
 * Wrap and fit a message into a box on a 2D canvas.
 *
 * Explicit line breaks are kept; long lines wrap at spaces. If the text
 * still doesn't fit (a very long word, or too many lines), the font size
 * shrinks step by step down to `minFontSize`, then over-long words are
 * broken by character as a last resort.
 *
 * @param {CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D} ctx
 * @param {string} text
 * @param {{
 *   maxWidth: number,
 *   maxHeight: number,
 *   fontSize: number,
 *   minFontSize?: number,
 *   fontFamily: string,
 *   fontWeight?: number,
 *   lineHeight?: number,
 * }} options
 * @returns {{ lines: string[], fontSize: number, lineHeightPx: number, font: string }}
 */
export function layoutText(
  ctx,
  text,
  { maxWidth, maxHeight, fontSize, minFontSize = 32, fontFamily, fontWeight = 800, lineHeight = 1.15 },
) {
  const paragraphs = text.split(/\r?\n/)
  let size = fontSize

  for (;;) {
    const font = `${fontWeight} ${size}px ${fontFamily}`
    ctx.font = font
    const atMinimum = size <= minFontSize
    const lines = paragraphs.flatMap((p) => wrapParagraph(ctx, p, maxWidth, atMinimum))
    const lineHeightPx = size * lineHeight
    const fitsWidth = lines.every((line) => ctx.measureText(line).width <= maxWidth)
    const fitsHeight = lines.length * lineHeightPx <= maxHeight

    if ((fitsWidth && fitsHeight) || atMinimum) {
      return { lines, fontSize: size, lineHeightPx, font }
    }
    size = Math.max(minFontSize, Math.floor(size * 0.92))
  }
}

function wrapParagraph(ctx, paragraph, maxWidth, breakWords) {
  const words = paragraph.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return ['']

  const lines = []
  let current = ''
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate
      continue
    }
    if (current) lines.push(current)
    if (breakWords && ctx.measureText(word).width > maxWidth) {
      const pieces = breakWord(ctx, word, maxWidth)
      current = pieces.pop()
      lines.push(...pieces)
    } else {
      current = word
    }
  }
  lines.push(current)
  return lines
}

function breakWord(ctx, word, maxWidth) {
  const pieces = []
  let current = ''
  for (const char of word) {
    if (current && ctx.measureText(current + char).width > maxWidth) {
      pieces.push(current)
      current = char
    } else {
      current += char
    }
  }
  pieces.push(current)
  return pieces
}

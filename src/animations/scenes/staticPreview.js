import { DISPLAY_FONT_FAMILY, DISPLAY_FONT_WEIGHT } from '@/config/fonts'
import { layoutText } from '../text/layoutText'

// Keep text clear of the frame edges (and of platform UI in vertical feeds).
const SAFE_MARGIN_X = 90
const SAFE_MARGIN_Y = 240

/**
 * Static placeholder scene: the message laid out with the chosen text
 * color and size, with no motion. It stands in for every visual style
 * until that style's real animation exists, and the UI labels it as a
 * static preview.
 *
 * @param {{ text: string, color: string, fontSize: number }} options
 * @returns {import('../engine/scene').Scene}
 */
export function createStaticPreviewScene({ text, color, fontSize }) {
  return {
    setup() {},
    update() {},
    render(ctx, { width, height }) {
      // Laid out on every render (cheap: a few measureText calls), so the
      // text re-measures correctly once the web font finishes loading.
      const layout = layoutText(ctx, text, {
        maxWidth: width - SAFE_MARGIN_X * 2,
        maxHeight: height - SAFE_MARGIN_Y * 2,
        fontSize,
        fontFamily: DISPLAY_FONT_FAMILY,
        fontWeight: DISPLAY_FONT_WEIGHT,
      })

      ctx.font = layout.font
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = color
      ctx.shadowColor = color
      ctx.shadowBlur = layout.fontSize * 0.25

      const blockHeight = layout.lines.length * layout.lineHeightPx
      const firstLineY = (height - blockHeight) / 2 + layout.lineHeightPx / 2
      layout.lines.forEach((line, i) => {
        ctx.fillText(line, width / 2, firstLineY + i * layout.lineHeightPx)
      })
    },
  }
}

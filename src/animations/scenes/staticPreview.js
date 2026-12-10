import { drawText } from '../text/textRenderer'

/**
 * Static placeholder scene: the laid-out message with its text style and
 * no motion. It stands in for every visual style until that style's real
 * animation exists, and the UI labels it as a static preview.
 *
 * Layout is computed outside (it needs fonts loaded and is shared with the
 * editor UI); this scene only draws it, so it never re-measures per frame.
 *
 * @param {{
 *   layout: import('../text/textLayout').TextLayout | null,
 *   style: import('../text/textStyles').TextStyle,
 * }} options
 * @returns {import('../engine/scene').Scene}
 */
export function createStaticPreviewScene({ layout, style }) {
  return {
    isStatic: true,
    setup() {},
    update() {},
    render(ctx) {
      drawText(ctx, layout, style)
    },
  }
}

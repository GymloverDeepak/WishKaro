import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import {
  buildFont,
  createTextMeasurer,
  createTextStyle,
  effectPaddingEm,
  getFontEpoch,
  layoutText,
  loadFontsForText,
  subscribeFontChanges,
} from '@/animations'
import { OUTPUT_HEIGHT, OUTPUT_WIDTH } from '@/config/output'
import { selectTextLayoutSettings, selectTextStyleOptions } from '@/state/editorState'

const FRAME = Object.freeze({ width: OUTPUT_WIDTH, height: OUTPUT_HEIGHT })

/**
 * Text layout + style for the current editor state, shared by the preview
 * canvas and the editor UI (e.g. "fitted to 96 px").
 *
 * Loads the fonts the text needs and waits for `document.fonts.ready`
 * before reporting `fontsReady`; whenever any font finishes loading
 * later (e.g. the Hindi subset on first Hindi input), measurements are
 * redone with a fresh measurer so no fallback-font metrics are kept.
 *
 * @param {typeof import('@/state/editorState').initialEditorState} state
 * @param {string} text the text to lay out (the message, or the placeholder)
 */
export function useTextLayout(state, text) {
  const epoch = useSyncExternalStore(subscribeFontChanges, getFontEpoch, getFontEpoch)
  const [fontsReady, setFontsReady] = useState(false)
  const { fontId, bold, italic } = state

  useEffect(() => {
    let cancelled = false
    const done = () => !cancelled && setFontsReady(true)
    loadFontsForText(text, { fontId, bold, italic }).then(done, done)
    return () => {
      cancelled = true
    }
  }, [text, fontId, bold, italic])

  // A new measurer per font epoch drops every measurement taken with a fallback font.
  const { measurer } = useMemo(() => ({ epoch, measurer: createTextMeasurer() }), [epoch])

  const { color, opacity, shadow, glow } = selectTextStyleOptions(state)
  const style = useMemo(() => createTextStyle({ color, opacity, shadow, glow }), [color, opacity, shadow, glow])

  const settings = selectTextLayoutSettings(state)
  const { align, verticalAlign, maxWidthRatio, maxFontSize, minFontSize, lineSpacing, letterSpacing, safeArea } = settings
  const layout = useMemo(
    () =>
      layoutText({
        text,
        measurer,
        fontForSize: (size) => buildFont({ fontId, bold, italic, size }),
        frame: FRAME,
        settings: { align, verticalAlign, maxWidthRatio, maxFontSize, minFontSize, lineSpacing, letterSpacing, safeArea },
        effectPaddingEm: effectPaddingEm(style),
      }),
    [text, measurer, fontId, bold, italic, style, align, verticalAlign, maxWidthRatio, maxFontSize, minFontSize, lineSpacing, letterSpacing, safeArea],
  )

  return { layout, style, fontsReady }
}

import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  Bold,
  Italic,
  SunMedium,
} from 'lucide-react'
import { hasComplexScript } from '@/animations'
import { ColorField } from '@/components/ui/ColorField'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { Select } from '@/components/ui/Select'
import { Slider } from '@/components/ui/Slider'
import { ToggleButton } from '@/components/ui/ToggleButton'
import {
  GLOW,
  LETTER_SPACING,
  LINE_SPACING,
  TEXT_COLOR_PRESETS,
  TEXT_OPACITY,
  TEXT_SIZE,
  TEXT_WIDTH,
} from '@/config/editor'
import { TEXT_FONTS } from '@/config/fonts'
import styles from './TextStylePanel.module.css'

const FONT_OPTIONS = TEXT_FONTS.map((font) => ({ value: font.id, label: `${font.label} · ${font.mood}` }))

const ALIGN_OPTIONS = [
  { value: 'left', label: 'Left', icon: AlignLeft },
  { value: 'center', label: 'Center', icon: AlignCenter },
  { value: 'right', label: 'Right', icon: AlignRight },
]

const VERTICAL_OPTIONS = [
  { value: 'top', label: 'Top', icon: AlignVerticalJustifyStart },
  { value: 'center', label: 'Middle', icon: AlignVerticalJustifyCenter },
  { value: 'bottom', label: 'Bottom', icon: AlignVerticalJustifyEnd },
]

/**
 * Typography, text effects and text layout.
 *
 * @param {{
 *   state: typeof import('@/state/editorState').initialEditorState,
 *   dispatch: import('react').Dispatch<object>,
 *   layout: import('@/animations/text/textLayout').TextLayout,
 *   previewText: string,
 * }} props
 */
export function TextStylePanel({ state, dispatch, layout, previewText }) {
  const set = (key) => (value) => dispatch({ type: 'setTextOption', key, value })
  const fitted = !layout.empty && layout.fontSize < state.textSize
  const font = TEXT_FONTS.find((f) => f.id === state.fontId)
  const usesFallbackForHindi = hasComplexScript(previewText) && !font?.scripts.includes('devanagari')

  return (
    <div className={styles.panel}>
      <div className={styles.group}>
        <h3 className={styles.groupTitle}>Font</h3>
        <Select
          label="Font family"
          value={state.fontId}
          options={FONT_OPTIONS}
          onChange={set('fontId')}
          hint={usesFallbackForHindi ? `Hindi letters use Noto Sans Devanagari (${font.label} has no Hindi letters).` : undefined}
        />
        <div className={styles.toggles} role="group" aria-label="Font style">
          <ToggleButton pressed={state.bold} onChange={set('bold')} icon={Bold}>
            Bold
          </ToggleButton>
          <ToggleButton pressed={state.italic} onChange={set('italic')} icon={Italic}>
            Italic
          </ToggleButton>
          <ToggleButton pressed={state.textShadow} onChange={set('textShadow')} icon={SunMedium}>
            Shadow
          </ToggleButton>
        </div>
        <Slider
          label="Text size"
          value={state.textSize}
          min={TEXT_SIZE.min}
          max={TEXT_SIZE.max}
          step={TEXT_SIZE.step}
          format={(value) => `${value} px`}
          onChange={(size) => dispatch({ type: 'setTextSize', size })}
          hint={
            layout.overflow
              ? 'Message too long to fit: the last line is shortened. Shorten the message or narrow the spacing.'
              : fitted
                ? `Auto-fitted to ${layout.fontSize} px to stay inside the safe area.`
                : 'Largest size; long messages shrink automatically.'
          }
        />
      </div>

      <div className={styles.group}>
        <h3 className={styles.groupTitle}>Color &amp; effects</h3>
        <ColorField
          label="Text color"
          value={state.textColor}
          presets={TEXT_COLOR_PRESETS}
          onChange={(color) => dispatch({ type: 'setTextColor', color })}
        />
        <Slider
          label="Glow intensity"
          value={state.glow}
          min={GLOW.min}
          max={GLOW.max}
          step={GLOW.step}
          format={(value) => (value === 0 ? 'Off' : `${value}%`)}
          onChange={set('glow')}
        />
        <Slider
          label="Text opacity"
          value={state.textOpacity}
          min={TEXT_OPACITY.min}
          max={TEXT_OPACITY.max}
          step={TEXT_OPACITY.step}
          format={(value) => `${value}%`}
          onChange={set('textOpacity')}
        />
      </div>

      <div className={styles.group}>
        <h3 className={styles.groupTitle}>Layout</h3>
        <SegmentedControl label="Horizontal alignment" size="sm" value={state.textAlign} options={ALIGN_OPTIONS} onChange={set('textAlign')} />
        <SegmentedControl
          label="Vertical position"
          size="sm"
          value={state.verticalAlign}
          options={VERTICAL_OPTIONS}
          onChange={set('verticalAlign')}
        />
        <Slider
          label="Line spacing"
          value={state.lineSpacing}
          min={LINE_SPACING.min}
          max={LINE_SPACING.max}
          step={LINE_SPACING.step}
          format={(value) => `${value.toFixed(2)}×`}
          onChange={set('lineSpacing')}
        />
        <Slider
          label="Letter spacing"
          value={state.letterSpacing}
          min={LETTER_SPACING.min}
          max={LETTER_SPACING.max}
          step={LETTER_SPACING.step}
          format={(value) => `${value} px`}
          onChange={set('letterSpacing')}
          hint={
            state.letterSpacing > 0 && hasComplexScript(previewText)
              ? 'Not applied to Hindi lines: spacing letters apart would break joined letters.'
              : undefined
          }
        />
        <Slider
          label="Text width"
          value={state.textWidth}
          min={TEXT_WIDTH.min}
          max={TEXT_WIDTH.max}
          step={TEXT_WIDTH.step}
          format={(value) => `${value}%`}
          onChange={set('textWidth')}
          hint="Share of the safe area the text may use before wrapping."
        />
      </div>
    </div>
  )
}

import { ColorField } from '@/components/ui/ColorField'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { Slider } from '@/components/ui/Slider'
import { DURATION, SPEED_OPTIONS, TEXT_COLOR_PRESETS, TEXT_SIZE } from '@/config/editor'
import { BackgroundPicker } from './BackgroundPicker'
import styles from './CustomizationPanel.module.css'

const SPEED_CHOICES = SPEED_OPTIONS.map((speed) => ({ value: speed, label: `${speed}×` }))

/**
 * Text, motion and background settings.
 * @param {{ state: typeof import('@/state/editorState').initialEditorState, dispatch: import('react').Dispatch<object> }} props
 */
export function CustomizationPanel({ state, dispatch }) {
  return (
    <div className={styles.panel}>
      <div className={styles.group}>
        <h3 className={styles.groupTitle}>Text</h3>
        <ColorField
          label="Text color"
          value={state.textColor}
          presets={TEXT_COLOR_PRESETS}
          onChange={(color) => dispatch({ type: 'setTextColor', color })}
        />
        <Slider
          label="Text size"
          value={state.textSize}
          min={TEXT_SIZE.min}
          max={TEXT_SIZE.max}
          step={TEXT_SIZE.step}
          format={(value) => `${value} px`}
          onChange={(size) => dispatch({ type: 'setTextSize', size })}
        />
      </div>

      <div className={styles.group}>
        <h3 className={styles.groupTitle}>Motion</h3>
        <SegmentedControl
          label="Animation speed"
          size="sm"
          value={state.speed}
          options={SPEED_CHOICES}
          onChange={(speed) => dispatch({ type: 'setSpeed', speed })}
        />
        <Slider
          label="Video duration"
          value={state.durationSeconds}
          min={DURATION.min}
          max={DURATION.max}
          step={DURATION.step}
          format={(value) => `${value} s`}
          onChange={(seconds) => dispatch({ type: 'setDuration', seconds })}
        />
      </div>

      <div className={styles.group}>
        <h3 className={styles.groupTitle}>Background</h3>
        <BackgroundPicker background={state.background} dispatch={dispatch} />
        <p className={styles.note}>
          Used by MP4 export. Transparent WebM always exports without a background.
        </p>
      </div>
    </div>
  )
}

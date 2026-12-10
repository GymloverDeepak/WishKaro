import { useId } from 'react'
import { Check, Pipette } from 'lucide-react'
import styles from './ColorField.module.css'

/**
 * Color choice: preset swatches plus a custom color picker.
 *
 * @param {{
 *   label: string,
 *   value: string,
 *   presets: ReadonlyArray<{ name: string, value: string }>,
 *   onChange: (color: string) => void,
 * }} props
 */
export function ColorField({ label, value, presets, onChange }) {
  const id = useId()
  const isCustom = !presets.some((preset) => preset.value === value)
  return (
    <div className={styles.field} role="group" aria-labelledby={`${id}-label`}>
      <div className={styles.row}>
        <span id={`${id}-label`} className={styles.label}>
          {label}
        </span>
        <span className={styles.hex}>{value.toUpperCase()}</span>
      </div>
      <div className={styles.swatches}>
        {presets.map((preset) => {
          const selected = preset.value === value
          return (
            <button
              key={preset.value}
              type="button"
              className={styles.swatch}
              style={{ '--swatch': preset.value }}
              aria-label={preset.name}
              aria-pressed={selected}
              title={preset.name}
              onClick={() => onChange(preset.value)}
            >
              {selected && <Check className={styles.check} size={16} strokeWidth={3} aria-hidden />}
            </button>
          )
        })}
        <label className={[styles.swatch, styles.custom].join(' ')} style={{ '--swatch': value }} title="Custom color">
          <input
            type="color"
            className={styles.picker}
            value={value}
            aria-label={`Custom ${label.toLowerCase()}`}
            onChange={(event) => onChange(event.target.value)}
          />
          {isCustom ? (
            <Check className={styles.check} size={16} strokeWidth={3} aria-hidden />
          ) : (
            <Pipette size={16} aria-hidden />
          )}
        </label>
      </div>
    </div>
  )
}

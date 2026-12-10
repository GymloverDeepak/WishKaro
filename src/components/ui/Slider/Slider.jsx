import { useId } from 'react'
import styles from './Slider.module.css'

/**
 * Labelled range input with a live value readout.
 *
 * @param {{
 *   label: string,
 *   value: number,
 *   min: number,
 *   max: number,
 *   step?: number,
 *   onChange: (value: number) => void,
 *   format?: (value: number) => string,
 *   hint?: import('react').ReactNode,
 * }} props
 */
export function Slider({ label, value, min, max, step = 1, onChange, format = String, hint }) {
  const id = useId()
  const hintId = `${id}-hint`
  const percent = ((value - min) / (max - min)) * 100
  return (
    <div className={styles.field}>
      <div className={styles.row}>
        <label htmlFor={id} className={styles.label}>
          {label}
        </label>
        <output htmlFor={id} className={styles.value}>
          {format(value)}
        </output>
      </div>
      <input
        id={id}
        type="range"
        className={styles.range}
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={format(value)}
        aria-describedby={hint ? hintId : undefined}
        style={{ '--fill': `${percent}%` }}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      {hint && (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
    </div>
  )
}

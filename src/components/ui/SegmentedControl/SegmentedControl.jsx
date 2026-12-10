import { useId } from 'react'
import styles from './SegmentedControl.module.css'

/**
 * Single-choice control built on real radio inputs (keyboard arrows and
 * screen readers work natively).
 *
 * @template {string | number} T
 * @param {{
 *   label: string,
 *   hideLabel?: boolean,
 *   value: T,
 *   options: Array<{ value: T, label: string, icon?: import('react').ComponentType<{ size?: number, 'aria-hidden'?: boolean }> }>,
 *   onChange: (value: T) => void,
 *   size?: 'md' | 'sm',
 * }} props
 */
export function SegmentedControl({ label, hideLabel = false, value, options, onChange, size = 'md' }) {
  const name = useId()
  return (
    <fieldset className={styles.fieldset}>
      <legend className={hideLabel ? 'visually-hidden' : styles.legend}>{label}</legend>
      <div className={[styles.track, styles[size]].join(' ')}>
        {options.map(({ value: optionValue, label: optionLabel, icon: Icon }) => (
          <label key={optionValue} className={styles.option}>
            <input
              type="radio"
              className={styles.input}
              name={name}
              checked={optionValue === value}
              onChange={() => onChange(optionValue)}
            />
            <span className={styles.face}>
              {Icon && <Icon size={16} aria-hidden />}
              <span className={styles.text}>{optionLabel}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

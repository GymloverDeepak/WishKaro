import { useId } from 'react'
import { ChevronDown } from 'lucide-react'
import styles from './Select.module.css'

/**
 * Labelled native <select>. Native is deliberate: on Android it opens the
 * platform picker, which is the most touch-friendly compact dropdown.
 *
 * @param {{
 *   label: string,
 *   value: string,
 *   options: Array<{ value: string, label: string }>,
 *   onChange: (value: string) => void,
 *   hint?: string,
 *   disabled?: boolean,
 * }} props
 */
export function Select({ label, value, options, onChange, hint, disabled = false }) {
  const id = useId()
  const hintId = `${id}-hint`
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <div className={styles.control}>
        <select
          id={id}
          className={styles.select}
          value={value}
          disabled={disabled}
          aria-describedby={hint ? hintId : undefined}
          onChange={(event) => onChange(event.target.value)}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown className={styles.chevron} size={18} aria-hidden />
      </div>
      {hint && (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
    </div>
  )
}

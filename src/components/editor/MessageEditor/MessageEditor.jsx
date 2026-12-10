import { useId, useRef } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import styles from './MessageEditor.module.css'

// Counter turns amber when this close to the limit.
const NEAR_LIMIT = 15

/**
 * @param {{
 *   value: string,
 *   onChange: (message: string) => void,
 *   maxLength: number,
 *   placeholder: string,
 * }} props
 */
export function MessageEditor({ value, onChange, maxLength, placeholder }) {
  const id = useId()
  const textareaRef = useRef(null)
  const remaining = maxLength - value.length
  const counterState = remaining === 0 ? styles.full : remaining <= NEAR_LIMIT ? styles.near : ''

  const clear = () => {
    onChange('')
    textareaRef.current?.focus()
  }

  return (
    <div className={styles.editor}>
      <label htmlFor={id} className="visually-hidden">
        Your celebration message
      </label>
      <textarea
        ref={textareaRef}
        id={id}
        className={styles.textarea}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        rows={3}
        spellCheck
        enterKeyHint="enter"
        aria-describedby={`${id}-count ${id}-hint`}
        onChange={(event) => onChange(event.target.value)}
      />
      <div className={styles.footer}>
        <p id={`${id}-hint`} className={styles.hint}>
          {value ? 'Press Enter for a new line.' : 'Empty? The preview shows the sample text.'}
        </p>
        <span id={`${id}-count`} className={[styles.counter, counterState].join(' ')} aria-live="polite">
          <span className="visually-hidden">Characters used: </span>
          {value.length} / {maxLength}
        </span>
        <Button variant="ghost" size="sm" icon={X} disabled={!value} onClick={clear}>
          Clear
        </Button>
      </div>
    </div>
  )
}

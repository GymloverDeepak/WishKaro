import styles from './ToggleButton.module.css'

/**
 * On/off button (aria-pressed), e.g. Bold or Italic.
 *
 * @param {{
 *   pressed: boolean,
 *   onChange: (pressed: boolean) => void,
 *   icon?: import('react').ComponentType<{ size?: number, 'aria-hidden'?: boolean }>,
 *   children: import('react').ReactNode,
 * } & Omit<import('react').ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'>} props
 */
export function ToggleButton({ pressed, onChange, icon: Icon, children, className, ...props }) {
  return (
    <button
      type="button"
      className={[styles.toggle, className].filter(Boolean).join(' ')}
      aria-pressed={pressed}
      onClick={() => onChange(!pressed)}
      {...props}
    >
      {Icon && <Icon size={16} aria-hidden />}
      <span>{children}</span>
    </button>
  )
}

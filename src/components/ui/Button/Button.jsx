import styles from './Button.module.css'

/**
 * @param {{ variant?: 'primary' | 'ghost', block?: boolean } & import('react').ButtonHTMLAttributes<HTMLButtonElement>} props
 */
export function Button({ variant = 'primary', block = false, className, type = 'button', ...props }) {
  const classes = [styles.button, styles[variant], block && styles.block, className].filter(Boolean).join(' ')
  return <button type={type} className={classes} {...props} />
}

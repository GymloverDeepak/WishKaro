import styles from './Button.module.css'

/**
 * @param {{
 *   variant?: 'primary' | 'gold' | 'secondary' | 'ghost',
 *   size?: 'md' | 'sm' | 'icon',
 *   block?: boolean,
 *   icon?: import('react').ComponentType<{ size?: number, 'aria-hidden'?: boolean }>,
 * } & import('react').ButtonHTMLAttributes<HTMLButtonElement>} props
 *   For `size="icon"`, pass an `aria-label`.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  block = false,
  icon: Icon,
  className,
  type = 'button',
  children,
  ...props
}) {
  const classes = [styles.button, styles[variant], styles[size], block && styles.block, className]
    .filter(Boolean)
    .join(' ')
  return (
    <button type={type} className={classes} {...props}>
      {Icon && <Icon size={size === 'sm' ? 16 : 20} aria-hidden />}
      {children}
    </button>
  )
}

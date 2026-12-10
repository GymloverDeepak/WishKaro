import { useId } from 'react'
import styles from './Card.module.css'

/**
 * Titled section card used for every editor panel.
 *
 * @param {{
 *   title: string,
 *   icon?: import('react').ComponentType<{ size?: number, 'aria-hidden'?: boolean }>,
 *   action?: import('react').ReactNode,
 *   className?: string,
 *   children: import('react').ReactNode,
 * } & import('react').HTMLAttributes<HTMLElement>} props
 */
export function Card({ title, icon: Icon, action, className, children, ...props }) {
  const titleId = useId()
  return (
    <section className={[styles.card, className].filter(Boolean).join(' ')} aria-labelledby={titleId} {...props}>
      <header className={styles.header}>
        {Icon && (
          <span className={styles.icon}>
            <Icon size={18} aria-hidden />
          </span>
        )}
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        {action && <div className={styles.action}>{action}</div>}
      </header>
      <div className={styles.body}>{children}</div>
    </section>
  )
}

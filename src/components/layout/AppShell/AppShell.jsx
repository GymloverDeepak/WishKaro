import { AppFooter } from '@/components/layout/AppFooter'
import styles from './AppShell.module.css'

/**
 * Page frame: sticky header, main content, footer.
 * @param {{ header: import('react').ReactNode, children: import('react').ReactNode }} props
 */
export function AppShell({ header, children }) {
  return (
    <div className={styles.shell}>
      {header}
      <main className={styles.main}>{children}</main>
      <AppFooter />
    </div>
  )
}

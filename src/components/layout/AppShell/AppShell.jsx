import { APP_NAME } from '@/config/env'
import styles from './AppShell.module.css'

export function AppShell({ children }) {
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <span className={styles.logo} aria-hidden="true" />
        <span className={styles.brand}>{APP_NAME}</span>
      </header>
      <main className={styles.main}>{children}</main>
    </div>
  )
}

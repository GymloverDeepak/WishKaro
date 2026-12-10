import { Settings } from 'lucide-react'
import { BrandLogo } from '@/components/brand/BrandLogo'
import { Button } from '@/components/ui/Button'
import { BRAND } from '@/config/brand'
import styles from './AppHeader.module.css'

/** @param {{ onOpenSettings: () => void }} props */
export function AppHeader({ onOpenSettings }) {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <div className={styles.brand}>
          <BrandLogo size={38} className={styles.logo} />
          <span className={styles.wordmark}>
            <span className={styles.name}>
              Wish<span className={styles.accent}>Karo</span>
            </span>
            <span className={styles.tagline}>{BRAND.tagline}</span>
          </span>
        </div>
        <nav className={styles.nav} aria-label="App">
          <Button variant="secondary" size="icon" icon={Settings} aria-label="Settings" onClick={onOpenSettings} />
        </nav>
      </div>
    </header>
  )
}

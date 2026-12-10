import { Mail, Phone } from 'lucide-react'
import { BrandLogo } from '@/components/brand/BrandLogo'
import { BRAND, CREDITS } from '@/config/brand'
import { APP_VERSION } from '@/config/env'
import styles from './AppFooter.module.css'

const YEAR = new Date().getFullYear()

export function AppFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div className={styles.brand}>
          <BrandLogo size={28} />
          <div>
            <p className={styles.name}>{BRAND.fullName}</p>
            <p className={styles.credit}>
              Design by <strong>{CREDITS.designer}</strong>
            </p>
          </div>
        </div>

        <address className={styles.contacts}>
          <a className={styles.contact} href={`mailto:${CREDITS.email}`}>
            <Mail size={16} aria-hidden />
            <span>{CREDITS.email}</span>
          </a>
          <a className={styles.contact} href={CREDITS.phoneHref}>
            <Phone size={16} aria-hidden />
            <span>{CREDITS.phoneDisplay}</span>
          </a>
        </address>

        <p className={styles.meta}>
          © {YEAR} {BRAND.name} · v{APP_VERSION}
        </p>
      </div>
    </footer>
  )
}

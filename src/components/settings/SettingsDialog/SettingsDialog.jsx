import { useEffect, useId, useRef, useState } from 'react'
import { BatteryMedium, Gauge, RefreshCw, Sparkles, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { BRAND } from '@/config/brand'
import { APP_VERSION } from '@/config/env'
import { PREVIEW_QUALITY } from '@/hooks/usePreviewQuality'
import styles from './SettingsDialog.module.css'

const QUALITY_ICONS = { saver: BatteryMedium, balanced: Gauge, high: Sparkles }
const QUALITY_OPTIONS = Object.entries(PREVIEW_QUALITY).map(([value, { label }]) => ({
  value,
  label,
  icon: QUALITY_ICONS[value],
}))

/**
 * Modal settings sheet (native <dialog>: focus trap, Esc to close).
 *
 * @param {{
 *   open: boolean,
 *   onClose: () => void,
 *   previewQuality: string,
 *   onPreviewQualityChange: (quality: string) => void,
 *   onStartNew: () => void,
 * }} props
 */
export function SettingsDialog({ open, onClose, previewQuality, onPreviewQualityChange, onStartNew }) {
  const dialogRef = useRef(null)
  const titleId = useId()
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  const handleClose = () => {
    setConfirming(false)
    onClose()
  }

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={titleId}
      onClose={handleClose}
      // A click on the backdrop lands on the <dialog> element itself.
      onClick={(event) => event.target === dialogRef.current && handleClose()}
    >
      <div className={styles.sheet}>
        <header className={styles.header}>
          <h2 id={titleId} className={styles.title}>
            Settings
          </h2>
          <Button variant="ghost" size="icon" icon={X} aria-label="Close settings" onClick={handleClose} />
        </header>

        <section className={styles.section}>
          <SegmentedControl
            label="Preview quality"
            size="sm"
            value={previewQuality}
            options={QUALITY_OPTIONS}
            onChange={onPreviewQualityChange}
          />
          <p className={styles.hint}>
            Lower quality saves battery while editing. Exported videos are always full 1080 × 1920.
          </p>
        </section>

        <section className={styles.section}>
          <h3 className={styles.label}>Start over</h3>
          {confirming ? (
            <div className={styles.confirm} role="group" aria-label="Confirm start new design">
              <p className={styles.hint}>This clears your message and resets every setting.</p>
              <div className={styles.confirmActions}>
                <Button variant="secondary" size="sm" onClick={() => setConfirming(false)}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    onStartNew()
                    handleClose()
                  }}
                >
                  Clear everything
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => setConfirming(true)}>
              Start a new design
            </Button>
          )}
        </section>

        <footer className={styles.about}>
          {BRAND.fullName} · v{APP_VERSION}
        </footer>
      </div>
    </dialog>
  )
}

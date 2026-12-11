import { useId } from 'react'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import styles from './ExportButton.module.css'

/**
 * Starts an export. Disabled (with the reason shown) while the format isn't
 * supported here, the fonts are still loading, or an export is running.
 *
 * @param {{ formatLabel: string, onExport?: () => void, unavailableReason?: string | null }} props
 */
export function ExportButton({ formatLabel, onExport, unavailableReason = null }) {
  const noteId = useId()
  const available = typeof onExport === 'function' && !unavailableReason
  return (
    <div className={styles.wrap}>
      <Button variant="gold" block icon={Download} disabled={!available} aria-describedby={noteId} onClick={onExport}>
        Export {formatLabel}
      </Button>
      <p id={noteId} className={styles.note}>
        {unavailableReason ?? 'Renders at full 1080 × 1920, 30 FPS, in the background.'}
      </p>
    </div>
  )
}

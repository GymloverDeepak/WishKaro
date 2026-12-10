import { useId } from 'react'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import styles from './ExportButton.module.css'

/**
 * Starts an export. Video encoding isn't implemented yet, so the button is
 * disabled and says why. Pass `onExport` once the exporter exists.
 *
 * @param {{ formatLabel: string, onExport?: () => void }} props
 */
export function ExportButton({ formatLabel, onExport }) {
  const noteId = useId()
  const available = typeof onExport === 'function'
  return (
    <div className={styles.wrap}>
      <Button variant="gold" block icon={Download} disabled={!available} aria-describedby={noteId} onClick={onExport}>
        Export {formatLabel}
      </Button>
      <p id={noteId} className={styles.note}>
        {available ? 'Renders at full 1080 × 1920.' : 'Video export arrives in the next phase.'}
      </p>
    </div>
  )
}

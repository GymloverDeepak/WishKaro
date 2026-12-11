import { AlertCircle, CheckCircle2, Download, Share2, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import styles from './ExportProgress.module.css'

const STAGE_TEXT = {
  preparing: 'Starting the renderer…',
  fonts: 'Loading fonts…',
  rendering: 'Rendering frames…',
  retrying: 'Re-rendering (the encoder skipped frames)…',
  finalizing: 'Finishing the video file…',
}

const formatSize = (bytes) => (bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} KB`)

/**
 * Export progress, status, cancel, and the finished video's actions.
 *
 * @param {{
 *   exporter: ReturnType<typeof import('@/hooks/useVideoExport').useVideoExport>,
 *   saveLabel: string,
 * }} props `saveLabel`: "Download" on the web, "Save to Movies/WishKaro" on Android
 */
export function ExportProgress({ exporter, saveLabel }) {
  const { status, progress, framesDone, totalFrames, error, result, saved, saving, isActive, canShare } = exporter
  if (status === 'idle') return null
  const percent = Math.round(progress * 100)

  return (
    <div className={styles.panel} data-status={status}>
      {isActive && (
        <>
          <div className={styles.row}>
            <span className={styles.status} role="status" aria-live="polite">
              {STAGE_TEXT[status]}
            </span>
            <span className={styles.count}>
              {status === 'rendering' || status === 'retrying' || status === 'finalizing' ? `${framesDone} / ${totalFrames} frames` : ''}
            </span>
          </div>
          <div
            className={styles.bar}
            role="progressbar"
            aria-label="Export progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
          >
            <span className={styles.fill} style={{ transform: `scaleX(${progress})` }} />
          </div>
          <Button variant="secondary" size="sm" block icon={X} onClick={exporter.cancel}>
            Cancel export
          </Button>
        </>
      )}

      {status === 'done' && result && (
        <>
          <p className={[styles.message, styles.success].join(' ')} role="status">
            <CheckCircle2 size={18} aria-hidden />
            <span>
              Export complete: <strong>{result.filename}</strong> ({result.durationSeconds} s, {formatSize(result.size)})
            </span>
          </p>
          <div className={styles.actions}>
            <Button variant="gold" size="sm" icon={Download} onClick={exporter.save} disabled={saving}>
              {saving ? 'Saving…' : saveLabel}
            </Button>
            {canShare && (
              <Button variant="secondary" size="sm" icon={Share2} onClick={exporter.share}>
                Share
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={exporter.reset}>
              Done
            </Button>
          </div>
          {saved && (
            <p className={styles.hint} role="status">
              {saved.location === 'device' ? `Saved to ${saved.path}` : 'Download started.'}
            </p>
          )}
        </>
      )}

      {status === 'cancelled' && (
        <p className={styles.message} role="status">
          Export cancelled.
        </p>
      )}

      {error && status !== 'cancelled' && (
        <p className={[styles.message, styles.error].join(' ')} role="alert">
          <AlertCircle size={18} aria-hidden />
          <span>{error.message}</span>
        </p>
      )}
    </div>
  )
}

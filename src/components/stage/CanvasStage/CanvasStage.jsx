import { Info, LoaderCircle } from 'lucide-react'
import { OUTPUT_HEIGHT, OUTPUT_WIDTH } from '@/config/output'
import styles from './CanvasStage.module.css'

const pct = (value, total) => `${(value / total) * 100}%`

/**
 * Portrait 9:16 preview surface. The canvas is driven by the engine via
 * `canvasRef` (see useAnimationEngine); everything else here is a DOM
 * overlay and never appears in exported video.
 *
 * @param {{
 *   canvasRef: import('react').RefObject<HTMLCanvasElement>,
 *   transparent: boolean,
 *   isStaticPreview: boolean,
 *   summary: string[],
 *   label: string,
 *   safeArea?: { top: number, right: number, bottom: number, left: number } | null,
 *   fontsLoading?: boolean,
 * }} props `safeArea` (output px) draws the text safe-area guide.
 */
export function CanvasStage({ canvasRef, transparent, isStaticPreview, summary, label, safeArea = null, fontsLoading = false }) {
  return (
    <figure className={[styles.stage, transparent && styles.transparent].filter(Boolean).join(' ')}>
      <canvas ref={canvasRef} className={styles.canvas} role="img" aria-label={label} />

      {safeArea && (
        <div
          className={styles.safeArea}
          aria-hidden="true"
          style={{
            top: pct(safeArea.top, OUTPUT_HEIGHT),
            right: pct(safeArea.right, OUTPUT_WIDTH),
            bottom: pct(safeArea.bottom, OUTPUT_HEIGHT),
            left: pct(safeArea.left, OUTPUT_WIDTH),
          }}
        />
      )}

      <div className={styles.topBar}>
        {isStaticPreview && (
          <span className={styles.badge} title="Animations arrive in a later phase">
            <Info size={14} aria-hidden />
            <span>
              Static preview<span className={styles.badgeMore}> · animation coming soon</span>
            </span>
          </span>
        )}
        {fontsLoading && (
          <span className={styles.loading} role="status">
            <LoaderCircle size={14} aria-hidden />
            Loading fonts…
          </span>
        )}
      </div>

      <figcaption className={styles.caption}>
        <span className={styles.chips}>
          {summary.map((item) => (
            <span key={item} className={styles.chip}>
              {item}
            </span>
          ))}
        </span>
        <span className={styles.size}>
          {OUTPUT_WIDTH} × {OUTPUT_HEIGHT}
          {transparent && ' · transparent'}
        </span>
      </figcaption>
    </figure>
  )
}

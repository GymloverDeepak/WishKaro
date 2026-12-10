import { Info } from 'lucide-react'
import { OUTPUT_HEIGHT, OUTPUT_WIDTH } from '@/config/output'
import styles from './CanvasStage.module.css'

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
 * }} props
 */
export function CanvasStage({ canvasRef, transparent, isStaticPreview, summary, label }) {
  return (
    <figure className={[styles.stage, transparent && styles.transparent].filter(Boolean).join(' ')}>
      <canvas ref={canvasRef} className={styles.canvas} role="img" aria-label={label} />

      <div className={styles.topBar}>
        {isStaticPreview && (
          <span className={styles.badge} title="Animations arrive in a later phase">
            <Info size={14} aria-hidden />
            <span>
              Static preview<span className={styles.badgeMore}> · animation coming soon</span>
            </span>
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

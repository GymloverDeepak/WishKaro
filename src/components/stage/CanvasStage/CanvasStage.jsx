import { useRef } from 'react'
import { OUTPUT_HEIGHT, OUTPUT_WIDTH } from '@/config/output'
import { useAnimationEngine } from '@/hooks/useAnimationEngine'
import styles from './CanvasStage.module.css'

// Preview renders at half resolution; export always uses full 1080 × 1920.
const PREVIEW_PIXEL_SCALE = 0.5

/**
 * Portrait 9:16 preview surface. Renders `scene` through the shared engine;
 * with no scene it shows the empty stage.
 */
export function CanvasStage({ scene = null, label }) {
  const canvasRef = useRef(null)
  useAnimationEngine(canvasRef, scene, { pixelScale: PREVIEW_PIXEL_SCALE })

  return (
    <figure className={styles.stage}>
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        role="img"
        aria-label={label ?? 'Animation preview'}
      />
      <figcaption className={styles.caption}>
        {OUTPUT_WIDTH} × {OUTPUT_HEIGHT}
      </figcaption>
    </figure>
  )
}

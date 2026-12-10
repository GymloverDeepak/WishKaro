import { useEffect, useRef } from 'react'
import { Layers, Pause, Play, RotateCcw, Square, SquareDashed } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import styles from './PreviewControls.module.css'

const MODE_OPTIONS = [
  { value: 'background', label: 'Background', icon: Square },
  { value: 'transparent', label: 'Transparent', icon: Layers },
]

const formatTime = (seconds) => {
  const s = Math.max(0, Math.floor(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/**
 * @param {{
 *   player: ReturnType<typeof import('@/hooks/useAnimationEngine').useAnimationEngine>,
 *   previewMode: 'background' | 'transparent',
 *   onPreviewModeChange: (mode: 'background' | 'transparent') => void,
 *   showSafeArea: boolean,
 *   onShowSafeAreaChange: (show: boolean) => void,
 * }} props
 */
export function PreviewControls({ player, previewMode, onPreviewModeChange, showSafeArea, onShowSafeAreaChange }) {
  const { isPlaying, play, pause, replay, subscribe } = player
  const fillRef = useRef(null)
  const timeRef = useRef(null)
  const barRef = useRef(null)

  // Updated straight from the engine every frame, without React re-renders.
  useEffect(
    () =>
      subscribe(({ time, duration }) => {
        const ratio = Number.isFinite(duration) && duration > 0 ? Math.min(1, time / duration) : 0
        if (fillRef.current) fillRef.current.style.transform = `scaleX(${ratio})`
        if (timeRef.current) timeRef.current.textContent = `${formatTime(time)} / ${formatTime(duration)}`
        barRef.current?.setAttribute('aria-valuenow', String(Math.round(ratio * 100)))
      }),
    [subscribe],
  )

  return (
    <div className={styles.controls}>
      <div className={styles.transport}>
        <Button
          variant="primary"
          size="icon"
          icon={isPlaying ? Pause : Play}
          aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
          onClick={isPlaying ? pause : play}
        />
        <Button variant="secondary" size="icon" icon={RotateCcw} aria-label="Replay from start" onClick={replay} />
        <div className={styles.timeline}>
          <div
            ref={barRef}
            className={styles.bar}
            role="progressbar"
            aria-label="Preview progress"
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <span ref={fillRef} className={styles.fill} />
          </div>
          <span ref={timeRef} className={styles.time}>
            0:00 / 0:00
          </span>
        </div>
        <Button
          variant="secondary"
          size="icon"
          icon={SquareDashed}
          className={showSafeArea ? styles.active : undefined}
          aria-label="Show text safe area"
          aria-pressed={showSafeArea}
          onClick={() => onShowSafeAreaChange(!showSafeArea)}
        />
      </div>
      <SegmentedControl
        label="Preview background"
        hideLabel
        size="sm"
        value={previewMode}
        options={MODE_OPTIONS}
        onChange={onPreviewModeChange}
      />
    </div>
  )
}

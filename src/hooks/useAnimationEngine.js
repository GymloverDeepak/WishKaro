import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimationEngine } from '@/animations'
import { DISPLAY_FONT_FAMILY, DISPLAY_FONT_WEIGHT } from '@/config/fonts'

/**
 * Bind an AnimationEngine to a canvas for the component's lifetime and keep
 * it in sync with the given scene and playback settings.
 *
 * Per-frame progress is delivered through `subscribe` (not React state) so
 * the timeline can update every frame without re-rendering the page.
 *
 * @param {import('react').RefObject<HTMLCanvasElement>} canvasRef
 * @param {{
 *   scene: import('@/animations/engine/scene').Scene | null,
 *   background: import('@/animations/engine/background').Background,
 *   speed: number,
 *   durationSeconds: number,
 *   pixelScale: number,
 * }} options
 */
export function useAnimationEngine(canvasRef, { scene, background, speed, durationSeconds, pixelScale }) {
  const engineRef = useRef(null)
  // Listeners live here, not on the engine: child components subscribe in
  // their effects, which run before this (parent) hook creates the engine.
  const listenersRef = useRef(new Set())
  const [isPlaying, setIsPlaying] = useState(false)
  const initial = useRef({ background, pixelScale })

  useEffect(() => {
    const engine = new AnimationEngine(canvasRef.current, initial.current)
    engineRef.current = engine
    const unsubscribe = engine.subscribe((state) => {
      setIsPlaying(state.isPlaying) // no re-render unless it actually changed
      for (const listener of listenersRef.current) listener(state)
    })
    engine.play()

    // Canvas text doesn't trigger web-font loading by itself; repaint once it's ready.
    document.fonts?.load(`${DISPLAY_FONT_WEIGHT} 100px ${DISPLAY_FONT_FAMILY}`).then(
      () => engine.redraw(),
      () => {},
    )

    return () => {
      unsubscribe()
      engine.destroy()
      engineRef.current = null
    }
  }, [canvasRef])

  useEffect(() => engineRef.current?.setScene(scene), [scene])
  useEffect(() => engineRef.current?.setBackground(background), [background])
  useEffect(() => engineRef.current?.setSpeed(speed), [speed])
  useEffect(() => engineRef.current?.setLoopDuration(durationSeconds), [durationSeconds])
  useEffect(() => engineRef.current?.setPixelScale(pixelScale), [pixelScale])

  const play = useCallback(() => engineRef.current?.play(), [])
  const pause = useCallback(() => engineRef.current?.pause(), [])
  const replay = useCallback(() => engineRef.current?.replay(), [])
  /** @param {(state: import('@/animations/engine/AnimationEngine').PlaybackState) => void} listener */
  const subscribe = useCallback((listener) => {
    listenersRef.current.add(listener)
    return () => listenersRef.current.delete(listener)
  }, [])

  return { isPlaying, play, pause, replay, subscribe }
}

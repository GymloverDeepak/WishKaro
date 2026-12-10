import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimationEngine } from '@/animations'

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
    // Development only (compiled out of production builds): lets browser
    // tests inspect the live scene, e.g. render its text layer on its own.
    if (import.meta.env.DEV) canvasRef.current.__wishkaroEngine = engine
    const unsubscribe = engine.subscribe((state) => {
      setIsPlaying(state.isPlaying) // no re-render unless it actually changed
      for (const listener of listenersRef.current) listener(state)
    })
    engine.play()

    // Stop rendering while the preview is scrolled out of view or the app is
    // in the background (saves battery on phones); play/pause state is kept.
    let onScreen = true
    const sync = () => engine.setSuspended(!onScreen || document.visibilityState === 'hidden')
    const observer =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver(([entry]) => {
            onScreen = entry.isIntersecting
            sync()
          })
        : null
    observer?.observe(canvasRef.current)
    document.addEventListener('visibilitychange', sync)

    return () => {
      observer?.disconnect()
      document.removeEventListener('visibilitychange', sync)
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

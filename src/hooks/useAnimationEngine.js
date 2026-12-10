import { useEffect, useRef } from 'react'
import { AnimationEngine } from '@/animations'

/**
 * Bind an AnimationEngine to a canvas for the component's lifetime and
 * keep it in sync with `scene`. The loop only runs while a scene is set.
 *
 * @param {import('react').RefObject<HTMLCanvasElement>} canvasRef
 * @param {import('@/animations/engine/scene').Scene | null} scene
 * @param {{ pixelScale?: number, background?: string }} [options] read on mount only
 */
export function useAnimationEngine(canvasRef, scene, options) {
  const engineRef = useRef(null)
  const initialOptions = useRef(options)

  useEffect(() => {
    const engine = new AnimationEngine(canvasRef.current, initialOptions.current)
    engineRef.current = engine
    return () => {
      engine.destroy()
      engineRef.current = null
    }
  }, [canvasRef])

  useEffect(() => {
    const engine = engineRef.current
    if (!engine) return
    // Stop before clearing so the idle background repaint isn't skipped.
    if (!scene) engine.stop()
    engine.setScene(scene)
    if (scene) engine.start()
  }, [scene])

  return engineRef
}

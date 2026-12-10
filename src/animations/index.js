// Public API of the animation engine. Import from '@/animations' only.
export { AnimationEngine } from './engine/AnimationEngine'
export { drawBackground } from './engine/background'
export { renderFrames } from './engine/renderFrames'
export { drawFrame } from './engine/scene'
export { createStaticPreviewScene } from './scenes/staticPreview'
export { layoutText } from './text/layoutText'
export {
  CATEGORIES,
  EFFECTS,
  getCategory,
  getCompatibleEffects,
  getEffect,
  getStyle,
} from './registry'

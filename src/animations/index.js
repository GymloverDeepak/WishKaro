// Public API of the animation engine. Import from '@/animations' only.
export { AnimationEngine } from './engine/AnimationEngine'
export { drawBackground } from './engine/background'
export { renderFrames } from './engine/renderFrames'
export { drawFrame } from './engine/scene'
export { createCelebrationScene } from './core/celebrationScene'
export { EFFECT_MOTIONS, getEffectMotion } from './core/effects'
export { createTextAnimator } from './core/textAnimator'
export { createTimeline, PHASES } from './core/timeline'
export { createStaticPreviewScene } from './scenes/staticPreview'
export {
  areFontsLoadedFor,
  buildFont,
  getFontEpoch,
  loadFontsForText,
  subscribeFontChanges,
} from './text/fontManager'
export { DEFAULT_LAYOUT_SETTINGS, layoutText } from './text/textLayout'
export { createMeasureContext, createTextMeasurer } from './text/textMeasurement'
export { drawText } from './text/textRenderer'
export { createTextStyle, effectPaddingEm, TEXT_STYLE_PRESETS } from './text/textStyles'
export { graphemes, hasComplexScript, hasDevanagari, normalizeText } from './text/textUtils'
export {
  allCombinations,
  CATEGORIES,
  EFFECTS,
  getCategory,
  getCompatibleEffects,
  getEffect,
  getStyle,
} from './registry'

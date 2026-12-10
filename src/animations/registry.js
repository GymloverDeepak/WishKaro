/**
 * Catalogue of animation types. Each entry gets a `createScene` factory
 * (returning a Scene, see engine/scene.js) when it is implemented; entries
 * without one are planned and must not be offered in the UI.
 */
export const ANIMATION_TYPES = Object.freeze([
  { id: 'fireworks-explosion', name: 'Fireworks Explosion', createScene: null },
  { id: 'golden-sparkles', name: 'Golden Sparkles', createScene: null },
  { id: 'celebration-crackers', name: 'Celebration Crackers', createScene: null },
  { id: 'heart-fireworks', name: 'Heart Fireworks', createScene: null },
  { id: 'neon-text', name: 'Neon Text', createScene: null },
  { id: 'birthday', name: 'Birthday Celebration', createScene: null },
  { id: 'anniversary', name: 'Anniversary Celebration', createScene: null },
  { id: 'christmas', name: 'Christmas Celebration', createScene: null },
  { id: 'congratulations', name: 'Congratulations', createScene: null },
])

export const getAvailableAnimations = () => ANIMATION_TYPES.filter((type) => type.createScene)

export const getAnimationById = (id) => ANIMATION_TYPES.find((type) => type.id === id) ?? null

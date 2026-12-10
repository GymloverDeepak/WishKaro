/**
 * Animation catalogue: categories → visual styles → compatible effects.
 *
 * This is the single source of truth for what the editor offers. When a
 * style gets a renderer, give it a `createScene` factory (returning a
 * Scene, see engine/scene.js); until then the preview shows the static
 * text placeholder for it.
 */

export const EFFECTS = Object.freeze([
  { id: 'float-assemble', name: 'Float & Assemble' },
  { id: 'fly-formation', name: 'Fly In Formation' },
  { id: 'pop-reveal', name: 'Pop Reveal' },
  { id: 'rise-up', name: 'Rise Up' },
  { id: 'spiral-formation', name: 'Spiral Formation' },
  { id: 'explosion-reveal', name: 'Explosion Reveal' },
  { id: 'fade-in', name: 'Fade In' },
  { id: 'zoom-reveal', name: 'Zoom Reveal' },
])

// Shorthands keep the compatibility table below readable.
const FLOAT = 'float-assemble'
const FLY = 'fly-formation'
const POP = 'pop-reveal'
const RISE = 'rise-up'
const SPIRAL = 'spiral-formation'
const EXPLODE = 'explosion-reveal'
const FADE = 'fade-in'
const ZOOM = 'zoom-reveal'

const style = (id, name, effects) => ({ id, name, effects, createScene: null })

export const CATEGORIES = Object.freeze([
  {
    id: 'fireworks',
    name: 'Fireworks',
    styles: [
      style('classic-fireworks', 'Classic Fireworks', [EXPLODE, RISE, POP, FADE, ZOOM]),
      style('golden-fireworks', 'Golden Fireworks', [EXPLODE, RISE, FADE, ZOOM]),
      style('colorful-fireworks', 'Colorful Fireworks', [EXPLODE, RISE, POP, SPIRAL]),
      style('heart-fireworks', 'Heart Fireworks', [EXPLODE, POP, ZOOM, FADE]),
      style('sparkler-fireworks', 'Sparkler Fireworks', [SPIRAL, RISE, FADE]),
    ],
  },
  {
    id: 'balloons',
    name: 'Balloons',
    styles: [
      style('letter-balloons', 'Letter Balloons', [FLOAT, RISE, FLY, POP]),
      style('round-balloons', 'Round Balloons', [RISE, FLOAT, POP]),
      style('heart-balloons', 'Heart Balloons', [FLOAT, RISE, POP]),
      style('golden-balloons', 'Golden Balloons', [FLOAT, RISE, FLY, POP]),
      style('pastel-balloons', 'Pastel Balloons', [FLOAT, RISE, FADE]),
      style('rainbow-balloons', 'Rainbow Balloons', [RISE, FLOAT, FLY, POP]),
    ],
  },
  {
    id: 'clouds',
    name: 'Clouds',
    styles: [
      style('white-fluffy-clouds', 'White Fluffy Clouds', [FADE, FLOAT, ZOOM]),
      style('golden-clouds', 'Golden Clouds', [FADE, FLOAT, RISE]),
      style('dreamy-pink-clouds', 'Dreamy Pink Clouds', [FADE, FLOAT, ZOOM]),
      style('storm-clouds', 'Storm Clouds', [FADE, EXPLODE, ZOOM]),
      style('fog-reveal', 'Fog Reveal', [FADE, ZOOM]),
    ],
  },
  {
    id: 'nature',
    name: 'Nature',
    styles: [
      style('flower-bloom', 'Flower Bloom', [POP, RISE, SPIRAL, FADE]),
      style('falling-leaves', 'Falling Leaves', [FLOAT, FLY, FADE]),
      style('green-forest', 'Green Forest', [RISE, FADE, ZOOM]),
      style('rose-petals', 'Rose Petals', [FLOAT, SPIRAL, FLY, FADE]),
      style('magical-garden', 'Magical Garden', [SPIRAL, POP, RISE, FADE]),
    ],
  },
  {
    id: 'golden-glitter',
    name: 'Golden Glitter',
    styles: [
      style('gold-dust', 'Gold Dust', [FLOAT, SPIRAL, FADE, EXPLODE]),
      style('diamond-sparkles', 'Diamond Sparkles', [POP, FADE, ZOOM, EXPLODE]),
      style('shimmer-reveal', 'Shimmer Reveal', [FADE, ZOOM]),
      style('glitter-explosion', 'Glitter Explosion', [EXPLODE, SPIRAL, POP]),
    ],
  },
  {
    id: 'neon-lights',
    name: 'Neon Lights',
    styles: [
      style('neon-glow', 'Neon Glow', [FADE, ZOOM, POP]),
      style('laser-reveal', 'Laser Reveal', [FLY, ZOOM, FADE]),
      style('electric-text', 'Electric Text', [POP, EXPLODE, ZOOM]),
      style('rainbow-neon', 'Rainbow Neon', [FADE, SPIRAL, ZOOM]),
    ],
  },
  {
    id: 'romantic-hearts',
    name: 'Romantic Hearts',
    styles: [
      style('floating-hearts', 'Floating Hearts', [FLOAT, RISE, FLY, FADE]),
      style('heart-explosion', 'Heart Explosion', [EXPLODE, POP, ZOOM]),
      style('rose-hearts', 'Rose Hearts', [FLOAT, RISE, SPIRAL, FADE]),
      style('love-particles', 'Love Particles', [FLOAT, SPIRAL, EXPLODE, FADE]),
    ],
  },
  {
    id: 'butterflies',
    name: 'Butterflies',
    styles: [
      style('colorful-butterflies', 'Colorful Butterflies', [FLY, FLOAT, SPIRAL, FADE]),
      style('golden-butterflies', 'Golden Butterflies', [FLY, FLOAT, RISE]),
      style('fairy-wings', 'Fairy Wings', [FADE, SPIRAL, FLOAT]),
      style('butterfly-swarm', 'Butterfly Swarm', [FLY, SPIRAL, EXPLODE]),
    ],
  },
])

export const getCategory = (categoryId) => CATEGORIES.find((c) => c.id === categoryId) ?? null

export const getStyle = (categoryId, styleId) => getCategory(categoryId)?.styles.find((s) => s.id === styleId) ?? null

export const getEffect = (effectId) => EFFECTS.find((e) => e.id === effectId) ?? null

/** Effects compatible with a style, in the style's preferred order. */
export const getCompatibleEffects = (categoryId, styleId) =>
  (getStyle(categoryId, styleId)?.effects ?? []).map(getEffect).filter(Boolean)

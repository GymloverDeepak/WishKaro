// Limits and choices for editor controls. Text size is in output pixels
// (on the 1080 × 1920 frame), not screen pixels.

export const MESSAGE_MAX_LENGTH = 120
export const MESSAGE_PLACEHOLDER = 'HAPPY BIRTHDAY DEEPAK'

export const TEXT_SIZE = Object.freeze({ min: 60, max: 220, step: 4 })
// Auto-fit never shrinks text below this, however long the message.
export const MIN_FIT_FONT_SIZE = 36
export const LINE_SPACING = Object.freeze({ min: 0.9, max: 2, step: 0.05 })
export const LETTER_SPACING = Object.freeze({ min: 0, max: 24, step: 1 })
export const TEXT_WIDTH = Object.freeze({ min: 50, max: 100, step: 5 }) // % of safe-area width
export const GLOW = Object.freeze({ min: 0, max: 100, step: 5 })
export const TEXT_OPACITY = Object.freeze({ min: 10, max: 100, step: 5 })
export const TEXT_ALIGNS = Object.freeze(['left', 'center', 'right'])
export const VERTICAL_ALIGNS = Object.freeze(['top', 'center', 'bottom'])
export const DURATION = Object.freeze({ min: 3, max: 15, step: 1 })
export const SPEED_OPTIONS = Object.freeze([0.5, 0.75, 1, 1.25, 1.5, 2])

export const TEXT_COLOR_PRESETS = Object.freeze([
  { name: 'Gold', value: '#f5c451' },
  { name: 'White', value: '#ffffff' },
  { name: 'Lavender', value: '#c4b5fd' },
  { name: 'Pink', value: '#ff7ab6' },
  { name: 'Cyan', value: '#67e8f9' },
  { name: 'Coral', value: '#ff8a5c' },
])

export const BACKGROUND_COLOR_PRESETS = Object.freeze([
  { name: 'Navy', value: '#0b1026' },
  { name: 'Charcoal', value: '#16171d' },
  { name: 'Plum', value: '#2a0f3d' },
  { name: 'Black', value: '#000000' },
  { name: 'Forest', value: '#0d2818' },
  { name: 'White', value: '#ffffff' },
])

// Uploaded background images are decoded at most this large (cover-fit for
// 1080 × 1920 needs no more) to keep memory low on phones.
export const BACKGROUND_IMAGE_MAX_DIMENSION = 2160
export const BACKGROUND_IMAGE_MAX_BYTES = 20 * 1024 * 1024

// Background presets shared by the editor UI (CSS thumbnails) and the canvas
// renderer, so a preset looks identical in the picker, preview and export.

/** Gradient angles follow CSS `linear-gradient` semantics (0deg = to top, 90deg = to right). */
export const GRADIENT_PRESETS = Object.freeze([
  {
    id: 'midnight',
    name: 'Midnight',
    angle: 180,
    stops: [
      [0, '#0b1026'],
      [0.6, '#1a1446'],
      [1, '#2b1660'],
    ],
  },
  {
    id: 'royal',
    name: 'Royal Purple',
    angle: 160,
    stops: [
      [0, '#1e0b4b'],
      [0.5, '#4c1d95'],
      [1, '#0b0f24'],
    ],
  },
  {
    id: 'sunset',
    name: 'Sunset',
    angle: 180,
    stops: [
      [0, '#2a0f4f'],
      [0.55, '#7b2cbf'],
      [1, '#f59e0b'],
    ],
  },
  {
    id: 'golden-hour',
    name: 'Golden Hour',
    angle: 180,
    stops: [
      [0, '#1a1208'],
      [0.5, '#5b3a0a'],
      [1, '#f5c451'],
    ],
  },
  {
    id: 'rose',
    name: 'Rose',
    angle: 180,
    stops: [
      [0, '#1f0a1e'],
      [0.55, '#6d1d4f'],
      [1, '#f472b6'],
    ],
  },
  {
    id: 'aurora',
    name: 'Aurora',
    angle: 180,
    stops: [
      [0, '#04141f'],
      [0.55, '#0e4d64'],
      [1, '#34d399'],
    ],
  },
])

export const getGradientPreset = (id) => GRADIENT_PRESETS.find((g) => g.id === id) ?? null

/** CSS equivalent of a gradient preset, for thumbnails. */
export const gradientToCss = ({ angle, stops }) =>
  `linear-gradient(${angle}deg, ${stops.map(([offset, color]) => `${color} ${offset * 100}%`).join(', ')})`

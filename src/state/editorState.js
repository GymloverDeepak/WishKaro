import { CATEGORIES, getCategory, getStyle } from '@/animations/registry'
import { getGradientPreset } from '@/config/backgrounds'
import {
  BACKGROUND_COLOR_PRESETS,
  DURATION,
  MESSAGE_MAX_LENGTH,
  SPEED_OPTIONS,
  TEXT_COLOR_PRESETS,
  TEXT_SIZE,
} from '@/config/editor'
import { MP4_FORMAT, WEBM_ALPHA_FORMAT } from '@/export'

/**
 * Editor state: everything the user configures. Pure reducer, no side
 * effects; image resources are released by the hook that owns them.
 *
 * Invariant: categoryId / styleId / effectId always form a valid,
 * compatible combination. Every action that touches one of them goes
 * through `resolveSelection`.
 */

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))
const isHexColor = (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)

/**
 * Turn any (possibly stale or invalid) selection into a valid one, keeping
 * as much of the user's choice as is still compatible.
 */
export function resolveSelection({ categoryId, styleId, effectId }) {
  const category = getCategory(categoryId) ?? CATEGORIES[0]
  const style = category.styles.find((s) => s.id === styleId) ?? category.styles[0]
  const effect = style.effects.includes(effectId) ? effectId : style.effects[0]
  return { categoryId: category.id, styleId: style.id, effectId: effect }
}

export const DEFAULT_CUSTOMIZATION = Object.freeze({
  textColor: TEXT_COLOR_PRESETS[0].value,
  textSize: 120,
  speed: 1,
  durationSeconds: 6,
  background: Object.freeze({
    type: 'gradient', // 'color' | 'gradient' | 'image'
    color: BACKGROUND_COLOR_PRESETS[0].value,
    gradientId: 'midnight',
    image: null, // { bitmap: ImageBitmap, url: string, name: string } | null
  }),
  previewMode: 'background', // 'background' | 'transparent'
  exportFormatId: MP4_FORMAT.id,
})

export const initialEditorState = Object.freeze({
  message: '',
  ...resolveSelection({ categoryId: 'fireworks' }),
  ...DEFAULT_CUSTOMIZATION,
})

const EXPORT_PREVIEW_MODE = {
  [MP4_FORMAT.id]: 'background',
  [WEBM_ALPHA_FORMAT.id]: 'transparent',
}

export function editorReducer(state, action) {
  switch (action.type) {
    case 'setMessage':
      return { ...state, message: String(action.message).slice(0, MESSAGE_MAX_LENGTH) }

    case 'setCategory':
      if (!getCategory(action.categoryId)) return state
      return { ...state, ...resolveSelection({ ...state, categoryId: action.categoryId }) }

    case 'setStyle':
      if (!getStyle(state.categoryId, action.styleId)) return state
      return { ...state, ...resolveSelection({ ...state, styleId: action.styleId }) }

    case 'setEffect':
      if (!getStyle(state.categoryId, state.styleId)?.effects.includes(action.effectId)) return state
      return { ...state, effectId: action.effectId }

    case 'setTextColor':
      return isHexColor(action.color) ? { ...state, textColor: action.color.toLowerCase() } : state

    case 'setTextSize':
      return { ...state, textSize: clamp(Number(action.size) || TEXT_SIZE.min, TEXT_SIZE.min, TEXT_SIZE.max) }

    case 'setSpeed':
      return SPEED_OPTIONS.includes(action.speed) ? { ...state, speed: action.speed } : state

    case 'setDuration':
      return {
        ...state,
        durationSeconds: clamp(Math.round(Number(action.seconds)) || DURATION.min, DURATION.min, DURATION.max),
      }

    case 'setBackgroundType':
      if (!['color', 'gradient', 'image'].includes(action.backgroundType)) return state
      return { ...state, background: { ...state.background, type: action.backgroundType } }

    case 'setBackgroundColor':
      if (!isHexColor(action.color)) return state
      return { ...state, background: { ...state.background, type: 'color', color: action.color.toLowerCase() } }

    case 'setGradient':
      if (!getGradientPreset(action.gradientId)) return state
      return { ...state, background: { ...state.background, type: 'gradient', gradientId: action.gradientId } }

    case 'setBackgroundImage':
      return {
        ...state,
        background: { ...state.background, type: 'image', image: action.image ?? null },
      }

    case 'setPreviewMode':
      if (!['background', 'transparent'].includes(action.mode)) return state
      return { ...state, previewMode: action.mode }

    case 'setExportFormat':
      if (!(action.formatId in EXPORT_PREVIEW_MODE)) return state
      // Preview what the chosen format will contain.
      return { ...state, exportFormatId: action.formatId, previewMode: EXPORT_PREVIEW_MODE[action.formatId] }

    case 'startNew':
      // The hook releases the previous background image when it's dropped here.
      return initialEditorState

    case 'resetCustomization':
      // Keeps the message, the animation selection and the uploaded image.
      return {
        ...state,
        ...DEFAULT_CUSTOMIZATION,
        background: { ...DEFAULT_CUSTOMIZATION.background, image: state.background.image },
      }

    default:
      return state
  }
}

/**
 * Background the engine should draw for this state.
 * @param {typeof initialEditorState} state
 * @param {{ forExport?: 'mp4' | 'webm' }} [options] export ignores the preview mode
 * @returns {import('@/animations/engine/background').Background}
 */
export function selectBackground(state, { forExport } = {}) {
  const transparent = forExport ? forExport === 'webm' : state.previewMode === 'transparent'
  if (transparent) return null

  const { type, color, gradientId, image } = state.background
  if (type === 'gradient') {
    const preset = getGradientPreset(gradientId)
    if (preset) return { type: 'gradient', angle: preset.angle, stops: preset.stops }
  }
  if (type === 'image' && image) return { type: 'image', image: image.bitmap }
  return { type: 'color', color }
}

// --- Persistence ----------------------------------------------------------
// Only plain, serializable settings are saved. The uploaded image is not
// (it lives in memory as an ImageBitmap).

const PERSISTED_KEYS = [
  'message',
  'categoryId',
  'styleId',
  'effectId',
  'textColor',
  'textSize',
  'speed',
  'durationSeconds',
  'previewMode',
  'exportFormatId',
]

export function serializeEditorState(state) {
  const saved = Object.fromEntries(PERSISTED_KEYS.map((key) => [key, state[key]]))
  const { type, color, gradientId } = state.background
  saved.background = { type: type === 'image' ? 'gradient' : type, color, gradientId }
  return saved
}

/** Rebuild state from saved data, validating every field through the reducer. */
export function hydrateEditorState(saved) {
  if (!saved || typeof saved !== 'object') return initialEditorState
  const actions = [
    { type: 'setMessage', message: saved.message ?? '' },
    { type: 'setCategory', categoryId: saved.categoryId },
    { type: 'setStyle', styleId: saved.styleId },
    { type: 'setEffect', effectId: saved.effectId },
    { type: 'setTextColor', color: saved.textColor },
    { type: 'setTextSize', size: saved.textSize ?? DEFAULT_CUSTOMIZATION.textSize },
    { type: 'setSpeed', speed: saved.speed },
    { type: 'setDuration', seconds: saved.durationSeconds ?? DEFAULT_CUSTOMIZATION.durationSeconds },
    { type: 'setBackgroundColor', color: saved.background?.color },
    { type: 'setGradient', gradientId: saved.background?.gradientId },
    { type: 'setBackgroundType', backgroundType: saved.background?.type },
    { type: 'setExportFormat', formatId: saved.exportFormatId },
    { type: 'setPreviewMode', mode: saved.previewMode },
  ]
  return actions.reduce(editorReducer, initialEditorState)
}

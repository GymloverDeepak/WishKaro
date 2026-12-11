import { CATEGORIES, getCategory, getStyle } from '@/animations/registry'
import { getGradientPreset } from '@/config/backgrounds'
import {
  BACKGROUND_COLOR_PRESETS,
  DURATION,
  GLOW,
  LETTER_SPACING,
  LINE_SPACING,
  MESSAGE_MAX_LENGTH,
  MIN_FIT_FONT_SIZE,
  SPEED_OPTIONS,
  TEXT_ALIGNS,
  TEXT_COLOR_PRESETS,
  TEXT_OPACITY,
  TEXT_SIZE,
  TEXT_WIDTH,
  VERTICAL_ALIGNS,
} from '@/config/editor'
import { DEFAULT_FONT_ID, getTextFont } from '@/config/fonts'
import { TEXT_SAFE_AREA } from '@/config/output'
import { GREEN_SCREEN_FORMAT, MP4_FORMAT, WEBM_ALPHA_FORMAT } from '@/export'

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

/** Text appearance (the Text panel). `textSize` is the largest size auto-fit may use. */
export const DEFAULT_TEXT_STYLE = Object.freeze({
  textColor: TEXT_COLOR_PRESETS[0].value,
  textSize: 120,
  fontId: DEFAULT_FONT_ID,
  bold: true,
  italic: false,
  textAlign: 'center',
  verticalAlign: 'center',
  lineSpacing: 1.15,
  letterSpacing: 0,
  textWidth: 100,
  textShadow: false,
  glow: 40,
  textOpacity: 100,
})

// Validators for 'setTextOption': return the normalized value, or undefined to reject.
const bool = (value) => (typeof value === 'boolean' ? value : undefined)
const oneOf = (options) => (value) => (options.includes(value) ? value : undefined)
const ranged =
  ({ min, max, step }) =>
  (value) => {
    if (typeof value !== 'number' && typeof value !== 'string') return undefined
    const n = Number(value)
    if (value === '' || !Number.isFinite(n)) return undefined
    return Number((Math.round(clamp(n, min, max) / step) * step).toFixed(2))
  }

const TEXT_OPTION_RULES = {
  fontId: (value) => (getTextFont(value) ? value : undefined),
  bold: bool,
  italic: bool,
  textAlign: oneOf(TEXT_ALIGNS),
  verticalAlign: oneOf(VERTICAL_ALIGNS),
  lineSpacing: ranged(LINE_SPACING),
  letterSpacing: ranged(LETTER_SPACING),
  textWidth: ranged(TEXT_WIDTH),
  textShadow: bool,
  glow: ranged(GLOW),
  textOpacity: ranged(TEXT_OPACITY),
  showSafeArea: bool,
}

/** Motion, background, preview and export settings (the Customize panel and beyond). */
export const DEFAULT_CUSTOMIZATION = Object.freeze({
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
  ...DEFAULT_TEXT_STYLE,
  ...DEFAULT_CUSTOMIZATION,
  showSafeArea: false, // preview guide only, never exported
})

const EXPORT_PREVIEW_MODE = {
  [MP4_FORMAT.id]: 'background',
  [WEBM_ALPHA_FORMAT.id]: 'transparent',
  // The preview keeps the user's background; the green is export-only.
  [GREEN_SCREEN_FORMAT.id]: 'background',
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

    case 'setTextOption': {
      // Own keys only: '__proto__', 'toString' etc. must not reach the prototype.
      const rule = Object.hasOwn(TEXT_OPTION_RULES, action.key) ? TEXT_OPTION_RULES[action.key] : null
      const value = rule?.(action.value)
      return value === undefined || value === state[action.key] ? state : { ...state, [action.key]: value }
    }

    case 'resetText':
      return { ...state, ...DEFAULT_TEXT_STYLE }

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
      // Motion, background, preview and export settings. Keeps the message,
      // text style, animation selection and the uploaded image.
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

/** Font choice, for font loading and canvas font strings. */
export const selectFontOptions = (state) => ({ fontId: state.fontId, bold: state.bold, italic: state.italic })

/** @returns {Partial<import('@/animations/text/textLayout').LayoutSettings>} */
export const selectTextLayoutSettings = (state) => ({
  align: state.textAlign,
  verticalAlign: state.verticalAlign,
  maxWidthRatio: state.textWidth / 100,
  maxFontSize: state.textSize,
  minFontSize: MIN_FIT_FONT_SIZE,
  lineSpacing: state.lineSpacing,
  letterSpacing: state.letterSpacing,
  safeArea: TEXT_SAFE_AREA,
})

/** Options for createTextStyle. */
export const selectTextStyleOptions = (state) => ({
  color: state.textColor,
  opacity: state.textOpacity / 100,
  shadow: state.textShadow,
  glow: state.glow / 100,
})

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
  ...Object.keys(TEXT_OPTION_RULES),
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
    { type: 'setTextSize', size: saved.textSize ?? DEFAULT_TEXT_STYLE.textSize },
    // Drafts saved before Phase 3 lack these keys; they keep their defaults.
    ...Object.keys(TEXT_OPTION_RULES).map((key) => ({ type: 'setTextOption', key, value: saved[key] })),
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

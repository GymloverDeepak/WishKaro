import { describe, expect, it } from 'vitest'
import { CATEGORIES } from '@/animations/registry'
import {
  DEFAULT_TEXT_STYLE,
  editorReducer as reduce,
  hydrateEditorState,
  initialEditorState as init,
  selectBackground,
  selectTextLayoutSettings,
  selectTextStyleOptions,
  serializeEditorState,
} from '@/state/editorState'

const isValidSelection = (s) => {
  const style = CATEGORIES.find((c) => c.id === s.categoryId)?.styles.find((x) => x.id === s.styleId)
  return !!style && style.effects.includes(s.effectId)
}
const withMessage = reduce(init, { type: 'setMessage', message: 'हर हर महादेव – Happy Birthday Deepak' })
const setText = (state, key, value) => reduce(state, { type: 'setTextOption', key, value })

describe('animation selection', () => {
  it('stays valid across every category / style / effect change and keeps the message', () => {
    for (const category of CATEGORIES) {
      for (const style of category.styles) {
        for (const effect of style.effects) {
          let s = reduce(withMessage, { type: 'setCategory', categoryId: category.id })
          s = reduce(s, { type: 'setStyle', styleId: style.id })
          s = reduce(s, { type: 'setEffect', effectId: effect })
          expect([s.styleId, s.effectId]).toEqual([style.id, effect])
          for (const other of CATEGORIES) {
            const switched = reduce(s, { type: 'setCategory', categoryId: other.id })
            expect(isValidSelection(switched)).toBe(true)
            expect(switched.message).toBe(withMessage.message)
          }
        }
      }
    }
  })
})

describe('text options', () => {
  it('accepts valid values', () => {
    let s = setText(withMessage, 'fontId', 'baloo')
    s = setText(s, 'bold', false)
    s = setText(s, 'italic', true)
    s = setText(s, 'textAlign', 'right')
    s = setText(s, 'verticalAlign', 'bottom')
    s = setText(s, 'lineSpacing', 1.5)
    s = setText(s, 'letterSpacing', 6)
    s = setText(s, 'textWidth', 80)
    s = setText(s, 'textShadow', true)
    s = setText(s, 'glow', 70)
    s = setText(s, 'textOpacity', 60)
    expect(s).toMatchObject({
      fontId: 'baloo',
      bold: false,
      italic: true,
      textAlign: 'right',
      verticalAlign: 'bottom',
      lineSpacing: 1.5,
      letterSpacing: 6,
      textWidth: 80,
      textShadow: true,
      glow: 70,
      textOpacity: 60,
    })
    expect(s.message).toBe(withMessage.message)
  })

  it('rejects invalid values and unknown keys (state unchanged)', () => {
    const invalid = [
      ['fontId', 'comic-sans'],
      ['bold', 'yes'],
      ['italic', 1],
      ['textAlign', 'justify'],
      ['verticalAlign', 'middle'],
      ['lineSpacing', 'abc'],
      ['lineSpacing', null],
      ['glow', ''],
      ['textOpacity', {}],
      ['__proto__', 1],
      ['message', 'hijack'],
    ]
    for (const [key, value] of invalid) expect(setText(init, key, value), `${key}=${String(value)}`).toBe(init)
  })

  it('clamps and snaps numeric values to their step', () => {
    expect(setText(init, 'lineSpacing', 9).lineSpacing).toBe(2)
    expect(setText(init, 'lineSpacing', 1.234).lineSpacing).toBe(1.25)
    expect(setText(init, 'letterSpacing', -4).letterSpacing).toBe(0)
    expect(setText(init, 'textOpacity', 3).textOpacity).toBe(10)
    expect(setText(init, 'glow', '57').glow).toBe(55)
  })

  it('maps to layout settings and style options', () => {
    const s = setText(setText(init, 'textWidth', 80), 'textOpacity', 50)
    expect(selectTextLayoutSettings(s)).toMatchObject({ maxWidthRatio: 0.8, maxFontSize: 120, align: 'center' })
    expect(selectTextStyleOptions(s)).toMatchObject({ opacity: 0.5, glow: 0.4, color: '#f5c451' })
  })

  it('resetText restores text defaults only; resetCustomization leaves text alone', () => {
    let s = setText(withMessage, 'fontId', 'noto-serif')
    s = reduce(s, { type: 'setSpeed', speed: 2 })
    const textReset = reduce(s, { type: 'resetText' })
    expect(textReset).toMatchObject({ ...DEFAULT_TEXT_STYLE, speed: 2, message: withMessage.message })
    const custReset = reduce(s, { type: 'resetCustomization' })
    expect(custReset).toMatchObject({ fontId: 'noto-serif', speed: 1 })
  })
})

describe('persistence', () => {
  it('round-trips text settings', () => {
    let s = setText(withMessage, 'fontId', 'noto-sans')
    s = setText(s, 'italic', true)
    s = setText(s, 'verticalAlign', 'top')
    s = setText(s, 'showSafeArea', true)
    const restored = hydrateEditorState(JSON.parse(JSON.stringify(serializeEditorState(s))))
    expect(restored).toMatchObject({ message: s.message, fontId: 'noto-sans', italic: true, verticalAlign: 'top', showSafeArea: true })
  })

  it('migrates a Phase 2 draft (no text style keys) with defaults', () => {
    const phase2Draft = {
      message: 'Happy Birthday',
      categoryId: 'balloons',
      styleId: 'golden-balloons',
      effectId: 'rise-up',
      textColor: '#ffffff',
      textSize: 160,
      speed: 1.5,
      durationSeconds: 8,
      previewMode: 'background',
      exportFormatId: 'mp4-h264',
      background: { type: 'color', color: '#2a0f3d', gradientId: 'midnight' },
    }
    const s = hydrateEditorState(phase2Draft)
    expect(s).toMatchObject({ message: 'Happy Birthday', styleId: 'golden-balloons', textColor: '#ffffff', textSize: 160 })
    expect(s).toMatchObject(Object.fromEntries(Object.entries(DEFAULT_TEXT_STYLE).filter(([k]) => !['textColor', 'textSize'].includes(k))))
  })

  it('recovers from corrupted saved settings', () => {
    const corrupt = {
      message: 42,
      categoryId: 'balloons',
      styleId: 'classic-fireworks',
      effectId: 'zzz',
      textSize: 'huge',
      fontId: '<script>',
      bold: 'true',
      textAlign: 99,
      lineSpacing: Infinity,
      glow: NaN,
      textOpacity: -50,
      background: 5,
    }
    const s = hydrateEditorState(corrupt)
    expect(isValidSelection(s)).toBe(true)
    expect(s.fontId).toBe(DEFAULT_TEXT_STYLE.fontId)
    expect(s.bold).toBe(true)
    expect(s.textAlign).toBe('center')
    expect(s.lineSpacing).toBe(DEFAULT_TEXT_STYLE.lineSpacing)
    expect(s.textOpacity).toBe(10)
    expect(s.message).toBe('42')
    expect(hydrateEditorState('garbage')).toBe(init)
    expect(hydrateEditorState(null)).toBe(init)
  })
})

describe('backgrounds and export modes (Phase 2 behaviour kept)', () => {
  it('WebM export selection switches the preview to transparent', () => {
    const s = reduce(withMessage, { type: 'setExportFormat', formatId: 'webm-vp9-alpha' })
    expect(s.previewMode).toBe('transparent')
    expect(selectBackground(s)).toBeNull()
    expect(selectBackground(s, { forExport: 'mp4' })?.type).toBe('gradient')
  })
})

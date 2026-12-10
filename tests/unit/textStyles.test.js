import { describe, expect, it } from 'vitest'
import { createTextStyle, effectPaddingEm, TEXT_STYLE_PRESETS } from '@/animations/text/textStyles'

describe('createTextStyle', () => {
  it('normal text is a single fill layer', () => {
    const style = createTextStyle({ color: '#ffffff' })
    expect(style.layers).toEqual([{ type: 'fill', paint: '#ffffff' }])
    expect(style.opacity).toBe(1)
    expect(effectPaddingEm(style)).toBe(0)
  })

  it('stacks shadow → glow → outline → fill, back to front', () => {
    const style = createTextStyle({ color: '#f5c451', shadow: true, glow: 0.8, outline: { color: '#000' } })
    expect(style.layers.map((l) => l.type)).toEqual(['shadow', 'glow', 'stroke', 'fill'])
    expect(style.layers[1].passes).toBe(2)
  })

  it('glow grows with intensity and reserves matching padding', () => {
    const soft = createTextStyle({ glow: 0.2 })
    const strong = createTextStyle({ glow: 1 })
    expect(strong.layers[0].blurEm).toBeGreaterThan(soft.layers[0].blurEm)
    expect(effectPaddingEm(strong)).toBeGreaterThan(effectPaddingEm(soft))
    expect(effectPaddingEm(createTextStyle({ glow: 0 }))).toBe(0)
  })

  it('gradient fill becomes a linear-gradient paint', () => {
    const style = createTextStyle({ gradient: { angle: 90, stops: [[0, '#fff'], [1, '#000']] } })
    expect(style.layers.at(-1).paint).toMatchObject({ type: 'linear-gradient', angle: 90 })
  })

  it('clamps opacity and glow to 0–1', () => {
    expect(createTextStyle({ opacity: 3 }).opacity).toBe(1)
    expect(createTextStyle({ opacity: -1 }).opacity).toBe(0)
    expect(createTextStyle({ glow: 'bad' }).layers.map((l) => l.type)).toEqual(['fill'])
  })

  it('accepts a custom multi-layer stack', () => {
    const layers = TEXT_STYLE_PRESETS.layered('#f00').layers
    const style = createTextStyle({ layers })
    expect(style.layers).toHaveLength(5)
    expect(effectPaddingEm(style)).toBeGreaterThan(0.3)
  })

  it('every preset builds a valid style', () => {
    for (const [name, preset] of Object.entries(TEXT_STYLE_PRESETS)) {
      const style = createTextStyle(preset('#f5c451'))
      expect(style.layers.length, name).toBeGreaterThan(0)
      expect(style.layers.at(-1).type === 'fill' || name === 'layered', name).toBe(true)
    }
  })
})

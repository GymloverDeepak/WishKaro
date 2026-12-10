import { describe, expect, it } from 'vitest'
import { layoutText } from '@/animations/text/textLayout'
import { graphemes } from '@/animations/text/textUtils'
import { createFakeMeasurer, fontForSize, FRAME } from './helpers/fakeMeasurer'

const SAFE = { top: 200, right: 80, bottom: 280, left: 80 }
const layout = (text, settings = {}, extra = {}) =>
  layoutText({ text, measurer: createFakeMeasurer(), fontForSize, frame: FRAME, settings: { safeArea: SAFE, ...settings }, ...extra })

const inkLeft = (line) => line.x - line.inkLeft
const inkRight = (line) => line.x + line.inkRight
const sizeAt = (font) => Number(/(\d+)px/.exec(font)[1])

/** Every visible line lies within the text box, and the block within the frame's safe area. */
function expectInsideBox(result) {
  const { textBox, lines, block } = result
  for (const line of lines.filter((l) => l.text)) {
    expect(inkLeft(line)).toBeGreaterThanOrEqual(textBox.x - 0.5)
    expect(inkRight(line)).toBeLessThanOrEqual(textBox.x + textBox.width + 0.5)
  }
  expect(block.y).toBeGreaterThanOrEqual(textBox.y - 0.5)
  expect(block.y + block.height).toBeLessThanOrEqual(textBox.y + textBox.height + 0.5)
  expect(textBox.x).toBeGreaterThanOrEqual(SAFE.left)
  expect(textBox.x + textBox.width).toBeLessThanOrEqual(FRAME.width - SAFE.right)
}

describe('wrapping', () => {
  it('keeps a short message on one line at the maximum size', () => {
    const r = layout('Happy Birthday', { maxFontSize: 100 })
    expect(r.lines.map((l) => l.text)).toEqual(['Happy Birthday'])
    expect(r.fontSize).toBe(100)
    expect(r.overflow).toBe(false)
  })

  it('wraps at spaces within the safe width', () => {
    const r = layout('Happy Birthday Deepak, have a wonderful year ahead', { maxFontSize: 120 })
    expect(r.lines.length).toBeGreaterThan(1)
    expectInsideBox(r)
    expect(r.lines.map((l) => l.text).join(' ')).toBe('Happy Birthday Deepak, have a wonderful year ahead')
  })

  it('wraps Hindi at spaces without splitting words', () => {
    const text = 'आपको सफलता और खुशियाँ मिलें'
    const r = layout(text, { maxFontSize: 220 })
    const words = text.split(' ')
    for (const line of r.lines) for (const word of line.text.split(' ')) expect(words).toContain(word)
    expectInsideBox(r)
  })

  it('wraps mixed Hindi + English at spaces', () => {
    const text = 'हर हर महादेव – Happy Birthday Deepak'
    const r = layout(text, { maxFontSize: 200 })
    expect(r.lines.map((l) => l.text).join(' ')).toBe(text)
    expectInsideBox(r)
  })

  it('preserves explicit line breaks and blank lines', () => {
    const r = layout('Happy\n\nBirthday', { maxFontSize: 80 })
    expect(r.lines.map((l) => l.text)).toEqual(['Happy', '', 'Birthday'])
  })

  it('preserves internal spacing', () => {
    const r = layout('A  B', { maxFontSize: 80 })
    expect(r.lines[0].text).toBe('A  B')
  })

  it('breaks an over-long Hindi word only between grapheme clusters', () => {
    const word = 'जन्मदिनकीहार्दिकशुभकामनाएँक्षत्रिय'.repeat(3)
    const r = layout(word, { maxFontSize: 200, minFontSize: 120 })
    expect(r.lines.length).toBeGreaterThan(1)
    expect(r.lines.map((l) => l.text).join('')).toBe(word)
    expect(r.lines.flatMap((l) => graphemes(l.text))).toEqual(graphemes(word))
    expectInsideBox(r)
  })

  it('prefers punctuation break points in long tokens', () => {
    const r = layout('wishkaro-celebration-maker-for-everyone', { maxFontSize: 100, minFontSize: 100 })
    expect(r.lines.length).toBeGreaterThan(1)
    for (const line of r.lines.slice(0, -1)) expect(line.text.endsWith('-')).toBe(true)
  })

  it('never splits emoji sequences', () => {
    const text = '👨‍👩‍👧'.repeat(30)
    const r = layout(text, { maxFontSize: 120, minFontSize: 120 })
    expect(r.lines.flatMap((l) => graphemes(l.text))).toEqual(graphemes(text))
  })
})

describe('auto-fit font size', () => {
  it('shrinks long messages to fit and uses the largest size that fits', () => {
    const text = 'जन्मदिन की हार्दिक शुभकामनाएँ, आपको सफलता और खुशियाँ मिलें, जिंदगी में हमेशा खुश रहो ❤️'
    const r = layout(text, { maxFontSize: 220 })
    expect(r.fontSize).toBeLessThan(220)
    expect(r.overflow).toBe(false)
    expectInsideBox(r)
    // Forcing one pixel larger overflows, so the result is the maximum that fits.
    const bigger = layout(text, { maxFontSize: r.fontSize + 1, minFontSize: r.fontSize + 1 })
    expect(bigger.overflow).toBe(true)
  })

  it('reserves effect padding (glow/shadow) inside the safe area', () => {
    const plain = layout('Happy Birthday Deepak', { maxFontSize: 220 })
    const glowing = layout('Happy Birthday Deepak', { maxFontSize: 220 }, { effectPaddingEm: 0.4 })
    expect(glowing.textBox.width).toBeLessThan(plain.textBox.width)
    expect(glowing.textBox.x - SAFE.left).toBeCloseTo(0.4 * glowing.fontSize, 5)
    expectInsideBox(glowing)
  })

  it('at the minimum size, truncates with an ellipsis and reports overflow', () => {
    const text = 'Happy Birthday Deepak '.repeat(40)
    const r = layout(text, { maxFontSize: 120, minFontSize: 100 })
    expect(r.overflow).toBe(true)
    expect(r.fontSize).toBe(100)
    expect(r.lines.at(-1).text.endsWith('…')).toBe(true)
    expectInsideBox(r)
  })

  it('narrows the text box with maxWidthRatio, centered in the safe area', () => {
    const r = layout('Happy Birthday', { maxWidthRatio: 0.5, maxFontSize: 60 })
    const safeWidth = FRAME.width - SAFE.left - SAFE.right
    expect(r.textBox.width).toBeCloseTo(safeWidth / 2, 5)
    expect(r.textBox.x - SAFE.left).toBeCloseTo(safeWidth / 4, 5)
  })
})

describe('alignment', () => {
  const text = 'Happy\nBirthday Deepak'

  it('left / center / right align the ink to the box', () => {
    const left = layout(text, { align: 'left', maxFontSize: 80 })
    const right = layout(text, { align: 'right', maxFontSize: 80 })
    const center = layout(text, { align: 'center', maxFontSize: 80 })
    for (const line of left.lines) expect(inkLeft(line)).toBeCloseTo(left.textBox.x, 5)
    for (const line of right.lines) expect(inkRight(line)).toBeCloseTo(right.textBox.x + right.textBox.width, 5)
    const mid = center.textBox.x + center.textBox.width / 2
    for (const line of center.lines) expect((inkLeft(line) + inkRight(line)) / 2).toBeCloseTo(mid, 5)
  })

  it('top / center / bottom position the block vertically', () => {
    const top = layout(text, { verticalAlign: 'top', maxFontSize: 80 })
    const bottom = layout(text, { verticalAlign: 'bottom', maxFontSize: 80 })
    const center = layout(text, { verticalAlign: 'center', maxFontSize: 80 })
    expect(top.block.y).toBeCloseTo(top.textBox.y, 5)
    expect(bottom.block.y + bottom.block.height).toBeCloseTo(bottom.textBox.y + bottom.textBox.height, 5)
    const gapTop = center.block.y - center.textBox.y
    const gapBottom = center.textBox.y + center.textBox.height - (center.block.y + center.block.height)
    expect(gapTop).toBeCloseTo(gapBottom, 5)
  })

  it('spaces lines by lineSpacing × font size', () => {
    const r = layout('A\nB\nC', { lineSpacing: 1.5, maxFontSize: 80 })
    expect(r.lines[1].baseline - r.lines[0].baseline).toBeCloseTo(120, 5)
    expect(r.lines[2].baseline - r.lines[1].baseline).toBeCloseTo(120, 5)
  })
})

describe('letter spacing', () => {
  it('applies to Latin lines only, never to Hindi lines', () => {
    const r = layout('Happy\nनमस्ते', { letterSpacing: 10, maxFontSize: 80 })
    expect(r.lines[0].letterSpacing).toBe(10)
    expect(r.lines[1].letterSpacing).toBe(0)
  })
})

describe('edge cases', () => {
  it('empty and whitespace-only messages produce an empty layout', () => {
    for (const text of ['', '   ', '\n\n']) {
      const r = layout(text)
      expect(r.empty).toBe(true)
      expect(r.lines).toEqual([])
    }
  })

  it('handles maxFontSize below minFontSize safely', () => {
    const r = layout('Hi', { maxFontSize: 20, minFontSize: 40 })
    expect(sizeAt(r.font)).toBe(20)
  })
})

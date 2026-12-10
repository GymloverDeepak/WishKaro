import { describe, expect, it } from 'vitest'
import {
  graphemes,
  hasComplexScript,
  hasDevanagari,
  normalizeText,
  softBreakSegments,
  tokenizeParagraph,
  wordSegments,
} from '@/animations/text/textUtils'

describe('graphemes', () => {
  it('keeps Devanagari conjuncts (संयुक्त अक्षर) and matras together', () => {
    expect(graphemes('क्ष')).toEqual(['क्ष'])
    expect(graphemes('क्षत्रिय')).toEqual(['क्ष', 'त्रि', 'य'])
    expect(graphemes('हार्दिक')).toEqual(['हा', 'र्दि', 'क'])
    expect(graphemes('शुभकामनाएँ')).toEqual(['शु', 'भ', 'का', 'म', 'ना', 'एँ'])
    expect(graphemes('जिंदगी')).toEqual(['जिं', 'द', 'गी'])
  })

  it('keeps emoji sequences whole', () => {
    expect(graphemes('❤️')).toEqual(['❤️'])
    expect(graphemes('👨‍👩‍👧')).toEqual(['👨‍👩‍👧'])
    expect(graphemes('🇮🇳')).toEqual(['🇮🇳'])
  })

  it('round-trips any text', () => {
    for (const text of ['नमस्ते दीपक', 'Happy Birthday', 'हर हर महादेव – Happy', 'जिंदगी में हमेशा खुश रहो ❤️']) {
      expect(graphemes(text).join('')).toBe(text)
    }
  })
})

describe('normalizeText', () => {
  it('applies NFC so equivalent Hindi spellings measure the same', () => {
    // U+0958 (क़) is a composition exclusion: NFC is क + nukta.
    expect(normalizeText('क़')).toBe('क़')
    expect(normalizeText('क़')).toBe('क़')
  })

  it('unifies line endings and keeps spaces', () => {
    expect(normalizeText('a\r\nb\rc  d')).toBe('a\nb\nc  d')
    expect(normalizeText(undefined)).toBe('')
  })
})

describe('script detection', () => {
  it('detects Devanagari and other joining scripts', () => {
    expect(hasDevanagari('Happy हर')).toBe(true)
    expect(hasDevanagari('Happy Birthday ❤️')).toBe(false)
    expect(hasComplexScript('नमस्ते')).toBe(true)
    expect(hasComplexScript('مرحبا')).toBe(true)
    expect(hasComplexScript('Deepak')).toBe(false)
  })
})

describe('segmentation for line breaking', () => {
  it('tokenizes words with the exact preceding whitespace', () => {
    expect(tokenizeParagraph('हर  हर महादेव')).toEqual([
      { space: '', word: 'हर' },
      { space: '  ', word: 'हर' },
      { space: ' ', word: 'महादेव' },
    ])
    expect(tokenizeParagraph('   ')).toEqual([])
  })

  it('soft-breaks after hyphens, dashes, slashes and danda without losing characters', () => {
    expect(softBreakSegments('well-wishes/2026')).toEqual(['well-', 'wishes/', '2026'])
    expect(softBreakSegments('हर।हर')).toEqual(['हर।', 'हर'])
    expect(softBreakSegments('plain')).toEqual(['plain'])
  })

  it('word segments round-trip', () => {
    const text = 'हर हर महादेव – Happy Birthday!'
    expect(wordSegments(text).join('')).toBe(text)
  })
})

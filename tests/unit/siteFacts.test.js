import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CATEGORIES } from '@/animations/registry'
import { ANDROID_VIDEO_FOLDER as EDITOR_VIDEO_FOLDER } from '@/services/videoSaveService'
import { ANDROID_VIDEO_FOLDER, ANIMATION_THEMES, STYLE_COUNT } from '@/site/facts'
import { MIN_ANDROID } from '@/site/release'
import { installFakeCanvas } from './helpers/fakeCanvas'

installFakeCanvas()

// The landing page quotes these instead of importing the editor; keep them true.
describe('landing page facts', () => {
  it('lists the editor animation themes and style count', () => {
    expect(ANIMATION_THEMES).toEqual(CATEGORIES.map((category) => category.name))
    expect(STYLE_COUNT).toBe(CATEGORIES.reduce((sum, category) => sum + category.styles.length, 0))
  })

  it('names the Android save folder the app writes to', () => {
    expect(ANDROID_VIDEO_FOLDER).toBe(EDITOR_VIDEO_FOLDER)
  })

  it('states the minimum Android version the APK supports', () => {
    const gradle = readFileSync(new URL('../../android/variables.gradle', import.meta.url), 'utf8')
    const minSdk = Number(gradle.match(/minSdkVersion = (\d+)/)[1])
    expect(minSdk).toBe(26) // API 26 = Android 8.0
    expect(MIN_ANDROID).toBe('Android 8.0')
  })
})

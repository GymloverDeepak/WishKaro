import { useEffect, useState } from 'react'

const STORAGE_KEY = 'wishkaro:preview-quality:v1'

/** Preview canvas resolution as a fraction of 1080 × 1920. Export is unaffected. */
export const PREVIEW_QUALITY = Object.freeze({
  saver: { label: 'Battery saver', pixelScale: 0.35 },
  balanced: { label: 'Balanced', pixelScale: 0.5 },
  high: { label: 'High', pixelScale: 0.75 },
})

function loadQuality() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved in PREVIEW_QUALITY ? saved : 'balanced'
  } catch {
    return 'balanced'
  }
}

/** @returns {[keyof typeof PREVIEW_QUALITY, (quality: keyof typeof PREVIEW_QUALITY) => void]} */
export function usePreviewQuality() {
  const [quality, setQuality] = useState(loadQuality)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, quality)
    } catch {
      // Not saved; the choice still applies for this session.
    }
  }, [quality])
  return [quality, setQuality]
}

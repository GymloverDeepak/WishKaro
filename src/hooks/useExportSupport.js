import { useEffect, useState } from 'react'
import { EXPORT_FORMATS, isFormatSupported } from '@/export'

/**
 * Checks once whether this device can encode each export format.
 * @returns {Record<string, 'checking' | 'supported' | 'unsupported'>} keyed by format id
 */
export function useExportSupport() {
  const [support, setSupport] = useState(() =>
    Object.fromEntries(EXPORT_FORMATS.map((format) => [format.id, 'checking'])),
  )

  useEffect(() => {
    let cancelled = false
    for (const format of EXPORT_FORMATS) {
      isFormatSupported(format.id).then((ok) => {
        if (!cancelled) setSupport((prev) => ({ ...prev, [format.id]: ok ? 'supported' : 'unsupported' }))
      })
    }
    return () => {
      cancelled = true
    }
  }, [])

  return support
}

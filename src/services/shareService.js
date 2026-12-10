import { Share } from '@capacitor/share'
import { APP_NAME, PUBLIC_SITE_URL } from '@/config/env'
import { writeBlobToCache } from './nativeFileService'
import { isNativePlatform } from './platform'

const shareText = () => (PUBLIC_SITE_URL ? `Made with ${APP_NAME} – ${PUBLIC_SITE_URL}` : `Made with ${APP_NAME}`)

/**
 * Whether this device can share a file of `mimeType` through the OS share sheet.
 * @param {string} mimeType e.g. 'video/mp4'
 */
export function canShareFile(mimeType) {
  if (isNativePlatform()) return true
  const probe = new File([], 'probe', { type: mimeType })
  return typeof navigator.canShare === 'function' && navigator.canShare({ files: [probe] })
}

/**
 * Open the OS share sheet for an exported file.
 * Native: writes the file to the app cache, then shares its URI.
 * Web: uses the Web Share API Level 2 (files).
 *
 * @param {Blob} blob must carry its MIME type (e.g. 'video/webm')
 * @param {string} filename
 * @throws if sharing files is unsupported, or the user cancels (AbortError on web)
 */
export async function shareFile(blob, filename) {
  if (isNativePlatform()) {
    const uri = await writeBlobToCache(blob, filename)
    await Share.share({ title: APP_NAME, text: shareText(), files: [uri] })
    return
  }

  const file = new File([blob], filename, { type: blob.type })
  if (!canShareFile(blob.type)) {
    throw new Error('Sharing this file type is not supported in this browser.')
  }
  await navigator.share({ title: APP_NAME, text: shareText(), files: [file] })
}

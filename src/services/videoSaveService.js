import { Directory } from '@capacitor/filesystem'
import { ExportError } from '@/export'
import { withCopySuffix } from '@/utils/filename'
import { downloadBlob } from './downloadService'
import { nativeFileExists, writeBlob } from './nativeFileService'
import { isNativePlatform } from './platform'

/** Where exported videos are saved on Android (shared storage, visible in the gallery). */
export const ANDROID_VIDEO_FOLDER = 'Movies/WishKaro'

/**
 * Save an exported video for the user.
 *
 * - Web: a normal browser download (the existing flow).
 * - Android: written to Movies/WishKaro through the Capacitor Filesystem
 *   plugin, under a name that doesn't replace an existing file.
 *   Android 13+: no permission needed. Android 11–12: none for files in a
 *   named folder. Android 10 and older: the plugin asks for storage access
 *   (declared in the manifest only up to API 29; API 29 uses the
 *   legacy-storage flag).
 *
 * @param {Blob} blob
 * @param {string} filename
 * @returns {Promise<{ location: 'download' | 'device', path: string }>}
 * @throws {ExportError} 'storage-full' | 'permission-denied' | 'save-failed'
 */
export async function saveVideo(blob, filename) {
  if (!isNativePlatform()) {
    downloadBlob(blob, filename)
    return { location: 'download', path: filename }
  }

  try {
    let name = filename
    for (let n = 2; await nativeFileExists(`${ANDROID_VIDEO_FOLDER}/${name}`, Directory.ExternalStorage); n++) {
      name = withCopySuffix(filename, n)
    }
    const path = `${ANDROID_VIDEO_FOLDER}/${name}`
    await writeBlob(blob, { path, directory: Directory.ExternalStorage, recursive: true })
    return { location: 'device', path }
  } catch (error) {
    throw saveError(error)
  }
}

/** Map a native file-write failure to an explainable error. */
export function saveError(error) {
  const message = String(error?.message ?? error)
  if (/ENOSPC|no space|not enough space|disk full|storage full/i.test(message)) return new ExportError('storage-full', { cause: error })
  if (/permission|denied|EACCES|not allowed/i.test(message)) return new ExportError('permission-denied', { cause: error })
  return new ExportError('save-failed', { cause: error })
}

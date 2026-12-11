import { Directory, Filesystem } from '@capacitor/filesystem'
import { blobToBase64 } from '@/utils/blob'

// Bytes per bridge call. A multiple of 3 keeps each chunk's base64 unpadded;
// small enough that a multi-MB video never exists as one giant JS string.
const CHUNK_BYTES = 3 * 512 * 1024

/**
 * Write a Blob to a native file in chunks (native only).
 * @param {Blob} blob
 * @param {{ path: string, directory: Directory, recursive?: boolean }} target
 * @returns {Promise<string>} file:// URI
 */
export async function writeBlob(blob, { path, directory, recursive = false }) {
  const target = { path, directory }
  // writeFile creates/truncates; appendFile streams the rest.
  const first = await Filesystem.writeFile({ ...target, recursive, data: await blobToBase64(blob.slice(0, CHUNK_BYTES)) })
  for (let offset = CHUNK_BYTES; offset < blob.size; offset += CHUNK_BYTES) {
    await Filesystem.appendFile({ ...target, data: await blobToBase64(blob.slice(offset, offset + CHUNK_BYTES)) })
  }
  return first.uri
}

/**
 * Write a Blob to the app's private cache directory (native only) and
 * return its file URI. The cache is covered by the app's FileProvider,
 * so the URI can be handed to the share sheet or the gallery plugin.
 * No storage permission is needed for app-private storage.
 *
 * @param {Blob} blob
 * @param {string} filename
 * @returns {Promise<string>} file:// URI
 */
export const writeBlobToCache = (blob, filename) => writeBlob(blob, { path: filename, directory: Directory.Cache })

/** Whether a native file exists. */
export async function nativeFileExists(path, directory) {
  try {
    await Filesystem.stat({ path, directory })
    return true
  } catch {
    return false
  }
}

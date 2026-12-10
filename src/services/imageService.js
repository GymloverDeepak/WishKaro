import { BACKGROUND_IMAGE_MAX_BYTES, BACKGROUND_IMAGE_MAX_DIMENSION } from '@/config/editor'

/**
 * Decode a user-selected image file for use as a frame background.
 * Large photos are downscaled on decode (longest side ≤ 2160 px) so a
 * 50 MP camera photo doesn't hold hundreds of MB in memory.
 *
 * @param {File} file
 * @returns {Promise<{ bitmap: ImageBitmap, url: string, name: string }>}
 * @throws {Error} with a user-facing message for invalid files
 */
export async function loadBackgroundImage(file) {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (JPG, PNG or WebP).')
  }
  if (file.size > BACKGROUND_IMAGE_MAX_BYTES) {
    throw new Error('That image is larger than 20 MB. Please choose a smaller one.')
  }

  let bitmap
  try {
    // Decodes with EXIF orientation applied (the default), so phone photos aren't sideways.
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error("This image couldn't be opened. Try a JPG or PNG.")
  }

  const scale = BACKGROUND_IMAGE_MAX_DIMENSION / Math.max(bitmap.width, bitmap.height)
  if (scale < 1) {
    const resized = await createImageBitmap(bitmap, {
      resizeWidth: Math.round(bitmap.width * scale),
      resizeHeight: Math.round(bitmap.height * scale),
      resizeQuality: 'high',
    })
    bitmap.close()
    bitmap = resized
  }

  return { bitmap, url: URL.createObjectURL(file), name: file.name }
}

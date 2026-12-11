import { isMp4Supported, MP4_FORMAT } from '../mp4'
import { CHROMA_GREEN_HEX } from './chromaSafe'

/**
 * Green Screen MP4: the normal H.264 MP4 pipeline, but every frame is the
 * animation composited over pure chroma green (#00FF00) instead of the
 * selected background, with green content shifted to chroma-safe hues
 * (see chromaSafe.js). For editors that can't read alpha video (e.g. VN on
 * Android, which decodes WebM with the platform VP9 decoder and drops alpha):
 * the user removes the green with the editor's Chroma Key.
 */
export const GREEN_SCREEN_FORMAT = Object.freeze({
  id: 'mp4-h264-green',
  label: 'Green Screen MP4',
  container: 'mp4',
  extension: 'mp4',
  mimeType: 'video/mp4',
  codec: MP4_FORMAT.codec,
  alpha: false,
  /** Fixed export background; the user's background choice is ignored. */
  background: CHROMA_GREEN_HEX,
  /** Composite over the key with chroma-safe colours (export worker). */
  chromaKey: true,
  /** Added to the filename so it can't be mistaken for (or overwrite) a normal MP4. */
  filenameTag: 'greenscreen',
})

/** Same encoder as the normal MP4. */
export const isGreenScreenSupported = isMp4Supported

// Output format shared by the live preview and the video exporters.
// Preview and export use the same logical resolution so animations
// are laid out once and look identical in both.

export const OUTPUT_WIDTH = 1080
export const OUTPUT_HEIGHT = 1920
export const OUTPUT_ASPECT = OUTPUT_WIDTH / OUTPUT_HEIGHT

/**
 * Text safe area on the 1080 × 1920 frame: insets keeping text clear of the
 * edges and of the UI that vertical-video apps overlay (profile/caption
 * bar at the bottom, status/progress at the top).
 */
export const TEXT_SAFE_AREA = Object.freeze({ top: 200, right: 80, bottom: 280, left: 80 })

export const EXPORT_DEFAULTS = Object.freeze({
  fps: 30,
  durationSeconds: 5,
  bitrate: 8_000_000, // bits/s; ~5 MB for a 5 s clip
  keyFrameIntervalSeconds: 2,
})

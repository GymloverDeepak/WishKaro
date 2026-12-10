// Output format shared by the live preview and the video exporters.
// Preview and export use the same logical resolution so animations
// are laid out once and look identical in both.

export const OUTPUT_WIDTH = 1080
export const OUTPUT_HEIGHT = 1920
export const OUTPUT_ASPECT = OUTPUT_WIDTH / OUTPUT_HEIGHT

export const EXPORT_DEFAULTS = Object.freeze({
  fps: 30,
  durationSeconds: 5,
  bitrate: 8_000_000, // bits/s; ~5 MB for a 5 s clip
  keyFrameIntervalSeconds: 2,
})

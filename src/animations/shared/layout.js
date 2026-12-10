// Placement helpers for decorations that frame the message.

// Extents of the unit heart curve (see math.heartPoint): x ∈ ±0.94, the top
// notch at y = -0.29, the bottom tip at y = +1.
const HEART_HALF_WIDTH = 0.94
const HEART_NOTCH = 0.29

/**
 * A heart that frames the text block: as large as the message needs, never
 * wider than the frame, and positioned so its top notch sits above the first
 * line instead of cutting through it.
 *
 * @param {{ x: number, y: number, width: number, height: number }} block
 * @param {{ width: number, height: number }} frame
 * @param {{ swell?: number, thickness?: number, gap?: number, pieces?: object[] }} [options]
 *   `swell`: max scale (e.g. a heartbeat); `thickness`: how far the drawn
 *   particles extend from the curve; `gap`: clearance between notch and text;
 *   `pieces`: the animated text pieces, to test each line's real extent
 *   (centred lines are narrower than the block) instead of the whole block.
 * @returns {{ cx: number, cy: number, radius: number, encloses: boolean }}
 *   `encloses`: false when the outline would still cross the text box.
 */
export function heartAroundText(block, frame, { swell = 1, thickness = 0, gap = 40, pieces = [] } = {}) {
  const cx = block.x + block.width / 2
  const clearance = gap + thickness
  const fit = (Math.min(cx, frame.width - cx) - 30 - thickness) / (HEART_HALF_WIDTH * swell)
  // Wide enough for the message, and tall enough that the tip (at +1 radius)
  // reaches well below the last line once the notch sits above the first one.
  const wanted = Math.max(
    Math.max(block.width, block.height * 1.3) * 0.62 + 120,
    (block.height + clearance * 2 + 80) / (1 + HEART_NOTCH),
  )
  const radius = Math.min(wanted, fit)
  // Notch (at -0.29 radius) just above the first line of text.
  const cy = block.y - clearance + HEART_NOTCH * radius * swell
  const boxes = lineBoxes(block, pieces)
  const encloses = boxes.every((box) => heartClearsBox(cx, cy, radius, box, thickness))
  return { cx, cy, radius, encloses }
}

/** One box per laid-out line from its pieces; the whole block without pieces. */
function lineBoxes(block, pieces) {
  if (!pieces.length) return [block]
  const lines = new Map()
  for (const p of pieces) {
    const line = lines.get(p.lineIndex) ?? { left: Infinity, right: -Infinity, cy: p.cy }
    line.left = Math.min(line.left, p.x)
    line.right = Math.max(line.right, p.x + p.width)
    lines.set(p.lineIndex, line)
  }
  const half = block.height / lines.size / 2
  return [...lines.values()].map((l) => ({ x: l.left, y: l.cy - half, width: l.right - l.left, height: half * 2 }))
}

/**
 * Whether the heart outline stays outside the (padded) text box everywhere.
 * A heart narrows toward its tip, so a wide, tall message can't always fit
 * inside one that fits the frame; callers can then choose another shape.
 */
function heartClearsBox(cx, cy, radius, block, pad) {
  const left = block.x - pad
  const right = block.x + block.width + pad
  const top = block.y - pad
  const bottom = block.y + block.height + pad
  for (let i = 0; i < 96; i++) {
    const t = (i / 96) * Math.PI * 2
    const s = Math.sin(t)
    const x = cx + ((16 * s * s * s) / 17) * radius
    const y = cy - ((13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17) * radius
    if (x > left && x < right && y > top && y < bottom) return false
  }
  return true
}

/** Largest horizontal radius around `cx` that stays inside the frame. */
export const fitRadius = (cx, frame, margin = 40) => Math.min(cx, frame.width - cx) - margin

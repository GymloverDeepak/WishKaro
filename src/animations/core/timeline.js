import { clamp, progress, smoothstep } from '../shared/math'

/**
 * Celebration timeline, as fractions of the whole animation:
 *
 *   intro     0.00–0.12  first particles, atmosphere
 *   entrance  0.12–0.35  category elements arrive
 *   reveal    0.15–0.55  the message assembles (effect motion)
 *   climax    0.55–0.80  peak particle activity
 *   hold      0.80–1.00  message settled, gentle ambient motion
 *
 * `total` is in animation seconds (video duration × speed), so the
 * structure always fits the video and speed only changes particle pace.
 */
export const PHASES = Object.freeze({
  intro: [0, 0.12],
  entrance: [0.12, 0.35],
  reveal: [0.15, 0.55],
  climax: [0.55, 0.8],
  hold: [0.8, 1],
})

export function createTimeline(totalSeconds) {
  const total = Math.max(0.5, totalSeconds)
  const at = (fraction) => fraction * total

  return {
    total,
    at,
    revealStart: at(PHASES.reveal[0]),
    revealEnd: at(PHASES.reveal[1]),
    climaxStart: at(PHASES.climax[0]),
    climaxEnd: at(PHASES.climax[1]),
    holdStart: at(PHASES.hold[0]),

    fraction: (t) => clamp(t / total, 0, 1),

    phase(t) {
      const f = t / total
      if (f < PHASES.entrance[0]) return 'intro'
      if (f < PHASES.entrance[1]) return 'entrance'
      if (f < PHASES.climax[0]) return 'reveal'
      if (f < PHASES.hold[0]) return 'climax'
      return 'hold'
    },

    /** Activity level 0–1 for spawn rates: builds up, peaks at the climax, calms in the hold. */
    energy(t) {
      const f = t / total
      const rise = smoothstep(progress(f, 0, PHASES.climax[0]))
      const peak = smoothstep(progress(f, PHASES.climax[0] - 0.05, PHASES.climax[0] + 0.05))
      const calm = smoothstep(progress(f, PHASES.hold[0] - 0.04, PHASES.hold[0] + 0.08))
      return clamp(0.3 + 0.45 * rise + 0.25 * peak - 0.55 * calm, 0.15, 1)
    },
  }
}

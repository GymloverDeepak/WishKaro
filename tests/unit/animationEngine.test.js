import { describe, expect, it } from 'vitest'
import { EFFECT_MOTIONS, EFFECTS } from '@/animations/core/effects'
import { createTimeline, PHASES } from '@/animations/core/timeline'
import { allCombinations, CATEGORIES, getCompatibleEffects } from '@/animations/registry'
import { ParticlePool } from '@/animations/shared/pool'
import { createCelebrationScene } from '@/animations/core/celebrationScene'
import { installFakeCanvas } from './helpers/fakeCanvas'

installFakeCanvas()

const EXPECTED = {
  fireworks: ['Classic Fireworks', 'Golden Fireworks', 'Colorful Fireworks', 'Heart Fireworks', 'Sparkler Fireworks'],
  balloons: ['Letter Balloons', 'Round Balloons', 'Heart Balloons', 'Golden Balloons', 'Pastel Balloons', 'Rainbow Balloons'],
  clouds: ['White Fluffy Clouds', 'Golden Clouds', 'Dreamy Pink Clouds', 'Storm Clouds', 'Fog Reveal'],
  nature: ['Flower Bloom', 'Falling Leaves', 'Green Forest', 'Rose Petals', 'Magical Garden'],
  'golden-glitter': ['Gold Dust', 'Diamond Sparkles', 'Shimmer Reveal', 'Glitter Explosion'],
  'neon-lights': ['Neon Glow', 'Laser Reveal', 'Electric Text', 'Rainbow Neon'],
  'romantic-hearts': ['Floating Hearts', 'Heart Explosion', 'Rose Hearts', 'Love Particles'],
  butterflies: ['Colorful Butterflies', 'Golden Butterflies', 'Fairy Wings', 'Butterfly Swarm'],
}

describe('catalogue', () => {
  it('has all 8 categories and 37 visual styles, each with an animated scene', () => {
    expect(Object.fromEntries(CATEGORIES.map((c) => [c.id, c.styles.map((s) => s.name)]))).toEqual(EXPECTED)
    const styles = CATEGORIES.flatMap((c) => c.styles)
    expect(styles).toHaveLength(37)
    for (const style of styles) {
      expect(typeof style.createScene, style.id).toBe('function')
      expect(typeof style.definition.createSystems, style.id).toBe('function')
    }
  })

  it('only offers known effects, every effect is used, and combinations are valid', () => {
    const ids = EFFECTS.map((e) => e.id)
    expect(ids).toHaveLength(8)
    const used = new Set()
    for (const { categoryId, styleId, effectId } of allCombinations()) {
      expect(ids).toContain(effectId)
      expect(getCompatibleEffects(categoryId, styleId).map((e) => e.id)).toContain(effectId)
      used.add(effectId)
    }
    expect([...used].sort()).toEqual([...ids].sort())
    expect(getCompatibleEffects('nope', 'nope')).toEqual([])
  })
})

describe('effects', () => {
  const frame = { width: 1080, height: 1920 }
  const center = { x: 540, y: 900 }
  const piece = { cx: 300, cy: 900, r1: 0.2, r2: 0.7, r3: 0.4, r4: 0.9, order: 3, lineIndex: 1 }
  const sample = (id) =>
    [0, 0.1, 0.25, 0.5, 0.75].map((p) => {
      const out = {}
      EFFECT_MOTIONS[id].apply(p, piece, { frame, center }, out)
      return out
    })

  it('every effect ends exactly at the laid-out position, fully visible', () => {
    for (const { id } of EFFECTS) {
      const out = {}
      EFFECT_MOTIONS[id].apply(1, piece, { frame, center }, out)
      expect(out.x, id).toBeCloseTo(piece.cx, 3)
      expect(out.y, id).toBeCloseTo(piece.cy, 3)
      expect(out.scale, id).toBeCloseTo(1, 3)
      expect(out.rotation, id).toBeCloseTo(0, 3)
      expect(out.alpha, id).toBeCloseTo(1, 3)
    }
  })

  it('every effect has a distinct motion path (not renamed copies)', () => {
    const signatures = EFFECTS.map(({ id }) =>
      sample(id)
        .map((o) => [o.x, o.y, o.scale, o.rotation, o.alpha].map((v) => v.toFixed(2)).join(','))
        .join('|'),
    )
    expect(new Set(signatures).size).toBe(8)
  })

  it('characteristic motions', () => {
    const at = (id, p) => {
      const out = {}
      EFFECT_MOTIONS[id].apply(p, piece, { frame, center }, out)
      return out
    }
    expect(at('rise-up', 0.1).y).toBeGreaterThan(piece.cy + 300) // comes from below
    expect(at('fly-formation', 0.05).x).toBeLessThan(0) // enters from off-screen left
    expect(at('pop-reveal', 0.01).scale).toBeLessThan(0.3) // grows in place…
    expect(at('pop-reveal', 0.1).scale).toBeGreaterThan(1.1) // …with an elastic overshoot
    expect(at('pop-reveal', 0.05).x).toBe(piece.cx)
    expect(at('zoom-reveal', 0.05).scale).toBeGreaterThan(2.5) // zooms down from huge
    expect(Math.abs(at('spiral-formation', 0.3).rotation)).toBeGreaterThan(1) // spins in
    const burst = at('explosion-reveal', 0.6) // overshoots outward past its spot
    expect(Math.hypot(burst.x - center.x, burst.y - center.y)).toBeGreaterThan(Math.hypot(piece.cx - center.x, piece.cy - center.y))
    expect(at('fade-in', 0.5).x).toBe(piece.cx) // fades in place
    expect(at('fade-in', 0.5).alpha).toBeCloseTo(0.5, 1)
  })
})

describe('timeline', () => {
  it('maps the five phases onto any duration', () => {
    const tl = createTimeline(10)
    expect(tl.phase(0.5)).toBe('intro')
    expect(tl.phase(2)).toBe('entrance')
    expect(tl.phase(4)).toBe('reveal')
    expect(tl.phase(6)).toBe('climax')
    expect(tl.phase(9)).toBe('hold')
    expect(tl.revealEnd).toBeCloseTo(10 * PHASES.reveal[1])
    const short = createTimeline(3)
    expect(short.revealEnd).toBeCloseTo(1.65)
  })

  it('energy builds to the climax and calms in the hold', () => {
    const tl = createTimeline(10)
    expect(tl.energy(6.5)).toBeGreaterThan(tl.energy(0.5))
    expect(tl.energy(6.5)).toBeGreaterThan(tl.energy(9.5))
    for (let t = 0; t <= 10; t += 0.25) {
      expect(tl.energy(t)).toBeGreaterThanOrEqual(0.15)
      expect(tl.energy(t)).toBeLessThanOrEqual(1)
    }
  })
})

describe('particle pool', () => {
  it('reuses particle objects and never exceeds its capacity', () => {
    const pool = new ParticlePool(3)
    const created = new Set(pool.items)
    const a = pool.spawn()
    pool.spawn()
    pool.spawn()
    expect(pool.spawn()).toBeNull()
    pool.kill(0)
    expect(pool.count).toBe(2)
    const again = pool.spawn()
    expect(created.has(again)).toBe(true)
    expect(again).toBe(a) // the dead object is recycled
    pool.clear()
    expect(pool.count).toBe(0)
    expect(pool.items).toHaveLength(3)
  })
})

describe('scene lifecycle (no canvas needed for simulation)', () => {
  it('every style simulates a full timeline with bounded particle counts', () => {
    for (const category of CATEGORIES) {
      for (const style of category.styles) {
        const scene = createCelebrationScene({
          styleDef: style.definition,
          effectId: style.effects[0],
          layout: null,
          textStyle: { opacity: 1, layers: [] },
          textColor: '#f5c451',
          durationSeconds: 6,
          speed: 1,
          seed: 42,
        })
        scene.setup({ width: 1080, height: 1920 })
        let peak = 0
        for (let i = 1; i <= 180; i++) {
          scene.update(1 / 30, i / 30)
          peak = Math.max(peak, scene.debug.particles)
        }
        const { capacity } = scene.debug
        expect(peak, style.id).toBeLessThanOrEqual(Math.max(capacity, 0) || Infinity)
        // A replay starts again from an identical state.
        scene.setup({ width: 1080, height: 1920 })
        const first = scene.debug.particles
        scene.setup({ width: 1080, height: 1920 })
        expect(scene.debug.particles, style.id).toBe(first)
        scene.dispose()
      }
    }
  })
})

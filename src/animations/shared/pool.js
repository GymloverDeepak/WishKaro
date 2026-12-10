/**
 * Fixed-capacity particle pool. All particle objects are created once;
 * spawning reuses dead ones and killing swaps with the last live one, so
 * frame loops never allocate and the particle count can never exceed the cap.
 *
 * Live particles are `items[0 .. count)`. Iterate backwards when killing:
 *   for (let i = pool.count - 1; i >= 0; i--) { ... if (dead) pool.kill(i) }
 */
export class ParticlePool {
  constructor(capacity) {
    this.capacity = capacity
    this.count = 0
    this.items = Array.from({ length: capacity }, createParticle)
  }

  /** A fresh particle, or null if the pool is full (callers just skip spawning). */
  spawn() {
    if (this.count >= this.capacity) return null
    const p = this.items[this.count++]
    resetParticle(p)
    return p
  }

  kill(index) {
    const last = --this.count
    const dead = this.items[index]
    this.items[index] = this.items[last]
    this.items[last] = dead
  }

  clear() {
    this.count = 0
  }
}

function createParticle() {
  return resetParticle({})
}

/** Generic particle fields; systems give them meaning. */
function resetParticle(p) {
  p.x = 0
  p.y = 0
  p.vx = 0
  p.vy = 0
  p.age = 0
  p.life = 1
  p.size = 1
  p.rot = 0
  p.vrot = 0
  p.alpha = 1
  p.color = 0
  p.kind = 0
  p.phase = 0
  p.depth = 1
  p.px = 0 // previous position (trails)
  p.py = 0
  p.a = 0 // scratch values
  p.b = 0
  p.c = 0
  p.d = 0
  return p
}

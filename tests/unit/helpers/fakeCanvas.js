/**
 * No-op canvas stand-in so particle simulation can be unit-tested in Node
 * (real rendering is verified in Chrome by tests/browser). Every 2D context
 * method is accepted and ignored; gradients accept color stops.
 */
export function installFakeCanvas() {
  const gradient = { addColorStop() {} }
  const context = new Proxy(
    {},
    {
      get(target, prop) {
        if (prop in target) return target[prop]
        if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => gradient
        if (prop === 'getTransform') return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 })
        return () => {}
      },
      set(target, prop, value) {
        target[prop] = value
        return true
      },
    },
  )
  globalThis.OffscreenCanvas = class {
    constructor(width, height) {
      this.width = width
      this.height = height
    }
    getContext() {
      return context
    }
  }
  globalThis.Path2D ??= class {
    moveTo() {}
    lineTo() {}
    bezierCurveTo() {}
    quadraticCurveTo() {}
    closePath() {}
  }
}

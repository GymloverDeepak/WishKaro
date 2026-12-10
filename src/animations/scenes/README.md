# Scenes

One file (or folder) per animation type. Each exports a `createXxxScene(options)`
factory that returns an object implementing the Scene contract in
[`../engine/scene.js`](../engine/scene.js), then registers it in
[`../registry.js`](../registry.js).

Rules:

- Draw in logical coordinates (1080 × 1920). Never read `canvas.width`.
- Keep scenes deterministic: use a seeded RNG, not `Math.random()`, so the video
  export matches the preview frame-for-frame.
- No React, no DOM access. Scenes must run on any 2D canvas context.

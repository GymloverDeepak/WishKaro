# Scenes

Animated styles are built by `core/celebrationScene.js` from the style
definitions in each category folder (`../fireworks/`, `../balloons/`, …); see
[docs/ARCHITECTURE.md](../../../docs/ARCHITECTURE.md#4-animation-engine).

This folder only holds `staticPreview.js`, the text-only fallback scene used
for any style without an animated definition.

Rules for every scene:

- Draw in logical coordinates (1080 × 1920). Never read `canvas.width`.
- Be deterministic: use the seeded `env.rng`, never `Math.random()`, so video
  export matches the preview frame for frame.
- No React, no DOM access: scenes must run on any 2D canvas context (including
  an OffscreenCanvas in an export worker).

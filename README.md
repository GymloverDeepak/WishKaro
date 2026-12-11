# WishKaro – Celebration Maker

Turn any message into an animated celebration (fireworks, balloons, glitter, neon,
hearts and more), preview it live, and export it as an HD portrait video
(1080 × 1920) to download, save to the gallery, or share:

- **MP4 (H.264)** plays everywhere: gallery, WhatsApp, Instagram.
- **Transparent WebM (VP9 + alpha)** is for overlaying in video editors.

One React codebase runs on the **web** (deployed on Vercel) and on **Android**
(packaged with Capacitor). There is no separate native UI.

> **Status:** Phase 5, video export. All 8 categories and 37 visual styles are real
> canvas particle animations with 8 entrance effects and the Phase 3 text engine (Hindi,
> English, mixed, emoji). They export as **transparent WebM** (VP9 with a real alpha
> channel), **normal MP4** (H.264, selected background) or **green screen MP4** (H.264 over
> #00FF00 for chroma keying, e.g. in VN), 1080 × 1920, 30 FPS, 3–15 s, rendered in a Web Worker. Verified in mobile Chrome on a Galaxy Z Fold6; native Android
> saving/sharing is pending APK testing. See [docs/PHASE5_EXPORT_ENGINE.md](docs/PHASE5_EXPORT_ENGINE.md),
> [docs/PHASE5_DEVICE_TESTING.md](docs/PHASE5_DEVICE_TESTING.md), [docs/PHASE5_GREEN_SCREEN.md](docs/PHASE5_GREEN_SCREEN.md),
> [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and the gallery in
> [docs/screenshots/phase4/](docs/screenshots/phase4/).

---

## Tech stack

| Concern            | Choice                                                    |
| ------------------ | --------------------------------------------------------- |
| UI                 | React 19 (JavaScript, no TypeScript)                      |
| Build tool         | Vite 8                                                    |
| Rendering          | HTML5 Canvas 2D                                           |
| Styling            | CSS3: global design tokens + CSS Modules per component    |
| Icons / fonts      | `lucide-react` (tree-shaken); Outfit, Noto Sans Devanagari, Noto Serif Devanagari, Baloo 2 via `@fontsource-variable` (self-hosted, OFL-1.1, work offline in the APK; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)) |
| Text engine        | Canvas text layout with Hindi (Devanagari), English, mixed text and emoji: `src/animations/text/` |
| Tests              | Vitest (unit, Node) + real-Chrome canvas/UI tests (`scripts/test-browser.mjs`) |
| Video encoding     | WebCodecs `VideoEncoder` in a Web Worker (planned)        |
| Android            | Capacitor 9 (`@capacitor/android`)                        |
| Native file/share  | `@capacitor/filesystem`, `@capacitor/share`               |
| Linting            | oxlint                                                    |
| Hosting / releases | Vercel (web), GitHub Releases (APK)                       |

The export pipeline (Mediabunny + WebCodecs in a worker), its validation results, memory
handling and Android storage are in [docs/PHASE5_EXPORT_ENGINE.md](docs/PHASE5_EXPORT_ENGINE.md).

---

## Getting started

**Requirements**

- Node.js ≥ 22.12 (developed on Node 24)
- Google Chrome (or Chromium/Edge) for `npm run test:browser`; set `CHROME_PATH` if it is not found
- For Android builds: Android Studio (Android SDK) and **JDK 21**

```bash
npm install
cp .env.example .env.local   # optional; defaults work out of the box
npm run dev                  # http://localhost:5173
```

## npm scripts

| Script                        | What it does                                                      |
| ----------------------------- | ----------------------------------------------------------------- |
| `npm run dev`                 | Vite dev server with HMR                                          |
| `npm run dev:host`            | Dev server on your LAN (test on a phone browser)                  |
| `npm run build`               | Production web build → `dist/`                                    |
| `npm run preview`             | Serve the production build locally                                |
| `npm run lint`                | Lint with oxlint                                                  |
| `npm test`                    | Unit tests, then browser tests                                    |
| `npm run test:unit`           | Vitest unit tests (layout, Unicode, state)                        |
| `npm run test:browser`        | Real-Chrome canvas, animation, export + UI tests; writes `docs/screenshots/phase5/` |
| `npm run audit:visual`        | Phase 4 visual audit sheets → `docs/screenshots/phase4/final-audit/` |
| `npm run cap:sync`            | Build web + copy into the Android project + update plugins        |
| `npm run cap:open`            | Open `android/` in Android Studio                                 |
| `npm run android:run`         | Sync and run on a connected device/emulator                       |
| `npm run android:apk:debug`   | Sync and build a debug APK                                        |
| `npm run android:apk:release` | Sync and build a release APK (needs signing config, see below)    |

APK output: `android/app/build/outputs/apk/<debug|release>/`.

---

## Project structure

```
src/
  animations/          Animation engine (framework-agnostic, no React)
    engine/
      AnimationEngine.js   Preview loop: play/pause/replay, speed, looping timeline
      renderFrames.js      Deterministic fixed-timestep off-screen rendering for export
      background.js        Color / gradient / image / transparent frame backgrounds
      scene.js             Scene contract + shared drawFrame()
    core/                Scene composition, shared by every style
      celebrationScene.js  Particle systems (back/front) + animated message + style text hooks
      textAnimator.js      Message pieces (letters / whole Hindi words) as sprites, moved by an effect
      effects.js           The 8 entrance effects as motion functions
      timeline.js          Intro → entrance → reveal → climax → hold, scaled to the duration
    shared/              Reusable building blocks
      pool.js              Fixed-capacity particle pool (no per-frame allocation, hard caps)
      systems.js           Drift, burst and twinkle systems + batched streak drawing
      shapes.js            Cached Path2D shapes (heart, star, petal, leaf, balloon, wings…)
      canvas.js            Sprite cache (ImageBitmap), fast per-particle transforms, glows
      math.js, color.js    Easing, seeded helpers, color utilities
    fireworks/ balloons/ clouds/ nature/ goldenGlitter/ neonLights/ romanticHearts/ butterflies/
                         One folder per category: its style definitions and particle systems
    registry/            Catalogue built from the category folders (categories → styles → effects)
    scenes/              staticPreview.js: text-only fallback scene
    text/                Text engine (no React, no DOM; worker-safe)
      textUtils.js         Unicode helpers: NFC, grapheme clusters, word segments, script detection
      fontManager.js       Font loading (document/worker fonts), font epochs, canvas font strings
      textMeasurement.js   Cached canvas measurement (bounded LRU) + font metrics
      textLayout.js        Wrapping, auto-fit size, alignment, safe area (pure)
      textStyles.js        Layered styles: shadow, glow, outline, gradient, multi-layer
      textRenderer.js      Draws a layout + style on any 2D context
    index.js             Public API: import from '@/animations'
  export/              Video export layer
    mp4/                 MP4 / H.264 format + encoder config + support check
    webm/                Transparent WebM / VP9 + alpha format + encoder config + support check
    encoderSupport.js    Shared WebCodecs config + capability detection
    exportConfig.js      Durations, frame timeline, export job, errors
    exportVideo.js       Main thread: runs one export in a worker (progress, cancel)
    worker/              exportWorker.js: fonts → scene → encode, off the main thread
    encodeVideo.js       Render frames + encode/mux with Mediabunny; WebM alpha check
    fontFaces.js         Page @font-face rules → the worker's FontFaceSet
    index.js             Public API: import from '@/export'
  components/          Reusable UI, one folder per component
    brand/               BrandLogo
    layout/              AppShell, AppHeader, AppFooter, SectionTabs
    editor/              MessageEditor, AnimationCategorySelect, VisualStyleSelect,
                         AnimationEffectSelect, CustomizationPanel (+ BackgroundPicker)
    stage/               CanvasStage (9:16 preview), PreviewControls
    export/              ExportSettings, ExportButton, ExportProgress
    settings/            SettingsDialog
    ui/                  Button, Card, Select, Slider, SegmentedControl, ColorField
  pages/               Route-level screens (HomePage wires state → components)
  state/               editorState.js: pure reducer, selection invariants, persistence
  hooks/               useEditorState, useAnimationEngine, useExportSupport, useVideoExport, usePreviewQuality
  services/            Platform integration: download, share, save video (Movies/WishKaro), native files, image decoding
  utils/               Pure helpers (seeded RNG, filenames, blob encoding)
  config/              Env, brand/credits, editor limits, backgrounds, fonts, output format
  styles/              tokens.css (design tokens), base.css (reset), index.css
  assets/              Bundled static assets
public/                Files served as-is (favicon)
android/               Capacitor-generated native project
docs/ARCHITECTURE.md   Text, animation, export and Android storage design
docs/PHASE5_EXPORT_ENGINE.md  Video export engine: pipeline, validation, Android, results
scripts/gradle.mjs     Cross-platform Gradle wrapper runner
```

### Architecture rules

- **Engine is React-free and DOM-free.** `src/animations` and `src/export` never
  import React or touch the DOM beyond a canvas context, because export runs them
  on an OffscreenCanvas inside a Web Worker.
- **One rendering path.** Preview and export both call `drawFrame()`. Export uses a
  fixed timestep, so the video matches the preview regardless of device speed.
- **No pixel copies on export.** Frames go canvas → `VideoFrame` → encoder, with
  backpressure. Full-resolution frames are never read back or buffered.
- **Logical coordinates.** Scenes always draw in 1080 × 1920. The preview renders at
  reduced pixel scale for performance; export always renders at full resolution.
- **Determinism.** Scenes use `createRandom(seed)` from `utils/random.js`, never
  `Math.random()`.
- **Platform differences live in `services/`.** Components call `shareFile()` /
  `downloadBlob()` and don't check the platform themselves.

### CSS architecture

- `styles/tokens.css`: every color, spacing, radius, shadow and motion value as a CSS
  custom property. Nothing else defines raw values.
- `styles/base.css`: reset, element defaults, reduced-motion handling.
- `*.module.css`: component-scoped styles co-located with each component (built-in Vite
  support, no extra dependency).

---

## Environment variables

Copy `.env.example` to `.env.local` (git-ignored).

| Variable               | Purpose                                     |
| ---------------------- | ------------------------------------------- |
| `VITE_APP_NAME`        | Brand name used in share text and metadata (the header wordmark is designed artwork for "WishKaro") |
| `VITE_PUBLIC_SITE_URL` | Public web URL appended to share text       |

All `VITE_*` values are compiled into the web bundle **and the APK**. Never put
secrets or private API keys in them. Read env values only through `src/config/env.js`.

---

## Android

```bash
npm run cap:sync      # after every web change you want in the app
npm run cap:open      # build/run from Android Studio
```

- Display name: **WishKaro**. App ID / Java package: `com.gymloverdeepak.wishkaro`.
  The app ID is permanent once the app is published on Google Play.
- Min SDK 26, target/compile SDK 37 (Capacitor 9 defaults, see `android/variables.gradle`)
- Foldables (primary test device: Samsung Galaxy Z Fold6): the activity handles
  `screenSize|smallestScreenSize|screenLayout|density` changes itself, so folding,
  unfolding and rotating never restart the app. The layout adapts purely in CSS by width
  and aspect ratio (stacked on the cover screen, split on the inner screen). The editor
  draft is also saved locally in case Android discards the app in the background.
- Gradle must run on **JDK 21**. Set `JAVA_HOME` to a JDK 21 install, or in Android
  Studio choose *Settings → Build Tools → Gradle → Gradle JDK*.

### Release signing

Keep keystores out of git (`*.jks`, `*.keystore`, `keystore.properties` are ignored).
Configure `signingConfigs` in `android/app/build.gradle` to read credentials from
`keystore.properties` or environment variables, then run `npm run android:apk:release`.
Publish the signed APK as an asset on a **GitHub Release**.

## Web deployment (Vercel)

Import the repository in Vercel. The Vite preset is detected automatically:

- Build command: `npm run build`
- Output directory: `dist`
- Set any `VITE_*` variables under *Project → Settings → Environment Variables*.

---

## Security

See [SECURITY.md](SECURITY.md) for secret-handling rules and the reviewed
`tar` advisory in `@capacitor/cli`.

---

## Roadmap

Animation catalogue (renderers ship in upcoming phases; the full list lives in
`src/animations/registry.js`): Fireworks, Balloons, Clouds, Nature, Golden Glitter,
Neon Lights, Romantic Hearts and Butterflies, each with several visual styles and
compatible effects (Float & Assemble, Fly In Formation, Pop Reveal, Rise Up, Spiral
Formation, Explosion Reveal, Fade In, Zoom Reveal).

---

Design by **Gymlover Deepak** · [dksingh7010@gmail.com](mailto:dksingh7010@gmail.com) · [+91 9812087010](tel:+919812087010)

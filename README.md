# FireText – Celebration Maker

Turn any message into animated fireworks text, preview it live, and export it as an
HD portrait video (1080 × 1920) to download, save to the gallery, or share:

- **MP4 (H.264)** plays everywhere: gallery, WhatsApp, Instagram.
- **Transparent WebM (VP9 + alpha)** is for overlaying in video editors.

One React codebase runs on the **web** (deployed on Vercel) and on **Android**
(packaged with Capacitor). There is no separate native UI.

> **Status:** Phase 1.1, project foundation. The animation engine, export format
> definitions and capability checks, and share services are in place. Video exporters,
> the export worker, the Android gallery plugin, animation scenes and the editor UI
> ship in later phases. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Tech stack

| Concern            | Choice                                                    |
| ------------------ | --------------------------------------------------------- |
| UI                 | React 19 (JavaScript, no TypeScript)                      |
| Build tool         | Vite 8                                                    |
| Rendering          | HTML5 Canvas 2D                                           |
| Styling            | CSS3: global design tokens + CSS Modules per component    |
| Video encoding     | WebCodecs `VideoEncoder` in a Web Worker (planned)        |
| Android            | Capacitor 9 (`@capacitor/android`)                        |
| Native file/share  | `@capacitor/filesystem`, `@capacitor/share`               |
| Linting            | oxlint                                                    |
| Hosting / releases | Vercel (web), GitHub Releases (APK)                       |

The export pipeline, browser support measurements, memory budget and Android
scoped-storage plan are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Getting started

**Requirements**

- Node.js ≥ 20.19 (developed on Node 24)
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
      AnimationEngine.js   Real-time render loop for the preview canvas
      renderFrames.js      Deterministic fixed-timestep off-screen rendering for export
      scene.js             Scene contract + shared drawFrame()
    scenes/              One module per animation type (later phases)
    registry.js          Catalogue of animation types
    index.js             Public API: import from '@/animations'
  export/              Video export layer
    mp4/                 MP4 / H.264 format + encoder config + support check
    webm/                Transparent WebM / VP9 + alpha format + encoder config + support check
    encoderSupport.js    Shared WebCodecs config + capability detection
    index.js             Public API: import from '@/export'
  components/          Reusable UI, one folder per component
    layout/AppShell/
    stage/CanvasStage/   9:16 preview surface bound to the engine
    ui/Button/
  pages/               Route-level screens (HomePage)
  hooks/               React hooks (useAnimationEngine)
  services/            Platform integration: download, share, native cache, platform detection
  utils/               Pure helpers (seeded RNG, filenames, blob encoding)
  config/              Env access + output format constants
  styles/              tokens.css (design tokens), base.css (reset), index.css
  assets/              Bundled static assets
public/                Files served as-is (favicon)
android/               Capacitor-generated native project
docs/ARCHITECTURE.md   Export, worker, memory and Android storage plan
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
| `VITE_APP_NAME`        | Display name used in the UI and share text  |
| `VITE_PUBLIC_SITE_URL` | Public web URL appended to share text       |

All `VITE_*` values are compiled into the web bundle **and the APK**. Never put
secrets or private API keys in them. Read env values only through `src/config/env.js`.

---

## Android

```bash
npm run cap:sync      # after every web change you want in the app
npm run cap:open      # build/run from Android Studio
```

- App ID: `com.firetext.celebrationmaker`, name: **FireText**
- Min SDK 26, target/compile SDK 37 (Capacitor 9 defaults, see `android/variables.gradle`)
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

Planned animation types: Fireworks Explosion, Golden Sparkles, Celebration Crackers,
Heart Fireworks, Neon Text, Birthday, Anniversary, Christmas, Congratulations.

# WishKaro architecture: text, animation, export, performance and Android storage

Status: implemented: the **text engine** (section 0), the **animation engine**
(section 4) and the **video export engine** (sections 1–2; details, validation and
results in [PHASE5_EXPORT_ENGINE.md](PHASE5_EXPORT_ENGINE.md); the third format, Green
Screen MP4, in [PHASE5_GREEN_SCREEN.md](PHASE5_GREEN_SCREEN.md)). Android saving uses the
Capacitor Filesystem plugin (`Movies/WishKaro`) rather than the MediaStore plugin
sketched in section 3, which remains the fallback if device testing shows it's needed.

---

## 0. Text engine (`src/animations/text/`)

```
message ──normalizeText (NFC)──► layoutText ◄── measurer (canvas, cached per font epoch)
                                     │            ▲
             LayoutSettings ─────────┤            └── fontManager: load fonts for the text,
             (align, size range,     │                 bump epoch when any face loads
              spacing, safe area,    ▼
              effect padding)   TextLayout ──► drawText(ctx, layout, TextStyle)
                                                     (shadow → glow → outline → fill)
```

- **One layout, two consumers.** `useTextLayout` computes the layout on the main
  thread; the editor UI reads it ("auto-fitted to 96 px") and the preview scene only
  draws it. Export workers will run the same pure `layoutText` with their own measurer.
- **Line breaking:** at whitespace first (spacing between words preserved), then after
  punctuation (`- – / । …`), then `Intl.Segmenter` word boundaries, and only as a last
  resort between grapheme clusters. Grapheme clusters keep matras, nukta, virama
  conjuncts (Unicode 15.1 GB9c) and emoji ZWJ sequences whole, so Hindi is never split
  inside a letter.
- **Auto-fit:** binary search for the largest size between `minFontSize` and the
  user's text size that fits the box; at the minimum size, extra lines are dropped and
  the last line ends with "…" (`overflow: true`, shown in the UI).
- **No clipping:** lines are stacked using font-level ascent/descent probed with tall
  Devanagari marks (reph, candrabindu, below-base matras). Lines are aligned by their
  *ink* extents, not their advance. Glow/shadow/outline reach (`effectPaddingEm`) is
  reserved inside the safe area.
- **Fonts:** Outfit has no Devanagari, so every font stack includes Noto Sans
  Devanagari, then system color emoji, then the system font. Canvas text never triggers
  web-font loading, so `loadFontsForText` loads the subsets the text needs and waits
  for `document.fonts.ready`. Text is only drawn once that resolves. Any later
  `loadingdone` bumps the font epoch, which discards the measurement cache.
- **Letter spacing** is skipped on lines in joining scripts (Devanagari etc.), where
  spacing letters apart breaks conjuncts and the headline.
- **Opacity** applies to the text as a whole (offscreen layer, composited once).
  Per-glyph alpha would double up where Devanagari glyphs overlap along the headline.
- **Preview scale:** `shadowBlur`/`shadowOffset` ignore the canvas transform, so the
  renderer scales them; effects look the same in the half-resolution preview and the
  full-resolution export.
- **Performance:** static scenes (`scene.isStatic`) are only repainted when something
  changes, not on every animation frame; measurement uses a bounded LRU cache, and font
  strings are memoized.

---

## 1. Export formats

| Format           | Container | Codec               | Alpha | Use                                    |
| ---------------- | --------- | ------------------- | ----- | -------------------------------------- |
| MP4              | MP4       | H.264 High @ L4.0   | No    | Gallery, WhatsApp, Instagram, anywhere |
| Transparent WebM | WebM      | VP9 profile 0 @ L4.0 + alpha | Yes | Overlays in video editors     |

Both are 1080 × 1920, 30 fps, ~8 Mbps by default (`src/config/output.js`).
GIF has been dropped as an export format (and `gifenc` removed).

### Measured browser support (desktop Chrome 158, 2026-12-10)

| Check                                                   | Result |
| ------------------------------------------------------- | ------ |
| WebCodecs H.264 `avc1.640028` 1080×1920                 | ✅ supported, 11.7 ms/frame in a worker |
| WebCodecs VP9 `vp09.00.40.08`, opaque                   | ✅ supported |
| WebCodecs VP9 / VP8 / AV1 with `alpha: 'keep'`          | ❌ **not supported** (any codec, any acceleration) |
| Two VP9 encoders (color + alpha mask) in a worker       | ✅ 22 ms/frame combined |
| MediaRecorder `video/webm;codecs=vp9` from a transparent canvas | ✅ alpha preserved (decoded pixel alpha 0 / 255) |
| MediaRecorder `video/mp4;codecs=avc1`                   | ✅ supported |

**Must still be measured on real Android devices** (Android System WebView): VP9
encode speed (often software-only on phones), H.264 hardware encoder limits at
1080×1920, and WebView version spread on API 26–28 devices.

### How transparent WebM is produced

WebM stores alpha as a second VP9 bitstream (a grayscale mask) in each block's
`BlockAdditional` (ID 1), next to the color frame. This is the layout Chromium's
own MediaRecorder writes, and Chromium, Firefox, and most editors decode it.

Since WebCodecs won't encode alpha directly, the exporter runs **two opaque VP9
encoders** with the same config:

1. **Color:** `new VideoFrame(canvas, { alpha: 'discard' })` → encoder A.
2. **Alpha mask:** composite the frame into a mask canvas, then → encoder B:
   ```js
   m.globalCompositeOperation = 'copy';             m.drawImage(frame, 0, 0)
   m.globalCompositeOperation = 'source-in';        m.fillStyle = '#fff'; m.fillRect(...)
   m.globalCompositeOperation = 'destination-over'; m.fillStyle = '#000'; m.fillRect(...)
   ```
   Verified: alpha 0 → black, 255 → white, 128 → gray 128. GPU compositing only,
   with no `getImageData` readback.
3. **Mux:** chunk A is the block, chunk B is its `BlockAdditional`. Both encoders
   must emit key frames at the same indices.

Muxer: evaluate **Mediabunny** (successor to `webm-muxer` / `mp4-muxer`, same
author) when implementing. Before adopting it, confirm it writes WebM
`BlockAdditional` alpha. If it doesn't, the WebM writer needs that one addition.
It will be installed only in the phase that uses it.

**Fallback** (no WebCodecs or OffscreenCanvas in a worker): MediaRecorder on
the preview thread. It works, but it records in real time and its frame timing
depends on device load, so it's a degraded mode, not the default.

---

## 2. Background encoding (Web Worker)

```
Main thread                              Export worker (module worker)
───────────                              ─────────────────────────────
UI + live preview (AnimationEngine)      OffscreenCanvas 1080×1920
      │ postMessage(start: {format,           │
      │   animationId, message, seed,         ├─ createScene() from registry (DOM-free)
      │   fps, duration})                     ├─ renderFrames(scene, …)  ← fixed timestep
      │                                       │     └─ new VideoFrame(canvas) → VideoEncoder
      │ ◀── progress {ratio}                  │        frame.close() immediately
      │                                       │        await 'dequeue' while encodeQueueSize > 4
      │ ◀── done {buffer} (transferred)       └─ muxer → ArrayBuffer
      │ postMessage(cancel) ──────────▶          encoder.close(), abort renderFrames
```

- Planned location: `src/export/worker/exportWorker.js`, created with
  `new Worker(new URL('./exportWorker.js', import.meta.url), { type: 'module' })`
  so Vite bundles it for both web and the APK.
- The same scene code runs in the preview and the worker. This is why scenes must
  be DOM-free and deterministic (seeded RNG, fixed timestep).
- **Fonts:** workers have their own `self.fonts`. Load the same `FontFace` there
  before rendering, or text will fall back to a different font than the preview.
- **Preview responsiveness:** the main thread does no encoding work. On low-end
  phones, lower the preview `pixelScale` or pause it during export to free the GPU.

### Memory budget

- No full-resolution pixel arrays: `renderFrames` hands over the canvas, and the
  encoder reads it through a GPU-backed `VideoFrame`. One 1080×1920 RGBA copy
  would be 8.3 MB, or 1.2 GB for 150 frames if buffered.
- At most ~4 frames are queued in each encoder (backpressure via `encodeQueueSize`).
- Encoded output is small (~5 MB for 5 s at 8 Mbps) and is transferred, not copied,
  back to the main thread. For much longer clips, switch the muxer target to a
  stream into OPFS.
- On Android, the blob crosses the Capacitor bridge in 1.5 MB base64 chunks
  (`src/services/nativeFileService.js`), never as one giant string.

---

## 3. Android: saving to the Gallery

Capacitor's Filesystem plugin can't insert into MediaStore, so this needs a small
**local Capacitor plugin** in the app module, written in Java (no extra npm
dependency):

```
android/app/src/main/java/com/gymloverdeepak/wishkaro/GallerySaverPlugin.java
src/services/galleryService.js   → registerPlugin('GallerySaver')
```

Flow: `writeBlobToCache()` (already implemented) → `GallerySaver.saveVideo({ path,
mimeType, displayName })` → the plugin streams the cache file into MediaStore. That
way the video crosses the bridge only once.

### Scoped storage per API level (minSdk 26, targetSdk 37)

| Android        | How the plugin writes                                                                                  | Permission |
| -------------- | ------------------------------------------------------------------------------------------------------ | ---------- |
| 10+ (API 29+)  | `MediaStore.Video` insert with `RELATIVE_PATH = Movies/WishKaro`, `IS_PENDING = 1` → copy → `IS_PENDING = 0` | **None** |
| 8–9 (API 26–28)| Write to `Movies/WishKaro/` and index it with `MediaScannerConnection.scanFile`                        | `WRITE_EXTERNAL_STORAGE`, `maxSdkVersion="28"`, requested at runtime only on these versions |

Manifest additions when the plugin lands:

```xml
<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE"
                 android:maxSdkVersion="28" />
```

Deliberately **not** requested:
- `READ_MEDIA_VIDEO` / `READ_EXTERNAL_STORAGE`: only needed to read other apps' media.
- `MANAGE_EXTERNAL_STORAGE`: Play policy restricts it, and it isn't needed.
- `requestLegacyExternalStorage`: ignored at our target SDK.

Notes:
- MP4 is the gallery format. Transparent WebM also saves to `Movies/WishKaro`,
  but gallery apps show its transparent areas as black. The UI should say so.
- If the user denies permission on API 26–28, offer sharing instead.

### Sharing (implemented)

`shareFile(blob, filename)` writes into the app cache (exposed by the existing
`FileProvider` `cache-path`) and opens the system share sheet via
`@capacitor/share`. No permissions needed. On the web it uses the Web Share API
Level 2, with `canShareFile(mimeType)` to decide whether to show the button.

**Cache hygiene (to add with the exporters):** the app can't know when a share
target has finished reading the file. On startup, delete cached exports older
than 24 hours instead of deleting them right after sharing.

---

## 4. Animation engine

```
registry/ ── CATEGORIES (8) ── styles (37) ── compatible effects (8)
                                  │
                       style definition (category folder)
                       { createSystems(env), text?: { style, idle, decorate, alpha, clip, post } }
                                  │
core/celebrationScene ── back systems → animated message → front systems
                          │                  │
                  shared/systems       core/textAnimator + core/effects
                  (drift, burst,       (pieces as sprites; effect = motion function;
                   twinkle, pools)      settles into the exact Phase 3 rendering)
```

- **Definitions, behaviour and rendering are separate.** A category folder only
  declares its styles: which particle systems they use, with what shapes, colors and
  numbers, plus optional text hooks (neon tube style, laser clip, shimmer post-process,
  foil letter balloons). Particle behaviour lives in `shared/systems.js` and
  category-specific systems; drawing uses cached `Path2D` shapes and sprites.
- **Adding a style:** add one definition object to the category's `styles` array with
  its `effects`. The registry, editor dropdowns, validation and the test suite pick it up
  automatically.
- **Effects** (`core/effects.js`) are pure motion functions `(progress, piece) →
  { x, y, scale, rotation, alpha }` with their own ordering and timing: float & assemble,
  fly in formation, pop (elastic), rise up, spiral, explosion (overshoot), fade, zoom
  (camera). The message is split into Latin letters / whole Hindi words so Devanagari
  shaping is never broken; letter balloons split Hindi into whole aksharas.
- **Timeline:** intro → entrance → reveal → climax → hold as fractions of
  `duration × speed`, so the structure always fits the video and speed changes pace.
  The scene emits `reveal` and `climax` events that systems react to (bursts, volleys).
- **Determinism:** every scene is seeded (`style | effect | message`), and each run
  (first play, replay, loop) resets the same objects with an identical random stream,
  so a fixed-timestep export reproduces the preview exactly. Verified by tests.
- **Transparency:** the engine clears to transparent; no style paints a full-frame
  background (lightning lights a soft region, not the frame). Verified on real pixels for
  every combination.
- **Performance:** fixed-capacity particle pools (no per-frame allocation, hard caps);
  sprites pre-rendered once as ImageBitmaps; many-particle streaks batched into a few
  strokes by color and brightness; static scenes don't repaint; rendering suspends when
  the preview is off-screen or the app is in the background.

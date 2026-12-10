# FireText architecture: export, performance and Android storage

Status: **plan**. The engine (`src/animations`), format definitions and capability
checks (`src/export`), and share/cache services (`src/services`) exist. The video
exporters, export worker and Android gallery plugin described here are not
implemented yet.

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
android/app/src/main/java/com/firetext/celebrationmaker/GallerySaverPlugin.java
src/services/galleryService.js   → registerPlugin('GallerySaver')
```

Flow: `writeBlobToCache()` (already implemented) → `GallerySaver.saveVideo({ path,
mimeType, displayName })` → the plugin streams the cache file into MediaStore. That
way the video crosses the bridge only once.

### Scoped storage per API level (minSdk 26, targetSdk 37)

| Android        | How the plugin writes                                                                                  | Permission |
| -------------- | ------------------------------------------------------------------------------------------------------ | ---------- |
| 10+ (API 29+)  | `MediaStore.Video` insert with `RELATIVE_PATH = Movies/FireText`, `IS_PENDING = 1` → copy → `IS_PENDING = 0` | **None** |
| 8–9 (API 26–28)| Write to `Movies/FireText/` and index it with `MediaScannerConnection.scanFile`                        | `WRITE_EXTERNAL_STORAGE`, `maxSdkVersion="28"`, requested at runtime only on these versions |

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
- MP4 is the gallery format. Transparent WebM also saves to `Movies/FireText`,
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

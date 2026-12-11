# Phase 5: Video export engine

WishKaro exports the animated message as:

| Format | Container | Codec | Alpha | Background |
| --- | --- | --- | --- | --- |
| **Transparent WebM** | WebM (Matroska) | VP9 profile 0, `vp09.00.40.08`, with a VP9 alpha stream | **Yes** (real alpha channel) | Always transparent |
| **Normal MP4** | MP4 (ISO BMFF, fast start) | H.264 High @ L4.0, `avc1.640028` | No | The selected color, gradient or image |
| **Green Screen MP4** | MP4 (ISO BMFF, fast start) | H.264 High @ L4.0, `avc1.640028` | No | Pure #00FF00 for chroma keying, with chroma-safe content colours; see [PHASE5_GREEN_SCREEN.md](PHASE5_GREEN_SCREEN.md) |

Both: **1080 × 1920**, 9:16 portrait, **30 FPS**, **3–15 s** (presets 3 / 5 / 8 / 10 / 15 s), frame count = duration × 30, 8 Mbit/s variable-bitrate target per video stream (`new Quality({ bitrate })`; a bare number is read as a quality *level*, which produced ~95 Mbit/s files during development), key frame every 2 s, no audio. GIF is not offered.

Filenames: `wishkaro-<category>-<YYYY-MM-DD>-<HHMMSS>.<ext>`, e.g. `wishkaro-fireworks-2026-12-10-142233.webm`. The time keeps repeated exports from replacing each other; on Android an existing name also gets a `-2`, `-3`, … suffix.

---

## 1. Architecture

```
Main thread (React)                                   Export worker (module Web Worker, one per export)
───────────────────                                   ────────────────────────────────────────────────
Export panel → useVideoExport.start()                  self.fonts ← the same @font-face files as the page
  createExportJob(): validates duration,               loadFacesForText(): load + verify the needed faces
    format, content; structured-cloneable              registry → style.createScene(same inputs, same seed)
  collectFontFaces(): @font-face rules (CSSOM)         renderFrames(): OffscreenCanvas 1080×1920,
  startVideoExport(job) ── postMessage(start) ──▶        frame i at t = i / 30 (explicit, not rAF)
                                                         └─ CanvasSource.add(i/30, 1/30) ← awaits encoder
  ◀── stage / progress (≤10 per second) ──────────      Mediabunny Output → BufferTarget
  ◀── done {ArrayBuffer, transferred} ────────────        WebM: VP9 color + VP9 alpha → BlockAdditional
  Blob → Download / Save / Share                          MP4: H.264 → moov-first MP4
  cancel() ── postMessage(cancel) ─────────────▶        AbortController → output.cancel()
  worker.terminate() after every outcome                WebM only: verify every packet carries alpha
```

Files:

| File | Role |
| --- | --- |
| `src/export/exportConfig.js` | Durations, frame count, timestamps, progress, `createExportJob`, `ExportError` + user-facing messages |
| `src/export/exportVideo.js` | Main thread: worker lifecycle, progress relay, cancel, stall watchdog, always terminates |
| `src/export/worker/exportWorker.js` | Worker: capability check, fonts, scene, encode, post result |
| `src/export/encodeVideo.js` | Render + encode with Mediabunny; WebM alpha verification |
| `src/export/fontFaces.js` | Collect page `@font-face` rules; register and verify them in the worker |
| `src/export/encoderSupport.js`, `mp4/`, `webm/` | Format descriptors and real capability detection |
| `src/hooks/useVideoExport.js` | UI state machine: preparing → fonts → rendering → finalizing → done / error / cancelled |
| `src/components/export/ExportProgress/` | Progress bar, status, cancel, completion, Download/Save, Share, errors |
| `src/services/videoSaveService.js` | Web download / Android `Movies/WishKaro` |

**The preview is never touched.** The worker builds its own scene instance from the registry with the exact inputs the preview uses (layout measured on the main thread, text style, colour, effect, duration, speed, seed), so the video shows the same animation. The live preview keeps playing during export.

**Deterministic timeline.** `renderFrames` draws frame *i* at animation time *i × speed / 30* (frame 0 = time 0, like the preview's first frame after a restart), from the index, never accumulated. 3 s → 90 frames, 15 s → 450 frames; the last frame is the end of the final hold. Same inputs → same frames (seeded RNG, fixed timestep).

## 2. Library: Mediabunny 1.66.5

Chosen after reading its source (pinned exactly; 1.66.6 was one day old at the time):

| Check | Finding |
| --- | --- |
| VP9 alpha | `alpha: 'keep'` → a second VP9 encoder for the alpha plane, key frames forced in sync, written as Matroska `BlockAdditional` (BlockAddID 1) with `AlphaMode = 1` and `MaxBlockAdditionID = 1`, the layout Chrome's own MediaRecorder writes |
| Muxing | WebM and MP4 (`fastStart: 'in-memory'` → `moov` before `mdat`) |
| API | `Output` + `BufferTarget` + `CanvasSource` (`add(timestamp, duration)` resolves when the encoder has room = backpressure) |
| Workers | Runs in workers; splits colour/alpha in its own nested worker |
| License | MPL-2.0 (file-level copyleft; using it unmodified in an app is fine) |
| Size | Tree-shaken into the worker chunk only: the export worker (Mediabunny + animation engine) is ~108 KB gzip; the main bundle has none of it |
| Dependencies | Only TypeScript type packages |

Alternatives considered: hand-written WebM muxer (more code to maintain, no benefit), MediaRecorder (records in real time, frame timing depends on load, no MP4 on many browsers), ffmpeg.wasm (~25 MB, slow, no hardware encoders).

## 3. Transparent WebM pipeline

1. The worker renders into an `OffscreenCanvas` created with `alpha: true` and a transparent background (`background: null`); nothing is ever painted behind the scene.
2. `CanvasSource` wraps the canvas in a `VideoFrame` (BGRA, with alpha).
3. Mediabunny splits it into a colour frame and a grey alpha frame (CPU, in a nested worker), encodes both with WebCodecs VP9, and writes the alpha bitstream into each block's `BlockAdditional`.
4. **Self-check:** before returning, the worker reads the file back and requires every one of the expected frames to carry alpha side data. If the browser silently fell back to opaque frames, the export fails with *"…encoded the video without its transparency…"* instead of saving a fake transparent file.

**All formats:** after encoding, the worker also checks that the file contains exactly duration × 30 frames. Under heavy CPU load a browser encoder was seen (once, in a full test run) to skip frames; a short file is reported as `frames-dropped` and the worker re-renders once automatically (the render is deterministic, so the result is identical). Only if the retry also drops frames does the export fail, with an explanation.

WebCodecs' own `alpha: 'keep'` is **not** relied on: Chrome 158 reports it unsupported for VP9 (measured).

## 4. MP4 pipeline

The worker renders on an opaque canvas (`alpha: false`) with the selected background drawn first on every frame (colour, gradient, or the uploaded image, cloned to the worker), so the MP4 is fully opaque whatever the preview mode. H.264 is encoded with WebCodecs (`avc1.640028`, High @ 4.0, which covers 1080 × 1920 @ 30), muxed moov-first for streaming and instant playback. If H.264 encoding isn't available the format is shown as *not supported* and cannot be chosen; nothing else is ever saved under the `.mp4` name.

## 5. Fonts in the worker

A worker has its own `FontFaceSet` and doesn't see page CSS. The main thread collects the text fonts' `@font-face` rules from the CSSOM (`src` made absolute, `unicode-range`, weight, style) and the worker registers the **same files** with `new FontFace()`. It then loads the faces the message needs and **checks that every needed family actually returned a loaded face** (Latin family; plus the Devanagari family when the text has Hindi). `FontFaceSet.load` alone resolves even when a family is missing, which would render in a fallback font. If a face can't be loaded within 20 s, the export stops with *"The text fonts couldn't be loaded…"*. Layout is measured once on the main thread and reused, so line breaks and positions are identical to the preview. Emoji use the system colour-emoji font, as in the preview.

`fonts.ready` is not awaited in the worker: it was measured to stay pending in a worker with no faces, which would have hung the export.

## 6. Memory and responsiveness

- No raw frames are stored. Each frame goes canvas → `VideoFrame` → encoder; `CanvasSource.add` waits for the encoder, so only a few frames are in flight. (One 1080 × 1920 RGBA frame is 8.3 MB; buffering 450 would be 3.7 GB.)
- Only the encoded file is kept: measured ~1.2–2 MB per second for transparent WebM (colour + alpha streams) and ~0.3–1 MB per second for MP4, so a 15 s export is ~5–30 MB. The finished `ArrayBuffer` is **transferred** to the main thread (no copy) and becomes the `Blob`.
- Every export runs in a fresh worker that is **terminated** afterwards (success, error or cancel), freeing its canvas, encoders and Mediabunny's helper worker. The download object URL is revoked after 1 s; *Done* drops the Blob.
- Progress is posted at most every 100 ms.
- A watchdog fails the export with an explanation if the worker sends nothing for 45 s while the page is visible (frozen GPU process, crashed worker); it pauses while the app is in the background.
- Closing the tab during an export asks for confirmation.

## 7. UI

Export panel (Export tab): format cards with live capability status (*Supported / Not supported on this device*, unsupported cards disabled), the notes *"Normal video with selected background."* / *"Transparent background – for supported video editors."*, **Video length** presets (3 / 5 / 8 / 10 / 15 s; a length set with the Customize slider appears as an extra option), **Export** button (disabled with the reason while unsupported, fonts loading, no message, or busy), progress bar with frame count and stage, **Cancel export**, completion message with filename and size, **Download** (web) / **Save to Movies/WishKaro** (Android), **Share** when the platform can share files, and error messages in plain language. The duration is shared with the preview, so the preview always shows exactly what will be exported.

## 8. Android

| Item | Status |
| --- | --- |
| Code path | Same web code in the Capacitor WebView: WebCodecs + Worker + OffscreenCanvas, detected at runtime |
| Saving | `@capacitor/filesystem` writes to `Movies/WishKaro/<name>` (`Directory.ExternalStorage`) in 1.5 MB chunks, never replacing a file |
| Permissions | Android 13+: none. Android 11–12: none for a file in a named folder (plugin logic). Android 8–10: storage permission requested by the plugin; declared in the manifest **only up to API 29** (`maxSdkVersion="29"`), plus `requestLegacyExternalStorage` for Android 10. No `MANAGE_EXTERNAL_STORAGE`, no `READ_MEDIA_*` |
| Sharing | Existing `@capacitor/share` flow (app cache + FileProvider) |
| Web download flow | Unchanged |

**Browser path verified on a real Galaxy Z Fold6** (mobile Chrome 154, Android 17, 2026-12-11; [PHASE5_DEVICE_TESTING.md](PHASE5_DEVICE_TESTING.md)): both formats export, the WebM's alpha was decoded and verified on the phone and on desktop, and download, playback and Web Share work. **The native (Capacitor) path is pending APK testing:** saving to `Movies/WishKaro`, the Capacitor share sheet, and the Android ≤ 10 permission flow have not run, because no Android build was made. The WebView (158) was not exercised either; it is Chromium like mobile Chrome but is checked separately at runtime.

Observations and remaining risks:

- **VP9 encoding** on the Fold6 is software-only (no hardware VP9 encoder reported). Two VP9 streams at 1080 × 1920 still ran faster than real time (15 s WebM in 7.5 s). Slower phones may differ; a phone or WebView without a VP9 encoder shows Transparent WebM as unsupported.
- **H.264** at 1080 × 1920 High @ 4.0 works on the Fold6 with hardware and software encoders (15 s MP4 in 4.5 s). Other devices may limit portrait 1080 × 1920 or High profile.
- **Movies/WishKaro** (pending APK testing): on Android 11+ files written there by the app are indexed by the media store automatically; on Android 8–10 they may not appear in the gallery until the next media scan. If writing to shared storage fails, the error offers *Share* instead. If this proves unreliable, the fallback is a ~60-line MediaStore plugin (already sketched in ARCHITECTURE.md §3); it needs approval and a JDK to build.
- **Background:** if the app is backgrounded during export, the WebView may pause the worker; the export resumes when the app returns, or fails with an explanation via the watchdog.
- Gallery apps, WhatsApp and VN on Android show transparent WebM areas as black (VN uses the platform VP9 decoder, which drops alpha); the format card says so and points to Green Screen MP4.

## 9. Testing

`npm test` = unit tests (Vitest) + browser tests (headless Chrome via CDP). `TEST_ONLY=export` runs only the export suite; `EXPORT_QUICK=1` skips its 37-style matrix.

**Every export in the browser suite is real**: the app's worker renders and Mediabunny encodes with Chrome's WebCodecs. The results are checked with tools that share no code with the encoder or muxer:

- `tests/helpers/mediaInspect.js`: a WebM (EBML) and MP4 (box) reader written from the specs, itself unit-tested on hand-built files.
- Chrome's `<video>` media pipeline: decode at frame centres, read pixels back with `getImageData`.
- A raw WebCodecs `VideoDecoder` fed the alpha `BlockAdditional` bytes on their own.
- The same frame rendered on the main thread with the preview code (reference), compared pixel by pixel; plus a negative control showing the comparison detects a wrong font.

Sample files from the last run are written outside the repository to `%TEMP%/wishkaro-export-samples/` (`wishkaro-sample-transparent.webm`, `wishkaro-sample-normal.mp4`).

Results are in section 10.

## 10. Results (desktop Chrome 158, Windows 11, 2026-12-11)

See the Phase 5 report for the full list. Summary:

**Transparent WebM (heart fireworks, mixed Hindi/English text, 3 s)**

| Check | Result |
| --- | --- |
| DocType / codec / size | `webm` / `V_VP9` / 1080 × 1920 |
| Alpha declared | `AlphaMode = 1`, `MaxBlockAdditionID = 1` |
| Frames | 90 / 90, **90 / 90 with alpha `BlockAdditional`**, first at 0 ms (key), avg 33.34 ms apart, duration 3.000 s; 12.5 Mbit/s (colour + alpha) |
| Raw alpha stream decode (late key frame) | min 0, max 255: 84.5 % ≈0, 4.43 % ≈255, 11.04 % in between |
| Chrome `<video>` decode, final frame | **alpha 0: 83.9 %, partial: 11.73 %, alpha 255: 4.35 %**; corners transparent in all sampled frames |
| vs preview render | mean \|Δalpha\| 0.00–0.11 at frames 0/45/75/89; opaque text colour \|ΔRGB\| 1.10 |
| Over a green layer | the green shows through (83.9 % green, 0.00 % black); no black box |

**MP4 (love particles, Hindi, Noto Sans, 5 s)**

| Check | Result |
| --- | --- |
| Container | `ftyp isom` (isom, avc1, mp41), `moov` before `mdat` |
| Codec | `avc1`, High profile (100), level 4.0 |
| Size / frames / rate / length | 1080 × 1920 / **150** / **30.000 fps** (constant) / **5.000 s**, 3 key frames; 5.1 Mbit/s |
| Playback | plays in Chrome `<video>`, time advances |
| Pixels | every decoded pixel opaque; \|ΔRGB\| vs preview 0.75 overall, 1.48 on the Hindi text (wrong-font control: 49.2) |

**Matrix:** all 8 categories in both formats (Hindi / English / mixed, 4 fonts, glow / shadow / outline / gradient text) and all **37 styles** as transparent WebM (covering all 8 effects, long messages, left/centre/right alignment): every export had the exact frame count, alpha on every frame, a transparent share within 3 % of the preview render (typically < 0.3 %), \|Δalpha\| ≤ 0.47 and opaque-text \|ΔRGB\| ≤ 9.4 (rainbow neon highest). 3 s WebM files: 3.6–6.1 MB.

**Speed (headless desktop Chrome):** MP4 ~50–80 frames/s, transparent WebM ~25–35 frames/s (a 15 s WebM takes ~13–18 s on this PC). While a 10 s WebM exported (8.7 s), the main thread kept 60 FPS (p99 frame gap 17.7 ms, worst 33 ms).

**Memory/cleanup:** main-thread heap 2.1 MB → 2.1 MB across 4 more 5 s exports (after forced GC); no export worker left running.

## 11. Not yet tested / pending

| Item | Status | What's needed |
| --- | --- | --- |
| Real Samsung Galaxy Z Fold6 in mobile Chrome (export UI cover/inner, fold/unfold, MP4, WebM with decoded alpha, playback, download, Web Share, memory, responsiveness) | **Done 2026-12-11**, all passed: see [PHASE5_DEVICE_TESTING.md](PHASE5_DEVICE_TESTING.md) | |
| Native Android build: *Save to Movies/WishKaro*, Capacitor share, Android ≤ 10 permissions | **Pending APK testing** | A debug build (needs JDK 21; APK generation is out of scope for Phase 5) |
| Import of the transparent WebM into an external video editor | **VN 2.20.0 (Android): fails, shows black** (platform VP9 decoder drops alpha; same for FFmpeg/libwebm reference files). Desktop editors: not tested | For VN use Green Screen MP4 ([PHASE5_GREEN_SCREEN.md](PHASE5_GREEN_SCREEN.md)), which works in VN. No WebM editor compatibility is claimed. |
| Firefox / Safari | Not tested | Firefox has WebCodecs (VP9; H.264 depends on OS); Safari lacks VP9-alpha encode and is expected to show WebM as unsupported |

### Fold6 connection steps

1. On the phone: **Settings → About phone → Software information**, tap **Build number** 7 times (Developer options).
2. **Settings → Developer options → USB debugging: on.**
3. Connect by USB, unlock the phone, accept **Allow USB debugging?** (tick *Always allow*).
4. On the PC: `adb devices -l` must list the phone as `device` (not `unauthorized`).
5. Web build on the phone without an APK: `npm run dev:host`, open `http://<PC-IP>:5173` in Chrome on the Fold6 (same Wi-Fi), or use `adb reverse tcp:5173 tcp:5173` and open `http://localhost:5173`. Inspect it from the PC at `chrome://inspect`. (WebCodecs needs a secure context; `localhost` via `adb reverse` qualifies, a LAN IP does not.)
6. APK testing (later phase): install JDK 21, then `npm run android:run`.

## 12. Known limitations

- Encoding uses the browser's encoders: speed and VP9 availability vary by device.
- The finished video is held in memory until saved (fine for ≤ 15 s; longer videos would stream to OPFS instead).
- The WebM colour/alpha split is a CPU copy per frame (in a helper worker).
- Transparent WebM carries two VP9 streams, so it is ~2–4× larger than the MP4 of the same animation.
- Worker memory isn't measurable from the page (`measureUserAgentSpecificMemory` needs cross-origin isolation); worker cleanup is verified by checking no worker remains after each export.
- If the user leaves the app mid-export on Android, the export may pause or fail (explained, never stuck).

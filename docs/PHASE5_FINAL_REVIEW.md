# Phase 5: Final review and fresh Fold6 test (2026-12-11)

Scope: the complete uncommitted Phase 5 work on `main` against HEAD `d7227e9` ("Complete Phase 4 - All 8 Animation Categories and Visual Audit"), plus a fresh test on the physical Samsung Galaxy Z Fold6.

**No commit, amend, reset, stash, push, deploy, branch change, APK build or Phase 6 work was performed.**

## 1. Summary

| Area | Result |
| --- | --- |
| Code review | 5 issues found, all fixed (section 3) |
| Lint / production build | Passed / passed |
| Unit tests | **114 / 114 passed** (10 files) |
| Browser tests | **469 / 469 passed**: canvas 83, animation 171, export 156 (real encodes), UI 59 |
| Phase 4 regression | Animation suite 171/171; Phase 4 screenshots **byte-identical to HEAD** (`git diff --quiet HEAD -- docs/screenshots/phase4`, 0 untracked) |
| Fresh physical Fold6 test (mobile Chrome) | **Passed** (section 5) |
| VN 2.20.0 Chroma Key on fresh phone-made Green Screen MP4s | **Passed: "all clean"** in all 3 clips (project owner's test, section 6) |
| Native Android (Capacitor) save / share | **Pending APK testing** (no APK built) |

## 2. Changed files (vs `d7227e9`)

**Modified (19):** `README.md`, `android/app/src/main/AndroidManifest.xml` (storage permissions ≤ API 29 only), `docs/ARCHITECTURE.md`, `package.json` + `package-lock.json` (`mediabunny` 1.66.5, pinned), `scripts/test-browser.mjs`, `src/animations/engine/renderFrames.js` (export frame timing: frame *i* at *i*/30), `src/components/export/ExportButton/ExportButton.jsx`, `src/components/export/ExportSettings/ExportSettings.jsx` + `.module.css`, `src/export/encoderSupport.js`, `src/export/index.js`, `src/export/mp4/index.js`, `src/export/webm/index.js`, `src/pages/HomePage/HomePage.jsx`, `src/services/nativeFileService.js`, `src/state/editorState.js`, `src/utils/filename.js`, `tests/browser/ui-tests.mjs`.

**New:** `src/export/{exportConfig,exportVideo,encodeVideo,fontFaces}.js`, `src/export/worker/exportWorker.js`, `src/export/greenscreen/{index,chromaSafe}.js`, `src/hooks/useVideoExport.js`, `src/services/videoSaveService.js`, `src/components/export/ExportProgress/`, `tests/browser/export-tests.js` + `export.html`, `tests/helpers/{mediaInspect,maskPlane}.js`, `tests/unit/{exportEngine,greenScreen,maskPlane,mediaInspect}.test.js`, `docs/PHASE5_{EXPORT_ENGINE,DEVICE_TESTING,GREEN_SCREEN,FINAL_REVIEW}.md`, `docs/screenshots/phase5/` (22 test screenshots).

Total tracked diff: 19 files, +403 / −59; plus the new files above.

## 3. Code review findings

Reviewed: WebM VP9-alpha, Normal MP4 and Green Screen MP4 pipelines; worker, encoder, cancellation, stall watchdog, error mapping; chroma-safe compositing; UI and state; Android download/share/save paths; docs and tests.

| # | Finding | Severity | Status |
| --- | --- | --- | --- |
| 1 | The Transparent WebM card said only that galleries/WhatsApp show alpha as black; since the VN investigation it is known that **VN on Android also shows it black**. Incomplete compatibility statement. | Medium (misleading) | **Fixed**: card detail now reads *"Gallery apps, WhatsApp and VN on Android show transparent areas as black; for VN use Green Screen MP4."* The spec'd lead text *"Transparent background – for supported video editors."* is unchanged. |
| 2 | README, ARCHITECTURE and the device-testing checklist still described two formats / listed the VN WebM test as pending. | Low (docs) | **Fixed**: three formats documented; checklist item 30 records the VN WebM failure and its cause. |
| 3 | Stale comment in `HomePage.jsx` ("MP4 always gets the selected background") no longer true with Green Screen. | Low | **Fixed**. |
| 4 | Test-only: the UI test and the phone driver chose an export card by searching its *whole* text, which broke once the WebM card's note mentioned "Green Screen MP4" (it matched the WebM card first). Found by the first full test run (UI suite stopped) and on the phone. | Test defect | **Fixed**: cards are matched by their exact title. UI suite re-run: 59/59. |

| 5 | **Intermittent dropped frames under load.** In the pre-commit full test run, one export (*WebM alpha: Round Balloons + rise-up*) came out with 86 of 90 frames. The worker's own check refused it, but reported it as `alpha-unavailable` (misleading), and MP4 exports had no frame-count check at all. The same export gave 90 / 90 frames in 10 / 10 isolated repeats, so it only happens under heavy CPU load (most likely the browser's VP9 encoder skipping frames; the exact cause inside Chrome's encoder is not confirmed). | Medium (intermittent failed export, misleading message) | **Fixed**: after encoding, the frame count is verified for **every** format (`assertCompleteOutput`); missing frames are reported as `frames-dropped` (*"The video encoder skipped frames twice (the device may be busy)…"*), and the worker **re-renders once automatically** (deterministic render, identical result; the UI shows *"Re-rendering (the encoder skipped frames)…"*). Missing alpha keeps its own error. |

Checked and found correct (no change needed):

- **Format isolation.** The green background and chroma-safe colour shift run only when `job.chromaKey` is set, which only `GREEN_SCREEN_FORMAT` sets. Unit tests assert Normal MP4 / WebM jobs keep `chromaKey: false` and their own backgrounds; browser tests re-export all 8 categories in those formats with unchanged results. The preview keeps the user's background for Green Screen (UI test: preview fully opaque, no green).
- **Animation rendering.** The only change under `src/animations/` is the export frame timing in `renderFrames.js`; categories, styles, effects and the text engine are untouched (animation suite 171/171, Phase 4 screenshots identical).
- **Durations / frame rate / filenames.** Frame count = duration × 30 for 3–15 s; timestamps from the index; filenames `wishkaro-<category>[-greenscreen]-<date>-<time>.<ext>` (verified on files from the phone).
- **Worker cleanup / stuck exports.** One worker per export, always terminated (success, error, cancel); 45 s watchdog while visible; cancel grace 1.5 s. Desktop: 0 worker targets after exports, heap 2.0 → 2.0 MB over 4 exports. Fold6: cancel stopped at 21 %, UI re-enabled, 0 worker targets.
- **Error handling.** Unsupported codec, worker start/crash, font failure, invalid settings, out-of-memory, storage/permission errors map to plain-language messages (tested on desktop and the phone).

## 4. Automated test results (desktop, headless Chrome 158)

| Run | Result |
| --- | --- |
| `npm run lint` | exit 0, no warnings |
| `npm run build` | exit 0 (main bundle 371 KB / 120 KB gzip; export worker chunk separate) |
| `npm test` unit (Vitest) | 114 / 114 |
| Browser: canvas | 83 / 83 |
| Browser: animation (all 126 combinations) | 171 / 171 |
| Browser: export (real WebCodecs encodes) | 156 / 156: WebM alpha (structure, raw alpha decode, `<video>` decode, preview fidelity), MP4, Green Screen MP4 (keyable background, exact encoder input, no content near the key), 8 categories × 3 formats, 37-style WebM matrix, cancel, errors, responsiveness, memory, worker cleanup |
| Browser: UI | 59 / 59 (re-run after fix #4) |

## 5. Fresh physical Fold6 test

Device: **Samsung Galaxy Z Fold6 SM-F956B**, Android **17** (API 37), build `CP2A.260605.016.F956BXXU4EZJC`, **Chrome 154.0.8037.57**, **VN 2.20.0**. Connected over USB debugging; app served by the project's Vite dev server (`npm run dev -- --host 127.0.0.1 --port 5173`) and opened at `http://localhost:5173` through `adb reverse` (secure context). Driven through the real app UI in mobile Chrome on the phone (not desktop emulation); the phone was folded and unfolded by the project owner.

Capabilities reported on the phone: H.264 1080 × 1920 hardware + software encode; VP9 software encode only; native VP9 `alpha:'keep'` not offered (the exporter doesn't need it); all three formats "Supported on this device".

**Exports (your draft: Hindi + English text in black, Baloo, Golden Butterflies, Sunset background):**

| Export | Display | Time | File | Progress | Main thread |
| --- | --- | --- | --- | --- | --- |
| Transparent WebM 5 s | cover | 2.73 s | `wishkaro-butterflies-2026-12-11-142451.webm`, 4.9 MB | 16 updates, 0→100 %, monotonic | 25 fps, worst gap 42 ms |
| Normal MP4 5 s | cover | 1.82 s | `wishkaro-butterflies-2026-12-11-142455.mp4`, 4.8 MB | 10 updates, monotonic | 61 fps |
| Green Screen MP4 5 s | cover | 4.98 s | `wishkaro-butterflies-greenscreen-2026-12-11-142546.mp4`, 4.7 MB | 31 updates, monotonic | 60 fps |
| Green Screen MP4 5 s (Nature › Green Forest) | inner | not measured (driver error, see note) | `wishkaro-nature-greenscreen-2026-12-11-142741.mp4`, 3.5 MB | n/a | n/a |
| Green Screen MP4 5 s (Neon › Laser Reveal) | inner | 6.28 s | `wishkaro-neon-lights-greenscreen-2026-12-11-142804.mp4`, 4.7 MB | 39 updates, monotonic | 60 fps |
| Transparent WebM 15 s, **cancelled** at 21 % | cover | 1.66 s to cancel | none | 0→21 % | 60 fps; button and cards re-enabled; 0 worker targets |

The live preview kept playing during every export. Every export's *Download* put the file in `/sdcard/Download/` ("Download started."). Note: the Nature clip's timing wasn't captured because the test driver returned early on a stale "Export cancelled." message; the export itself completed and its file was verified. During the WebM export, page frame rate dropped to ~25 fps (the earlier device session measured 60 fps); UI stayed usable.

**Downloaded files, pulled to the PC and verified independently** (spec-written WebM/MP4 parsers; Chrome `<video>` decode; raw WebCodecs decode of the alpha stream):

| File | Verified |
| --- | --- |
| WebM | `webm`, `V_VP9`, 1080 × 1920, AlphaMode 1, **150 / 150 frames with alpha**, 0 → 4967 ms, 5.000 s. Frame by frame: 150 colour + 150 alpha frames decode, timestamps paired, **corners alpha 0 in all 150 frames**, partial alpha (glow) in 126 frames, opaque content in 136 (median 93.9 % transparent / 2.5 % partial / 3.5 % opaque) |
| Normal MP4 | `isom`, moov first, H.264 High @ 4.0, 1080 × 1920, 150 frames, 30.000 fps, 5.000 s; plays; 100 % opaque; **selected Sunset gradient** behind the animation (top purple, bottom orange), no green |
| Green Screen MP4 (butterflies, nature, neon) | H.264 High @ 4.0, 1080 × 1920, 150 frames, 30.000 fps, 5.000 s; play; 100 % opaque; frame corners exactly (0, 255, 0); first second 99–100 % exact key green (butterflies, nature); remaining non-key pixels are content and glow blended onto the green (normal spill) |

**Layouts and fold/unfold:**

| Step | Result |
| --- | --- |
| Cover (368 × 813 CSS px) | stacked tabs, no horizontal overflow, preview 9:16, playing |
| Unfold → inner (707 × 676) | split layout, no overflow, preview 9:16, playing; message, category, style, font preserved |
| Fold → cover | stacked again, no overflow, playing; message, category, style, font, selected format preserved |

After testing, the owner's draft was restored from a backup taken before the test (verified: same message, style, font, format), the "stay awake" setting was restored to `0`, the ADB tunnels removed and the dev server stopped.

## 6. VN Chroma Key result

Three fresh Green Screen MP4s made on the Fold6 (butterflies with the owner's Hindi/English text, glitter trails and thin edges; Nature forest with leaves; Neon laser with glow), imported into **VN 2.20.0** as Overlay/PiP with Chroma Key on green by the project owner: **"All clean"**. The green disappeared in all three; text, particles, leaves, glow, thin edges and neon intact; no fringe, flicker or missing content, including the first second.

Transparent WebM in VN remains **not supported by VN on Android** (documented in PHASE5_DEVICE_TESTING.md item 30: VN decodes WebM with Android's hardware VP9 decoder, which drops alpha; FFmpeg and libwebm reference files behave the same). Its alpha was verified with decoders that support VP9 alpha (Chrome `<video>` and a raw WebCodecs decode of the alpha stream), see section 5.

## 7. Known limitations

- **Native Android (Capacitor) paths not verified:** *Save to Movies/WishKaro*, native share sheet, Android ≤ 10 permission flow. Pending APK testing.
- **Transparent WebM:** no alpha in VN on Android (platform decoder limitation); desktop editors not tested. Use Green Screen MP4 for VN.
- **Green Screen MP4:** green-tinted content is shifted to olive/aqua in this export only; H.264 is lossy (background keeps the key hue, but not every pixel is bit-exact after decoding, especially in the first frames on desktop and around fast motion); 4:2:0 chroma gives thin edges slight green; slower than Normal MP4 (desktop 18–29 fps; phone ~5–6 s for a 5 s clip).
- **Encoding speed depends on the device:** VP9 is software-only on the Fold6.
- Not tested: landscape orientation, export with the app backgrounded/screen off, Firefox/Safari, desktop video editors.

## 8. Git state

- Branch: `main`
- HEAD: `d7227e918e1b36756177e6ccb249f4ffbe30ec1c` ("Complete Phase 4 - All 8 Animation Categories and Visual Audit")
- No stashes, no remote configured, nothing pushed.
- Working tree (`git status --short`): 19 modified tracked files and 21 untracked entries (the new files/folders in section 2, including this report), all Phase 5 work, uncommitted.

Confirmed: **no commit, amend, reset, stash, push, deploy, branch change, APK build or Phase 6 work was performed.**

# Phase 5: Device and external validation (Samsung Galaxy Z Fold6)

Procedure for testing the video export on a real Fold6 without an APK (web build in mobile Chrome), what was measured on 2026-12-11, and what still needs an Android build or a video editor.

Device used: **SM-F956B (Galaxy Z Fold6)**, Android 17 (API 37), build `CP2A.260605.016.F956BXXU4EZJC`, Chrome 154, Android System WebView 158, 11 GB RAM. Cover display 968 × 2376 (CSS 368 × 813 @ 2.625), inner display 1856 × 2160 (CSS 707 × 676 @ 2.625).

---

## 1. Connect the Fold6 with USB debugging

1. Phone: **Settings → About phone → Software information** → tap **Build number** 7 times (enter the PIN if asked). *Developer options* appears in Settings.
2. **Settings → Developer options → USB debugging: on.**
3. Connect the phone to the PC with a USB data cable, unlock it, and accept **Allow USB debugging?** (tick *Always allow from this computer*).
4. PC: `adb devices -l` must list the phone as `device`:
   ```
   <serial>   device product:q6qxins model:SM_F956B device:q6q
   ```
   `unauthorized` = accept the prompt on the phone; nothing listed = try another cable/port, or set USB mode to *File transfer*.

## 2. Run the Vite development server

```bash
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

`--host 127.0.0.1` matters on Windows: by default Vite listens on IPv6 `[::1]` only, while `adb reverse` connects to IPv4 `127.0.0.1`, so the phone gets *connection refused* (seen during testing). `npm run dev:host` (all interfaces) also works.

## 3. Open it on the phone with ADB reverse

```bash
adb reverse tcp:5173 tcp:5173          # phone's localhost:5173 → PC's 127.0.0.1:5173
adb shell am start -a android.intent.action.VIEW -d http://localhost:5173/ com.android.chrome
```

Use `http://localhost:5173`, **not** the PC's LAN IP: WebCodecs, OffscreenCanvas-in-worker and Web Share need a *secure context*, and `localhost` is one while `http://192.168.x.x` is not (export would be reported unsupported).

Optional, remote inspection from the PC: open `chrome://inspect` in desktop Chrome, or forward the DevTools socket: `adb forward tcp:9333 localabstract:chrome_devtools_remote` (then `http://localhost:9333/json/list`).

Keep the screen on during long exports (the default 30 s timeout throttles the tab): *Developer options → Stay awake* while charging, or `adb shell svc power stayon usb` (undo: `adb shell settings put global stay_on_while_plugged_in 0`).

When done: `adb reverse --remove tcp:5173`, `adb forward --remove tcp:9333`, stop the dev server.

## 4. Desktop vs mobile Chrome capabilities

Same probe page in both (`VideoEncoder.isConfigSupported` at 1080 × 1920, 30 fps, 8 Mbit/s):

| Capability | Desktop Chrome 158 (Windows 11, headless) | Fold6 mobile Chrome 154 |
| --- | --- | --- |
| Secure context, Worker, OffscreenCanvas, VideoEncoder, VideoFrame | yes | yes |
| H.264 `avc1.640028` any / hardware / software | yes / yes / yes | yes / **yes** / yes |
| VP9 `vp09.00.40.08` any / hardware / software | yes / yes / yes | yes / **no** / yes |
| VP9 native `alpha: 'keep'` | no | **no** |
| VP9 decode | yes | yes |
| Web Share with files | yes | yes |
| App reports MP4 / Transparent WebM supported | yes / yes | yes / yes |

The device does **not** offer native VP9 alpha encoding (neither does desktop Chrome). The app doesn't need it: it encodes the alpha plane as a second VP9 stream (software VP9 on the Fold6). Whether that yields a genuine alpha video was therefore decided by decoding real output, below.

## 5. Recorded results on the Fold6

### 5.1 Automated export suite in mobile Chrome

`http://localhost:5173/tests/browser/export.html?quick`: real exports in the app's worker on the phone, validated on the phone (container parser, Chrome `<video>` decode, raw WebCodecs decode of the alpha stream, comparison with the preview render). **70 / 70 checks passed** (all 8 categories × both formats, Hindi / English / mixed, 4 fonts, glow / shadow / outline / gradient text; cancel; error paths; responsiveness).

Transparent WebM (heart fireworks, mixed text, 3 s), decoded **on the phone**:

| Check | Result |
| --- | --- |
| Structure | `webm`, `V_VP9`, 1080 × 1920, AlphaMode 1, 90 / 90 frames with alpha, 33.34 ms apart, 3.000 s |
| Chrome `<video>` decode, final frame | **alpha 0: 83.0 %, partial: 12.74 %, alpha 255: 4.25 %**; corners transparent |
| Raw alpha stream (WebCodecs, RGBA output on Android) | min 0, max 255: 87.8 % ≈0, 5.0 % ≈255, 7.2 % between |
| Over a green layer | 83.0 % green shows through, 0.00 % black |
| vs preview render | mean \|Δalpha\| 0.00–0.27; text \|ΔRGB\| 1.08 |

MP4 (love particles, Hindi, 5 s): `isom`, moov first, H.264 High @ 4.0, 1080 × 1920, 150 frames, 30.000 fps, 5.000 s, plays, every pixel opaque, \|ΔRGB\| vs preview 0.94 (Hindi text 1.57; wrong-font control 22.2).

### 5.2 Through the app UI

| Run | Display | Export time | File | Main thread during export |
| --- | --- | --- | --- | --- |
| MP4, 15 s, fireworks, mixed text | cover | **4.50 s** | 15.0 MB (8.0 Mbit/s) | 59 fps, p99 17 ms, worst 33 ms |
| Transparent WebM, 15 s, same | cover | **7.54 s** | 19.1 MB (10.2 Mbit/s) | 60 fps, p99 17 ms, worst 25 ms |
| Transparent WebM, 5 s, rose petals | inner | 3.07 s | 4.0 MB | 57 fps, p99 33 ms, worst 83 ms |
| MP4, 15 s, rose petals | inner | 4.66 s | 15.1 MB | 57 fps, p99 17 ms, worst 33 ms |

The preview kept playing during every export. No errors.

**Downloaded files** (Chrome → `/sdcard/Download/`), pulled to the PC and checked independently:

- `wishkaro-fireworks-2026-12-11-113411.mp4`: `isom`, moov first, avc1 High @ 4.0, 1080 × 1920, 450 frames, 30.000 fps, 15.000 s, 8 key frames.
- `wishkaro-fireworks-2026-12-11-113448.webm`: `V_VP9`, 1080 × 1920, AlphaMode 1, 450 frames, **450 with alpha**, 0 → 14 967 ms. Decoded in **desktop** Chrome: alpha 0 / partial / 255 = 81.4 / 14.0 / 4.6 % at 5 s, 79.6 / 14.9 / 5.6 % at 10 s; over green: 0.00 % black at every sampled time.
- Android's media store indexed both (duration 15000, 1080 × 1920, `video/mp4`, `video/webm`).

**Playback outside the browser:** the MP4 opened in **Samsung Video Player** (`MediaSession state=PLAYING`, no error); the frame showed the Hindi + English + emoji text over the gradient with fireworks.

**Share (Web Share API):** *Share* opened the Android share sheet; dismissing it returned to the app with no error.

### 5.3 Layouts and fold/unfold

| Step | Result |
| --- | --- |
| Cover screen (368 × 813) | stacked tab layout, Export panel fits, no horizontal overflow (screenshot checked) |
| Unfold → inner (707 × 676) | split layout (preview left, editor right), no overflow, preview 9:16, playing; draft preserved |
| Fold → cover | stacked layout again, no overflow, preview 9:16 and animating; message, category, style, font and format preserved |
| Reload | draft restored from local storage |

Samsung briefly showed *Recents* while folding before Chrome resumed on the cover screen; that is One UI behaviour, not the app.

### 5.4 Memory and thermals

| When | Chrome GPU process | WishKaro renderer | System MemAvailable |
| --- | --- | --- | --- |
| Before tests | 205 MB | 163 MB | 2.35 GB |
| After ~25 exports + decodes | 408–478 MB | 196–249 MB | 2.68–2.89 GB |
| After reloading the tab, idle | 448 MB | 229 MB | 2.85 GB |

The page's own JS heap after GC: **17.7 MB**. The GPU-process growth mostly survives a reload of the tab, so it is held by Chrome's shared GPU process (codec / texture caches across tabs), not by the WishKaro page; not attributable to a WishKaro leak from these measurements. Thermal status 0 (none) throughout; battery 33–36 °C while charging over USB.

## 6. Browser download vs native (Capacitor) integration

| Path | What was tested | Status |
| --- | --- | --- |
| **Browser** (mobile Chrome, this procedure) | *Download* → file in `/sdcard/Download/`; *Share* → Web Share sheet | **Verified** |
| **Native** (Capacitor APK): *Save to Movies/WishKaro* (Filesystem plugin), native share sheet (Share plugin), Android ≤ 10 permissions | Needs an Android build | **Pending APK testing**: no APK was built (out of scope for Phase 5; needs JDK 21) |

Native code paths exist (`src/services/videoSaveService.js`, `shareService.js`) but have only run in the browser branch so far.

## 7. External video editor: transparency check

Sample files: `wishkaro-fireworks-2026-12-11-113448.webm` (on the phone in *Download*; also pulled to the PC) or `%TEMP%\wishkaro-export-samples\wishkaro-sample-transparent.webm`.

**Status: pending.** The project owner will test **VN Video Editor** on the Fold6 manually. No editor (VN or any other) is claimed to support WishKaro's transparent WebM until that result is confirmed.

1. Open the editor. Installed and available to try: **VN Video Editor** (Fold6, the planned test) and Clipchamp (PC). Whether either handles VP9-alpha WebM is unknown; this test decides it.
2. Put any ordinary video or a solid colour/photo on the **lower track** (V1).
3. Import the WebM and place it on the **track above** (V2, or *Overlay / PIP* in mobile editors), starting at the same time, full frame.
4. Check at the start (0 s, mostly empty), the middle and the end (text settled):
   - the lower video is visible everywhere except where text and particles are;
   - **no black (or white) rectangle** behind the animation;
   - glows and sparks blend softly (partial transparency), not as hard dark edges;
   - text and particles are fully visible and sharp.
5. If the whole frame is black except the animation, the editor ignored the alpha stream (an editor limitation). Confirm the file itself is fine by opening it in Chrome on a non-black page, or re-run the green-layer check from `npm test`.
6. Record: editor and version, platform, result (pass / black box / not importable), screenshot.

## 8. Checklist (2026-12-11)

| # | Item | Status |
| --- | --- | --- |
| 1 | Fold6 detected over USB debugging (`adb devices`) | **Passed** |
| 2 | Vite dev server reachable from the phone via `adb reverse` (after `--host 127.0.0.1`) | **Passed** |
| 3 | Secure context on the phone (`localhost`) | **Passed** |
| 4 | Desktop Chrome capability probe | **Passed** |
| 5 | Mobile Chrome capability probe (H.264 hw+sw, VP9 sw, no native VP9 alpha) | **Passed** (recorded) |
| 6 | Automated export suite in mobile Chrome (70 checks) | **Passed** |
| 7 | MP4 export via UI, cover screen, 15 s (4.50 s, 15.0 MB) | **Passed** |
| 8 | MP4 export via UI, inner screen, 15 s (4.66 s, 15.1 MB) | **Passed** |
| 9 | Transparent WebM export via UI, cover, 15 s (7.54 s, 19.1 MB) | **Passed** |
| 10 | Transparent WebM export via UI, inner, 5 s (3.07 s, 4.0 MB) | **Passed** |
| 11 | WebM alpha genuinely present (decoded on the phone and, from the downloaded file, on desktop) | **Passed** |
| 12 | Browser download to `/sdcard/Download` | **Passed** |
| 13 | Downloaded MP4 / WebM structure verified on the PC | **Passed** |
| 14 | MP4 playback in Chrome `<video>` on the phone | **Passed** |
| 15 | MP4 playback in Samsung Video Player | **Passed** |
| 16 | Web Share sheet opens; cancel handled | **Passed** |
| 17 | Cover-screen layout | **Passed** |
| 18 | Inner-screen layout | **Passed** |
| 19 | Unfold transition keeps state | **Passed** |
| 20 | Fold transition keeps state | **Passed** |
| 21 | UI responsiveness during export (57–60 fps) | **Passed** |
| 22 | Memory: page heap stable; no low-memory or thermal events | **Passed** (GPU-process growth noted, see 5.4) |
| 23 | Errors during real device exports | **Passed**: none occurred |
| 24 | Landscape orientation (cover or inner) during export | **Not tested** |
| 25 | Export while the app is backgrounded / screen off | **Not tested** |
| 26 | WebM playback in Samsung Gallery / Video Player | **Not tested** (gallery apps show alpha as black by design) |
| 27 | Native *Save to Movies/WishKaro* (Capacitor Filesystem) | **Pending APK testing** (APK out of scope for Phase 5, JDK 21 not installed) |
| 28 | Native share sheet (Capacitor Share plugin) | **Pending APK testing** |
| 29 | Android ≤ 10 storage permission flow | **Pending APK testing** (also needs an Android ≤ 10 device) |
| 30 | Transparent WebM in an external video editor (VN 2.20.0) | **Failed in VN** (project owner, 2026-12-11): shown on black. Cause: VN decodes WebM with Android's hardware VP9 decoder (`c2.qti.vp9.decoder`), which drops alpha; reference VP9-alpha files from FFmpeg and libwebm behave the same, so it is a VN/Android limitation, not the file. Use Green Screen MP4 for VN (works, see PHASE5_GREEN_SCREEN.md). |
| 31 | Firefox / Safari | **Not tested** |

No test failed.

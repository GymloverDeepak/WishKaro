# Phase 5: Green Screen MP4 (chroma key)

A third export format for editors that can't read alpha video. VN on Android is the motivating case: it decodes WebM with Android's hardware VP9 decoder, which drops the alpha stream, so Transparent WebM shows a black background there (see the investigation in the Phase 5 report). The two existing formats are unchanged:

| Export card | Output | Background |
| --- | --- | --- |
| Normal MP4 | H.264 MP4 | the selected colour / gradient / image |
| Transparent WebM | VP9 + alpha WebM | transparent |
| **Green Screen MP4** (new) | H.264 MP4 | **pure chroma green #00FF00** |

Card text: *"Green background – remove it using Chroma Key in VN or another video editor."*

**VN (Android) result:** the project owner tested both samples in **VN 2.20.0 on the Galaxy Z Fold6** on 2026-12-11: the green was fully removed with Chroma Key, and text, particles, leaves and neon stayed visible with no fringe or flicker (section 6). Other editors have not been tested.

## 1. Specification

| | |
| --- | --- |
| Resolution / aspect | 1080 × 1920, 9:16 portrait |
| Frame rate / length | 30 FPS; 3, 5, 8, 10 or 15 s (the same presets as the other formats) |
| Codec / container | H.264 High @ 4.0 (`avc1.640028`), MP4 with `moov` first, ~8 Mbit/s target |
| Background | exactly RGB(0, 255, 0) in every frame given to the encoder; every pixel opaque |
| Content | the same animation, text, particles, effects and timing as the preview (all 8 categories, 37 styles, 8 effects; Hindi, English, mixed) |
| Filename | `wishkaro-<category>-greenscreen-<YYYY-MM-DD>-<HHMMSS>.mp4` |

The user's background choice is ignored for this format, and the editor preview keeps showing it (the green exists only in the exported file).

## 2. How it is rendered

Same worker, same scene and the same H.264 encoder as Normal MP4. Only the per-frame step differs:

1. The scene renders the frame on a **transparent** canvas (as for Transparent WebM).
2. `compositeOverChromaGreen` (`src/export/greenscreen/chromaSafe.js`) reads the frame and, in one pass:
   - pixels with alpha 0 → exactly (0, 255, 0, 255);
   - content colours → chroma-safe colour (section 3);
   - partially transparent pixels (glow, anti-aliasing) → straight-alpha *source-over* onto the green, exactly as the canvas would composite them.
3. The result goes to an opaque canvas that the H.264 encoder reads.

Nothing else changes: the Normal MP4 and Transparent WebM code paths don't run this step (unit-tested: their jobs keep `chromaKey: false` and their own backgrounds).

Cost: one frame readback and a pixel pass per frame. Headless desktop Chrome: ~18–29 frames/s (Normal MP4 ~80), i.e. a 15 s green-screen export takes ~15–25 s on the test PC.

## 3. Chroma-key safety (this export only)

Chroma keyers remove pixels whose **hue** is close to the key, largely regardless of brightness. Several animations use greens that sit almost exactly on the key's hue (measured in the BT.709 Cb/Cr plane):

| Colour | Used for | Hue distance from #00FF00 |
| --- | --- | --- |
| `#4caf50`, `#2e7d32`, `#66bb6a`, `#3f8f4a` | leaves, forest, butterflies | 2–6° |
| `#39ff88`, `#4dff9a` | neon laser, green sparks | 19–21° |
| `#58d68d`, `#caffbf`, `#7cc36a` | balloons, leaves | 7–20° |
| any custom text colour near green | text | any |

A keyer set to remove the background would remove these too. So, **in this export only**, content colours within 75° of the key get a new hue; **brightness and saturation are kept**:

- greens from the yellow side up to +12° (leaves, grass, pure #00FF00) → **lime / olive** (≥ 50° from the key), all in the same direction so foliage stays one consistent colour;
- bluish greens (+12° … +75°, neon mint) → **aqua** (≥ 50° from the key);
- the mapping is continuous at ±75°; colours ≥ 75° away (gold, white, pink, red, purple, blue …) and near-greys are **untouched**.

Examples: `#4caf50 → #989c28`, `#2e7d32 → #6b6e12`, `#39ff88 → #32f6f4`, `#00ff00 → #c6ce00`; `#f5c451` (gold text) unchanged.

Visible consequence: **green foliage looks olive and neon green looks aqua in the green-screen export.** Nothing is removed; text and particles keep their shape, glow and brightness. The preview, Normal MP4 and Transparent WebM keep the original greens.

## 4. Known limitations

- **H.264 is lossy.** Every frame given to the encoder is exact #00FF00 wherever nothing is drawn. After decoding, the background keeps the key's hue everywhere (≤ 3°), but not always bit-exact (0, 255, 0): the encoder starts at lower quality (frame 0 decodes about 4 levels off, about (0, 251, 4)), and fast motion (fireworks) causes small deviations. Chroma keyers tolerate this; it is not visible.
- **4:2:0 chroma subsampling.** H.264 stores colour at half resolution, so the outer pixel of thin content (1–2 px sparks, glyph edges) takes on some green. A keyer may soften those edges slightly. The tests count this "edge bleed" separately; content interiors are never near the key.
- **Slower than Normal MP4** (section 2).
- **Green spill:** semi-transparent glows are blended with green, as with any green screen; most editors have a despill/edge control.

## 5. Testing

Unit (`tests/unit/greenScreen.test.js`): all animation greens end ≥ 50° from the key with brightness and saturation kept; non-green colours exactly unchanged; leaf greens go one way; continuity; transparent → exactly (0, 255, 0); opaque output; alpha blending; job/format/filename/state; other formats unchanged.

Browser, real encodes (`tests/browser/export-tests.js`), decoded with Chrome's `<video>` pipeline and checked with the independent MP4 parser:

- Green Forest (the greenest style), Hindi, 5 s: container, codec, 1080 × 1920, 150 frames, 30 FPS, 5 s, playback, all pixels opaque, encoder input exact, decoded background keyable / exact share, no content interiors near the key (with a control showing many would be without the adjustment), text visible and matching the reference.
- Worst case: pure #00FF00 text over neon-green lasers.
- All 8 categories as Green Screen MP4 (Hindi / English / mixed text, different fonts and text looks), alongside the unchanged Normal MP4 and Transparent WebM.
- UI: the third card and its text, a real export from the UI, filename, preview unchanged.

Results: see section 7.

## 6. VN test (manual)

**Result (2026-12-11, VN 2.20.0, Galaxy Z Fold6, tested by the project owner): works fully.** In both samples the green was removed completely; Hindi / English text, particles, olive leaves and aqua neon remained visible; no green fringe or flicker.

Sample files on the Fold6: `Download/WishKaro-greenscreen-test/` (`wishkaro-sample-greenscreen-nature.mp4`, 5 s, Green Forest with Hindi text; `wishkaro-sample-greenscreen-neon-green-text.mp4`, 3 s, Laser Reveal with pure #00FF00 text). Procedure used:

1. Open VN → **New project** → add any normal video or photo as the main clip.
2. Tap **Overlay / Picture-in-Picture** (the layered-clip option) and add one of the green-screen MP4s; stretch it to the full frame and full length of the main clip.
3. Select the overlay clip → **Chroma Key** (in VN's clip editing tools; in some versions under *Effects* or *Cutout*).
4. Pick the colour **green** (or use the eyedropper on the green background).
5. Raise the **intensity / tolerance** slider until the green disappears; increase **edge / shadow** slightly if there's a green fringe.
6. Play through the whole clip and check:
   - the main clip is visible everywhere except where text and particles are;
   - Hindi and English text is complete and readable;
   - particles, glow and sparks are visible (in the nature sample, leaves are olive, not removed; in the neon sample, the green text and lasers appear aqua, not removed);
   - no green border or flicker remains at the start (the first second) or around moving particles.
7. Record VN version, the slider values that worked, a screenshot, and whether anything was removed that shouldn't be.

## 7. Results (desktop Chrome 158, headless, 2026-12-11)

**Green Forest, Hindi text, 5 s** (decoded with Chrome's `<video>`; container read with the independent MP4 parser):

| Check | Result |
| --- | --- |
| Container / codec | `isom`, `moov` before `mdat`, `avc1` High profile |
| Size / frames / rate / length | 1080 × 1920, 150 frames, 30.000 FPS, 5.000 s; plays |
| Opaque | every decoded pixel alpha 255 (7 frames checked) |
| Encoder input | exactly RGB(0, 255, 0) wherever nothing is drawn, in every checked frame |
| Decoded background (≥ 16 px from content) | **100 % keyable** (key hue ±3°, ≥ 90 % chroma) in every checked frame; exactly (0, 255, 0): frame 0 0 % (uniform offset, mean 4.0, max 7), 0.5 s 30 %, 1 s 97 %, 1.5 s 95 %, 2 s 98 %, 2.5 s 99.8 %, 5 s 99.3 % |
| Content interiors near the key | **0** in every frame (would be 64–328 per frame without the adjustment) |
| Codec edge bleed | 4–25 sampled edge pixels per frame take green chroma from 4:2:0 subsampling |
| Text | Hindi text area matches the composited reference (\|ΔRGB\| 1.40) and is visible |
| Speed | 17.6 frames/s (5 s clip in 8.5 s), 1.67 MB |

**Worst case**, pure #00FF00 text over neon-green lasers: 0 content interiors near the key (1295 without the adjustment), text visible.

**All 8 categories as Green Screen MP4** (3 s, mixed Hindi + English, various fonts and text looks): all passed: 90 frames, opaque, background 100 % keyable, 0 content interiors near the key (Flower Bloom 1042 and Colorful Butterflies 728 without the adjustment), text \|ΔRGB\| 1.3–3.1. Exactly-(0, 255, 0) share of clear background in the last frame: 88.0 % (fireworks, fast motion, max deviation 19) to 100 % (clouds). 0.8–2.1 MB each, 19–29 frames/s.

**Other formats unchanged:** the same run exported all 8 categories as Normal MP4 and Transparent WebM with the same results as before (alpha on every WebM frame, MP4 opaque with the selected background).

**VN:** works fully on the Fold6 (manual test by the project owner, section 6).

**Fresh Fold6 run (2026-12-11, final review):** three Green Screen MP4s exported on the phone itself (Golden Butterflies with the owner's Hindi/English text; Nature › Green Forest; Neon › Laser Reveal), each H.264 1080 × 1920, 150 frames, 30 FPS, 5 s, fully opaque, corners exactly (0, 255, 0); in VN 2.20.0 with Chroma Key: "all clean" in all three (owner's test). Details in [PHASE5_FINAL_REVIEW.md](PHASE5_FINAL_REVIEW.md).

// UI tests: drive the real app in headless Chrome and verify layout and the
// preview canvas pixels. Run via scripts/test-browser.mjs.

const STORAGE_KEY = 'wishkaro:editor:v1'
const MIXED = 'हर हर महादेव – Happy Birthday Deepak'
const SAFE = { top: 200, right: 80, bottom: 280, left: 80, width: 1080, height: 1920 }

export const VIEWPORTS = [
  { name: '360x640', width: 360, height: 640, dpr: 2, mobile: true },
  { name: '390x844', width: 390, height: 844, dpr: 3, mobile: true },
  { name: '820x1180', width: 820, height: 1180, dpr: 2, mobile: true },
  { name: '1440x900', width: 1440, height: 900, dpr: 1, mobile: false },
  { name: 'fold6-cover', width: 369, height: 905, dpr: 2.625, mobile: true },
  { name: 'fold6-cover-landscape', width: 905, height: 369, dpr: 2.625, mobile: true },
  { name: 'fold6-inner', width: 707, height: 823, dpr: 2.625, mobile: true },
  { name: 'fold6-inner-landscape', width: 823, height: 707, dpr: 2.625, mobile: true },
]

// Injected into the page.
const HELPERS = `
window.__t = {
  q: (sel) => document.querySelector(sel),
  byLabel(text) {
    const label = [...document.querySelectorAll('label')].find((l) => l.textContent.trim() === text)
    return label && (label.control || document.getElementById(label.htmlFor))
  },
  setValue(el, value) {
    const proto = Object.getPrototypeOf(el)
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value)
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
  },
  visible(el) {
    if (!el) return false
    const s = getComputedStyle(el), r = el.getBoundingClientRect()
    return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0 && !el.closest('[data-active="false"]') && !el.closest('dialog:not([open])')
  },
  click(text) {
    const el = [...document.querySelectorAll('button, label, a')].find((e) => this.visible(e) && (e.textContent.trim() === text || e.getAttribute('aria-label') === text))
    if (!el) throw new Error('No visible control: ' + text)
    el.click()
  },
  pressed(text) {
    return [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === text)?.getAttribute('aria-pressed') === 'true'
  },
  engine() {
    return document.querySelector('figure canvas').__wishkaroEngine
  },
  /**
   * The live preview scene's message layer alone (particles excluded), at its
   * settled state and preview resolution, in 1080 × 1920 output coordinates.
   * This is exactly what the scene draws for the text, from the same sprites.
   */
  ink(threshold = 8) {
    const preview = document.querySelector('figure canvas'), scale = preview.width / 1080
    const text = this.engine()?.scene?.debug?.text
    const c = document.createElement('canvas')
    c.width = preview.width
    c.height = preview.height
    const ctx = c.getContext('2d', { willReadFrequently: true })
    if (text) {
      text.update(1e6) // settled (the scene re-updates it on its next frame)
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      text.draw(ctx, { s: scale, e: 0, f: 0 })
    }
    return this.measure(ctx, scale, threshold)
  },
  /** Whole preview canvas: fully transparent share and a content signature. */
  frame() {
    const c = document.querySelector('figure canvas')
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
    let zero = 0, sum = 0
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) zero++
      sum = (sum + d[i] * 3 + d[i + 1] * 5 + d[i + 2] * 7 + d[i + 3] * 11) % 2147483647
    }
    return { transparentShare: zero / (d.length / 4), signature: sum }
  },
  measure(ctx, scale, threshold) {
    const c = ctx.canvas
    const d = ctx.getImageData(0, 0, c.width, c.height).data
    let minX = 1e9, minY = 1e9, maxX = -1, maxY = -1, count = 0, maxAlpha = 0, sum = 0
    for (let i = 0; i < d.length; i += 4) {
      sum = (sum + d[i] * 3 + d[i + 1] * 5 + d[i + 2] * 7 + d[i + 3] * 11) % 2147483647
      const a = d[i + 3]
      if (a > maxAlpha) maxAlpha = a
      if (a > threshold) {
        const p = i / 4, x = p % c.width, y = (p / c.width) | 0
        count++
        if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y
      }
    }
    return { count, maxAlpha, signature: sum, minX: minX / scale, minY: minY / scale, maxX: (maxX + 1) / scale, maxY: (maxY + 1) / scale }
  },
  audit() {
    const vw = document.documentElement.clientWidth
    const overflow = []
    for (const el of document.querySelectorAll('body *')) {
      if (!this.visible(el) || el.closest('.visually-hidden')) continue
      const r = el.getBoundingClientRect()
      if (r.right > vw + 1 || r.left < -1) overflow.push(el.tagName + '.' + [...el.classList].join('.'))
    }
    const targets = [
      ...document.querySelectorAll('button, select, textarea, a[href], input[type=range]'),
      ...[...document.querySelectorAll('input[type=radio], input[type=color], input[type=file]')].map((i) => i.closest('label') ?? document.querySelector('label[for="' + i.id + '"]')),
    ].filter((el) => el && this.visible(el))
    const small = targets.map((el) => [el, el.getBoundingClientRect()]).filter(([, r]) => r.width < 44 || r.height < 44)
      .map(([el, r]) => (el.getAttribute('aria-label') || el.textContent).trim().slice(0, 20) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height))
    const stage = document.querySelector('figure').getBoundingClientRect()
    const tabs = document.querySelector('nav[aria-label="Editor sections"]')
    return {
      horizontalScroll: document.documentElement.scrollWidth > vw,
      overflow, small,
      ratio: stage.width / stage.height,
      stageVisible: stage.top >= 0 && stage.bottom <= innerHeight,
      mode: this.visible(tabs) ? 'stacked' : 'split/wide',
    }
  },
}
'ok'`

export async function runUiTests(page, baseUrl, saveScreenshot) {
  const results = []
  const check = (name, pass, detail = '') => results.push({ name, pass: Boolean(pass), detail: String(detail) })
  const E = (expression) => page.evaluate(expression)
  const settle = () => page.sleep(250)
  const load = async () => {
    await page.navigate(baseUrl)
    await E(HELPERS)
    await page.waitFor(`!document.querySelector('[role=status]')`) // "Loading fonts…" gone
    await settle()
  }
  const inSafeArea = (ink) =>
    ink.count > 0 && ink.minX >= SAFE.left - 1 && ink.minY >= SAFE.top - 1 && ink.maxX <= SAFE.width - SAFE.right + 1 && ink.maxY <= SAFE.height - SAFE.bottom + 1
  const fmt = (i) => `ink x ${Math.round(i.minX)}–${Math.round(i.maxX)}, y ${Math.round(i.minY)}–${Math.round(i.maxY)}`

  await page.navigate(baseUrl)
  await E(`localStorage.clear()`)

  // --- Every viewport: layout + Hindi canvas rendering ---------------------
  for (const vp of VIEWPORTS) {
    await page.setViewport(vp.width, vp.height, vp.dpr, vp.mobile)
    await load()
    await E(`__t.setValue(__t.q('textarea'), ${JSON.stringify(MIXED)})`)
    await page.waitFor(`!document.querySelector('[role=status]')`)
    await settle()
    const a = await E('__t.audit()')
    check(
      `${vp.name}: no horizontal scroll/overflow, touch targets ≥ 44px, 9:16 preview visible`,
      !a.horizontalScroll && a.overflow.length === 0 && a.small.length === 0 && Math.abs(a.ratio - 0.5625) < 0.002 && a.stageVisible,
      `${a.mode}; overflow ${a.overflow.length}; small ${JSON.stringify(a.small)}; ratio ${a.ratio.toFixed(4)}`,
    )
    await E(`__t.click('Transparent')`)
    await settle()
    const ink = await E('__t.ink()')
    check(`${vp.name}: Hindi + English message drawn on canvas inside the safe area`, inSafeArea(ink), fmt(ink))
    await E(`__t.click('Background')`)
    await settle()
    await saveScreenshot(`${vp.name}.png`, await page.screenshot())
  }

  // --- Text controls drive the real canvas (Fold6 cover screen) -------------
  await page.setViewport(369, 905, 2.625, true)
  await load()
  await E(`__t.setValue(__t.q('textarea'), ${JSON.stringify(MIXED)})`)
  await E(`__t.click('Text')`)
  await E(`__t.click('Transparent')`)
  await page.waitFor(`!document.querySelector('[role=status]')`)
  await settle()
  const ink = (threshold) => E(`__t.ink(${threshold ?? ''})`)

  const base = await ink()
  check('Text tab is shown on the cover screen', await E(`__t.visible(document.getElementById('section-text'))`))

  // Hidden fills / glyph-only measurements use a high alpha threshold to ignore glow.
  const solid = () => ink(200)
  const centered = await solid()

  await E(`__t.click('Bold')`)
  await settle()
  const regular = await solid()
  check('Bold toggle: regular weight draws less ink', regular.count < centered.count * 0.9 && !(await E(`__t.pressed('Bold')`)), `${centered.count} → ${regular.count}`)
  await E(`__t.click('Bold')`)

  await E(`__t.click('Italic')`)
  await settle()
  check('Italic toggle changes the rendered glyphs', (await ink()).signature !== base.signature && (await E(`__t.pressed('Italic')`)))
  await E(`__t.click('Italic')`)

  for (const fontId of ['baloo', 'noto-sans', 'noto-serif', 'outfit']) {
    await E(`__t.setValue(__t.byLabel('Font family'), '${fontId}')`)
    await page.waitFor(`!document.querySelector('[role=status]')`)
    await settle()
    const i = await ink()
    check(`Font "${fontId}": Hindi + English render inside the safe area`, inSafeArea(i), fmt(i))
  }

  await E(`__t.click('Left')`)
  await settle()
  const left = await solid()
  await E(`__t.click('Right')`)
  await settle()
  const right = await solid()
  await E(`__t.click('Center')`)
  check('Alignment left/right moves the text block', left.minX < centered.minX - 20 && right.maxX > centered.maxX + 20 && inSafeArea(left) && inSafeArea(right), `left ${Math.round(left.minX)}, center ${Math.round(centered.minX)}, right ${Math.round(right.maxX)}`)

  await E(`__t.click('Top')`)
  await settle()
  const top = await solid()
  await E(`__t.click('Bottom')`)
  await settle()
  const bottom = await solid()
  await E(`__t.click('Middle')`)
  check('Vertical top/bottom moves the text block', top.minY < centered.minY - 50 && bottom.maxY > centered.maxY + 50 && inSafeArea(top) && inSafeArea(bottom), `top ${Math.round(top.minY)}, bottom ${Math.round(bottom.maxY)}`)

  await E(`__t.setValue(__t.byLabel('Line spacing'), '1.8')`)
  await settle()
  const spaced = await solid()
  check('Line spacing increases the text block height', spaced.maxY - spaced.minY > (centered.maxY - centered.minY) * 1.2, `${Math.round(centered.maxY - centered.minY)} → ${Math.round(spaced.maxY - spaced.minY)}`)
  await E(`__t.setValue(__t.byLabel('Line spacing'), '1.15')`)

  await E(`__t.setValue(__t.byLabel('Glow intensity'), '0')`)
  await settle()
  const noGlow = await ink()
  await E(`__t.setValue(__t.byLabel('Glow intensity'), '100')`)
  await settle()
  const fullGlow = await ink()
  check('Glow intensity: more glow draws more around the text', fullGlow.count > noGlow.count * 1.3 && inSafeArea(fullGlow), `${noGlow.count} → ${fullGlow.count}`)
  await E(`__t.setValue(__t.byLabel('Glow intensity'), '0')`)

  await E(`__t.setValue(__t.byLabel('Text opacity'), '50')`)
  await settle()
  const faded = await ink()
  check('Text opacity 50% → half-transparent canvas text', faded.maxAlpha >= 118 && faded.maxAlpha <= 138, `max alpha ${faded.maxAlpha}`)
  await E(`__t.setValue(__t.byLabel('Text opacity'), '100')`)

  await E(`__t.click('Shadow')`)
  await settle()
  const shadowed = await ink()
  check('Shadow toggle adds a shadow below the text', shadowed.maxY > noGlow.maxY && inSafeArea(shadowed), `bottom ${Math.round(noGlow.maxY)} → ${Math.round(shadowed.maxY)}`)

  await E(`__t.setValue(__t.q('textarea'), ${JSON.stringify(`${MIXED} जन्मदिन की हार्दिक शुभकामनाएँ आपको सफलता और खुशियाँ मिलें`)})`)
  await E(`__t.setValue(__t.byLabel('Text size'), '220')`)
  await settle()
  check('Long message: auto-fit hint shows the fitted size', await E(`document.getElementById('section-text').innerText.includes('Auto-fitted to')`))
  check('Long message stays inside the safe area', inSafeArea(await ink()))

  await E(`__t.setValue(__t.byLabel('Letter spacing'), '10')`)
  await settle()
  check('Letter spacing on Hindi text explains it is not applied', await E(`document.getElementById('section-text').innerText.includes('Not applied to Hindi lines')`))

  await E(`__t.click('Show text safe area')`)
  await settle()
  check('Safe-area guide overlay matches the configured insets', await E(`(() => { const g = [...document.querySelectorAll('figure div')].find((d) => d.style.top); return g && g.style.top.startsWith('10.41') && g.style.left.startsWith('7.40') })()`))
  await saveScreenshot('fold6-cover-text-panel.png', await page.screenshot())

  // Tab switching and fold/unfold keep message and text settings.
  await E(`__t.setValue(__t.byLabel('Font family'), 'noto-serif')`)
  await E(`__t.click('Left')`)
  const message = await E(`__t.q('textarea').value`)
  for (const tab of ['Message', 'Animation', 'Customize', 'Export', 'Text']) await E(`__t.click('${tab}')`)
  check('Switching tabs keeps message and text settings', (await E(`__t.byLabel('Font family').value`)) === 'noto-serif' && (await E(`__t.q('textarea').value`)) === message)

  for (const [w, h, label] of [[707, 823, 'unfold'], [823, 707, 'rotate'], [369, 905, 'fold']]) {
    await page.setViewport(w, h, 2.625, true)
    await settle()
    const i = await ink()
    check(
      `Fold6 ${label} (${w}×${h}): message, font and alignment preserved; canvas still renders`,
      (await E(`__t.q('textarea').value`)) === message && (await E(`__t.byLabel('Font family').value`)) === 'noto-serif' && i.count > 0 && inSafeArea(i),
    )
  }
  check('After folding back, the Text tab is still selected', await E(`__t.visible(document.getElementById('section-text'))`))

  // --- Real animation in the live preview ---------------------------------
  const sig = async () => (await E('__t.frame()')).signature
  const s1 = await sig()
  await page.sleep(400)
  check('Preview is animated: canvas frames change while playing', (await sig()) !== s1)
  check('Transparent preview keeps real alpha (no painted background)', (await E('__t.frame()')).transparentShare > 0.05)

  await E(`__t.click('Pause preview')`)
  await page.sleep(100)
  const p1 = await sig()
  await page.sleep(700)
  check('Pause freezes the canvas (no frames rendered)', (await sig()) === p1)
  await E(`__t.click('Play preview')`)
  await page.sleep(1200)
  await E(`__t.click('Replay from start')`)
  await page.sleep(50)
  check('Replay restarts the timeline', (await E('__t.engine().scene.debug.text.settled')) === false)

  await E(`__t.click('Animation')`)
  await E(`__t.setValue(__t.byLabel('Animation category'), 'butterflies')`)
  await settle()
  check('Changing category swaps in a new animated scene', (await E(`__t.engine().scene.debug.systems`)) > 0 && (await E(`__t.byLabel('Visual style').value`)) === 'colorful-butterflies')

  // Rendering pauses while the preview is scrolled out of view (battery).
  // A temporary spacer guarantees enough page to scroll the preview fully away.
  await E(`document.body.append(Object.assign(document.createElement('div'), { id: '__spacer', style: 'height: 3000px' }))`)
  await E(`window.scrollTo(0, document.documentElement.scrollHeight)`)
  await page.sleep(500)
  const offscreen = await E(`document.querySelector('figure canvas').getBoundingClientRect().bottom < 0`)
  const hidden1 = await sig()
  await page.sleep(500)
  check('Scrolled out of view: rendering suspended', offscreen && (await E('__t.engine().isSuspended')) && (await sig()) === hidden1)
  await E(`document.getElementById('__spacer').remove()`)
  await E(`window.scrollTo(0, 0)`)
  await page.sleep(500)
  const back1 = await sig()
  await page.sleep(300)
  check('Scrolled back: rendering resumes, play state kept', !(await E('__t.engine().isSuspended')) && (await E('__t.engine().isPlaying')) && (await sig()) !== back1)

  // --- Video export from the UI (Fold6 cover screen) -----------------------
  const text = (t) => E(`document.body.innerText.includes(${JSON.stringify(t)})`)
  await E(`__t.click('Message')`)
  await E(`__t.setValue(__t.q('textarea'), ${JSON.stringify(MIXED)})`)
  await E(`__t.click('Export')`)
  await page.waitFor(`document.body.innerText.split('Supported on this device').length === 4`, 15000).catch(() => null)
  check(
    'Export panel: all three formats detected as supported, with their labels',
    (await E(`document.body.innerText.split('Supported on this device').length === 4`)) &&
      (await text('Normal video with selected background.')) &&
      (await text('Transparent background – for supported video editors.')) &&
      (await text('Green background – remove it using Chroma Key in VN or another video editor.')) &&
      (await E(`[...document.querySelectorAll('input[name=export-format]')].map((i) => i.closest('label').querySelector('span span span:nth-child(2)')?.textContent).join('|')`)) === 'Normal MP4|Transparent WebM|Green Screen MP4',
  )
  const durations = await E(`[...document.querySelectorAll('fieldset')].find((f) => f.querySelector('legend')?.textContent === 'Video length')?.innerText.split('\\n').map((s) => s.trim()).filter((s) => s.endsWith(' s'))`)
  check('Export panel: video length presets 3 / 5 / 8 / 10 / 15 s', ['3 s', '5 s', '8 s', '10 s', '15 s'].every((d) => durations?.includes(d)), durations?.join(', '))
  const audit = await E('__t.audit()')
  check('Export panel fits the Fold6 cover screen (no horizontal overflow)', !audit.horizontalScroll && audit.overflow.length === 0, audit.overflow.join(', '))

  // Cancel: a 15 s transparent export, cancelled while rendering.
  // Match the card title exactly (card notes may mention other formats by name).
  const pickFormat = (title) => E(`[...document.querySelectorAll('input[name=export-format]')].find((i) => i.closest('label').querySelector('span span span:nth-child(2)')?.textContent === '${title}').click()`)
  await pickFormat('Transparent WebM')
  await E(`__t.click('15 s')`)
  await E(`__t.click('Export Transparent WebM')`)
  const sawProgress = await page.waitFor(`document.querySelector('#section-export [role=progressbar]') && Number(document.querySelector('#section-export [role=progressbar]').getAttribute('aria-valuenow')) > 0`, 30000).catch(() => false)
  const radiosLocked = await E(`[...document.querySelectorAll('input[name=export-format]')].every((i) => i.disabled)`)
  await E(`__t.click('Cancel export')`)
  const cancelled = await page.waitFor(`document.body.innerText.includes('Export cancelled.')`, 5000).catch(() => false)
  check('Export from the UI: progress bar advances, format locked, Cancel stops it', sawProgress && radiosLocked && cancelled)

  // A real MP4 export through the UI, then the download action.
  await pickFormat('Normal MP4')
  await E(`__t.click('3 s')`)
  await settle()
  const playingBefore = await E('__t.engine().isPlaying')
  await E(`__t.click('Export MP4')`)
  const done = await page.waitFor(`document.body.innerText.match(/Export complete: (wishkaro-butterflies-\\d{4}-\\d\\d-\\d\\d-\\d{6}\\.mp4)/)?.[1]`, 60000).catch(() => null)
  check('Export MP4 from the UI completes with a dated, category-named file', Boolean(done), done ?? 'not completed')
  const previewKept = (await E('__t.engine().isPlaying')) === playingBefore
  // On the cover screen the Export panel scrolls the preview away (rendering is suspended then).
  await E(`window.scrollTo(0, 0)`)
  await page.sleep(400)
  const s2 = await sig()
  await page.sleep(300)
  check('Export leaves the live preview running and unchanged in state', previewKept && (await sig()) !== s2)
  await E(`(() => { window.__downloads = []; const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) { window.__downloads.push({ name: this.download, href: this.href }); return } return click.call(this) } })()`)
  await E(`__t.click('Download')`)
  const downloads = await E('window.__downloads')
  check('Download hands the browser the MP4 blob under its filename', downloads.length === 1 && downloads[0].name === done && downloads[0].href.startsWith('blob:') && (await text('Download started.')), JSON.stringify(downloads))
  await E(`document.getElementById('section-export').scrollIntoView({ block: 'end' })`)
  await page.sleep(300)
  await saveScreenshot('fold6-cover-export-done.png', await page.screenshot())
  await E(`__t.click('Done')`)

  // Green Screen MP4 from the UI: its own card, its own file name, the preview background untouched.
  await pickFormat('Green Screen MP4')
  await settle()
  // The preview keeps the user's (opaque) background; the green exists only in the exported file.
  await E(`window.scrollTo(0, 0)`)
  await page.sleep(300)
  const previewFrame = await E('__t.frame()')
  const previewModeKept = previewFrame.transparentShare === 0
  await E(`__t.click('Export')`)
  await E(`__t.click('Export Green Screen MP4')`)
  const greenDone = await page.waitFor(`document.body.innerText.match(/Export complete: (wishkaro-butterflies-greenscreen-\\d{4}-\\d\\d-\\d\\d-\\d{6}\\.mp4)/)?.[1]`, 90000).catch(() => null)
  check('Export Green Screen MP4 from the UI completes as a separate, clearly named file', Boolean(greenDone) && previewModeKept, greenDone ?? 'not completed')
  await E(`__t.click('Done')`)
  await pickFormat('Normal MP4')
  await E(`__t.click('Message')`)
  await E(`__t.setValue(__t.q('textarea'), ${JSON.stringify(message)})`) // later checks expect the earlier message

  // Memory: cycling through every style repeatedly must not grow the heap.
  const cycle = async () => {
    for (const category of await E(`[...__t.byLabel('Animation category').options].map((o) => o.value)`)) {
      await E(`__t.setValue(__t.byLabel('Animation category'), '${category}')`)
      for (const style of await E(`[...__t.byLabel('Visual style').options].map((o) => o.value)`)) {
        await E(`__t.setValue(__t.byLabel('Visual style'), '${style}')`)
        await page.sleep(40)
      }
    }
  }
  const heap = async () => {
    await page.send('HeapProfiler.collectGarbage')
    await page.sleep(200)
    return (await page.send('Runtime.getHeapUsage')).usedSize / 1048576
  }
  await cycle()
  const heapA = await heap()
  for (let i = 0; i < 3; i++) await cycle()
  const heapB = await heap()
  check('No memory leak: heap stable after 3 more cycles through all 37 styles', heapB - heapA < 15, `${heapA.toFixed(1)} MB → ${heapB.toFixed(1)} MB`)
  await E(`__t.setValue(__t.byLabel('Animation category'), 'fireworks')`)
  await E(`__t.click('Text')`)

  // Persistence and invalid saved settings.
  await settle()
  await page.sleep(500) // draft save is debounced
  await load()
  check('Reload restores message and text settings', (await E(`__t.q('textarea').value`)) === message && (await E(`__t.byLabel('Font family').value`)) === 'noto-serif')

  await E(`localStorage.setItem('${STORAGE_KEY}', JSON.stringify({ message: 'नमस्ते', fontId: 'comic', textAlign: 7, lineSpacing: 'x', glow: null, bold: 'yes', categoryId: 'nope' }))`)
  await load()
  const recovered = await ink()
  check(
    'Invalid saved settings: app loads with safe defaults and renders Hindi',
    (await E(`__t.q('textarea').value`)) === 'नमस्ते' && (await E(`__t.byLabel('Font family').value`)) === 'outfit' && recovered.count > 0,
  )
  await E(`localStorage.setItem('${STORAGE_KEY}', '{not json')`)
  await load()
  check('Corrupted (non-JSON) draft: app loads with defaults', (await E(`__t.q('textarea').value`)) === '' && (await ink()).count > 0)

  check('Empty message shows the placeholder text on canvas', (await ink()).count > 1000)
  const errors = page.pageErrors()
  check('No uncaught exceptions or console errors', errors.length === 0, errors.join(' | '))

  return results
}

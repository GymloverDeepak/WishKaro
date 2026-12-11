// Browser tests: canvas text engine, animation engine, video export and UI, in real headless Chrome.
//   npm run test:browser
// Chrome is found automatically; set CHROME_PATH to override.
// Screenshots are written to docs/screenshots/phase5/ (the Phase 4 visual audit keeps its own folder).
import { mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { connect, findChrome, launchChrome } from '../tests/browser/cdp.mjs'
import { runUiTests } from '../tests/browser/ui-tests.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
// Screenshots of the current phase; earlier phases' folders are kept as a record.
const screenshotDir = fileURLToPath(new URL('../docs/screenshots/phase5/', import.meta.url))
// The Phase 4 visual audit sheets (npm run audit:visual), kept at their committed location.
const auditDir = fileURLToPath(new URL('../docs/screenshots/phase4/final-audit/', import.meta.url))

const chromePath = findChrome()
if (!chromePath) {
  console.error('Chrome not found. Install Google Chrome or set CHROME_PATH.')
  process.exit(1)
}

const server = await createServer({ root, logLevel: 'error', server: { port: 0, strictPort: false } })
await server.listen()
const baseUrl = server.resolvedUrls.local[0]
const chrome = await launchChrome(chromePath)
let failed = 0

const report = (title, results) => {
  console.log(`\n${title}`)
  for (const r of results) {
    console.log(`  ${r.pass ? '✓' : '✗'} ${r.name}${r.detail && !r.pass ? `\n      ${r.detail}` : r.detail ? `  (${r.detail})` : ''}`)
    if (!r.pass) failed++
  }
}

try {
  await mkdir(screenshotDir, { recursive: true })
  const save = (name, buffer) => writeFile(`${screenshotDir}${name}`, buffer)
  const page = await connect(chrome.port)

  // TEST_ONLY=canvas|animations|export|ui runs a single suite (handy while iterating).
  // `--audit` runs only the visual audit (npm run audit:visual); it's not part of `npm test`.
  const only = process.argv.includes('--audit') ? 'audit' : process.env.TEST_ONLY
  const runs = (suite) => (!only && suite !== 'audit') || only === suite

  // 1. Canvas text engine
  if (runs('canvas')) {
    await page.setViewport(1280, 800)
    await page.navigate(`${baseUrl}tests/browser/canvas.html`)
    const canvas = await page.waitFor('window.__canvasTests?.done && window.__canvasTests', 120000)
    report('Canvas text engine', canvas.results)
    for (const [name, dataUrl] of Object.entries(canvas.images)) {
      await save(`canvas-${name}.png`, Buffer.from(dataUrl.split(',')[1], 'base64'))
    }
  }

  // 2. Animation engine: every category × style × effect
  if (runs('animations')) {
    await page.setViewport(1280, 800)
    await page.navigate(`${baseUrl}tests/browser/animations.html`)
    const anim = await page.waitFor('window.__animationTests?.done && window.__animationTests', 900000)
    report('Animation engine (all categories, styles and effects)', anim.results)
    await mkdir(screenshotDir, { recursive: true })
    for (const [name, dataUrl] of Object.entries(anim.images)) {
      await writeFile(`${screenshotDir}${name}.png`, Buffer.from(dataUrl.split(',')[1], 'base64'))
    }
    console.log('\nPer frame: CPU ms (update + render, avg/worst) and achieved FPS via requestAnimationFrame,')
    console.log('at preview 540×960 and export 1080×1920 (headless desktop Chrome):')
    for (const row of anim.perf) {
      const cell = (label) =>
        `${row[`${label}Cpu`].toFixed(1).padStart(5)}/${row[`${label}CpuWorst`].toFixed(1).padStart(5)} ms ${row[`${label}Fps`].toFixed(0).padStart(3)} fps`
      console.log(`  ${row.style.padEnd(22)} preview ${cell('preview')} | export ${cell('export')} | peak particles ${row.particles}`)
    }
  }

  // 3. Video export: real encodes in the export worker, validated independently
  if (runs('export')) {
    await page.setViewport(1280, 800)
    // EXPORT_QUICK=1 skips the 37-style matrix (handy while iterating).
    await page.navigate(`${baseUrl}tests/browser/export.html${process.env.EXPORT_QUICK ? '?quick' : ''}`)
    // Results first, then each sample video in its own call: the samples are megabytes of
    // base64, and one oversized DevTools message fails silently inside waitFor's retry loop.
    const exp = await page.waitFor('window.__exportTests?.done && (({ samples, exportOnce, ...rest }) => ({ ...rest, sampleNames: Object.keys(samples) }))(window.__exportTests)', 1800000)
    exp.samples = {}
    for (const name of exp.sampleNames) exp.samples[name] = await page.evaluate(`window.__exportTests.samples[${JSON.stringify(name)}]`)
    const results = [...exp.results]

    // Memory: repeated exports must not grow the main-thread heap, and no export worker may outlive its export.
    const heap = async () => {
      await page.send('HeapProfiler.collectGarbage')
      await page.sleep(300)
      return (await page.send('Runtime.getHeapUsage')).usedSize / 1048576
    }
    const workers = async () => (await page.send('Target.getTargets')).targetInfos.filter((t) => t.type === 'worker').length
    await page.evaluate("window.__exportTests.exportOnce('webm-vp9-alpha')")
    const heapA = await heap()
    for (let i = 0; i < 4; i++) await page.evaluate(`window.__exportTests.exportOnce('${i % 2 ? 'mp4-h264' : 'webm-vp9-alpha'}')`)
    const heapB = await heap()
    results.push({ name: 'Memory: main-thread heap stable after 4 more 5 s exports', pass: heapB - heapA < 10, detail: `${heapA.toFixed(1)} MB → ${heapB.toFixed(1)} MB` })
    const liveWorkers = await workers()
    results.push({ name: 'Cleanup: no export worker left running after exports finish', pass: liveWorkers === 0, detail: `${liveWorkers} worker target(s)` })
    report('Video export (real WebCodecs encodes, independent validation)', results)

    console.log('\nExport timings (headless desktop Chrome, worker):')
    for (const p of exp.perf) {
      const extra = p.uiFps ? ` | main thread ${p.uiFps.toFixed(0)} fps, p99 gap ${p.uiP99GapMs.toFixed(1)} ms` : ''
      console.log(`  ${p.name.padEnd(64)} ${(p.ms / 1000).toFixed(2).padStart(6)} s  ${((p.frames / p.ms) * 1000).toFixed(1).padStart(5)} frames/s  ${(p.bytes / 1e6).toFixed(2).padStart(5)} MB${extra}`)
    }
    for (const note of exp.notes) console.log(`  · ${note}`)
    // Sample files for manual checks (video editors, players). Kept out of the repository.
    const sampleDir = join(tmpdir(), 'wishkaro-export-samples')
    await mkdir(sampleDir, { recursive: true })
    for (const [name, base64] of Object.entries(exp.samples)) await writeFile(join(sampleDir, name), Buffer.from(base64, 'base64'))
    if (Object.keys(exp.samples).length) console.log(`  · Sample exports written to ${sampleDir}`)
  }

  // 4. UI
  if (runs('ui')) report('UI (responsive layout, text controls, preview canvas)', await runUiTests(page, baseUrl, save))

  // 5. Visual audit sheets (on request only)
  if (runs('audit')) {
    await page.setViewport(1280, 800)
    await page.navigate(`${baseUrl}tests/browser/audit.html`)
    const audit = await page.waitFor('window.__audit?.done && window.__audit', 1800000)
    if (audit.error) throw new Error(audit.error)
    for (const [name, dataUrl] of Object.entries(audit.images)) {
      const file = `${auditDir}${name}.png`
      await mkdir(file.slice(0, file.lastIndexOf('/')), { recursive: true })
      await writeFile(file, Buffer.from(dataUrl.split(',')[1], 'base64'))
    }
    await writeFile(`${auditDir}readability.json`, `${JSON.stringify(audit.report, null, 2)}\n`)
    const sorted = [...audit.report].sort((a, b) => b.coveredAtEnd - a.coveredAtEnd)
    console.log(`\nVisual audit: ${audit.report.length} combinations, ${Object.keys(audit.images).length} sheets → ${auditDir}`)
    console.log('Most-covered messages (share of text pixels covered by particles at 75% / final):')
    for (const r of sorted.slice(0, 12)) {
      console.log(`  ${`${r.style} + ${r.effect}`.padEnd(44)} ${r.language.padEnd(8)} ${(r.coveredAt75 * 100).toFixed(1).padStart(5)}% / ${(r.coveredAtEnd * 100).toFixed(1).padStart(5)}%`)
    }
  }
  page.close()
} catch (error) {
  console.error(error)
  failed++
} finally {
  await chrome.close()
  await server.close()
}

console.log(failed ? `\n${failed} browser check(s) FAILED` : '\nAll browser checks passed')
process.exit(failed ? 1 : 0)

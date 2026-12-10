// Browser tests: canvas text engine, animation engine and UI, in real headless Chrome.
//   npm run test:browser
// Chrome is found automatically; set CHROME_PATH to override.
// Screenshots are written to docs/screenshots/phase4/.
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { connect, findChrome, launchChrome } from '../tests/browser/cdp.mjs'
import { runUiTests } from '../tests/browser/ui-tests.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
// Screenshots of the current phase; earlier phases' folders are kept as a record.
const screenshotDir = fileURLToPath(new URL('../docs/screenshots/phase4/', import.meta.url))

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

  // TEST_ONLY=canvas|animations|ui runs a single suite (handy while iterating).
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

  // 3. UI
  if (runs('ui')) report('UI (responsive layout, text controls, preview canvas)', await runUiTests(page, baseUrl, save))

  // 4. Visual audit sheets (on request only)
  if (runs('audit')) {
    await page.setViewport(1280, 800)
    await page.navigate(`${baseUrl}tests/browser/audit.html`)
    const audit = await page.waitFor('window.__audit?.done && window.__audit', 1800000)
    if (audit.error) throw new Error(audit.error)
    const auditDir = `${screenshotDir}final-audit/`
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

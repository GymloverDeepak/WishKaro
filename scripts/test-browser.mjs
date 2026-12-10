// Browser tests: canvas text engine + UI, in real headless Chrome.
//   npm run test:browser
// Chrome is found automatically; set CHROME_PATH to override.
// Screenshots are written to docs/screenshots/phase3/.
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { connect, findChrome, launchChrome } from '../tests/browser/cdp.mjs'
import { runUiTests } from '../tests/browser/ui-tests.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const screenshotDir = fileURLToPath(new URL('../docs/screenshots/phase3/', import.meta.url))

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

  // 1. Canvas text engine
  await page.setViewport(1280, 800)
  await page.navigate(`${baseUrl}tests/browser/canvas.html`)
  const canvas = await page.waitFor('window.__canvasTests?.done && window.__canvasTests', 120000)
  report('Canvas text engine', canvas.results)
  for (const [name, dataUrl] of Object.entries(canvas.images)) {
    await save(`canvas-${name}.png`, Buffer.from(dataUrl.split(',')[1], 'base64'))
  }

  // 2. UI
  report('UI (responsive layout, text controls, preview canvas)', await runUiTests(page, baseUrl, save))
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

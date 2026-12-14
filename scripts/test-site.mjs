// Tests the built website (dist/ from `npm run build:web`) the way Vercel serves it:
//   /           landing page: content, links, exactly one APK download, no sideways scroll
//   /app, /app/ the editor: direct load, redirect, refresh, and a real MP4 export
//   /downloads/WishKaro.apk  (if built) served as an APK whose SHA-256 matches the page
//
//   npm run test:site                      against a local server applying vercel.json
//   npm run test:site -- https://host      against a deployed site
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { connect, findChrome, launchChrome } from '../tests/browser/cdp.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const dist = join(root, 'dist')
const remote = process.argv[2]?.replace(/\/$/, '')

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.sha256': 'text/plain; charset=utf-8',
}

/** Static server applying vercel.json's redirects and headers (enough of Vercel's behaviour for this site). */
function serveDist() {
  const config = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8'))
  const toRegex = (source) => new RegExp(`^${source.replace(/\(\.\*\)/g, '.*')}$`)
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
    const redirect = config.redirects.find((r) => r.source === path)
    if (redirect) {
      res.writeHead(redirect.permanent ? 308 : 307, { Location: redirect.destination }).end()
      return
    }
    let file = normalize(join(dist, path))
    if (!file.startsWith(dist)) return res.writeHead(400).end()
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
    if (!existsSync(file)) return res.writeHead(404).end('Not found')
    const headers = { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' }
    for (const rule of config.headers) if (toRegex(rule.source).test(path)) for (const h of rule.headers) headers[h.key] = h.value
    res.writeHead(200, headers).end(req.method === 'HEAD' ? undefined : readFileSync(file))
  })
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)))
}

if (!remote && !existsSync(join(dist, 'app', 'index.html'))) {
  console.error('dist/ is not a website build. Run `npm run build:web` (or build:web:preview) first.')
  process.exit(1)
}

const server = remote ? null : await serveDist()
const base = remote ?? `http://127.0.0.1:${server.address().port}`
const chrome = await launchChrome(findChrome())
const results = []
const check = (name, pass, detail = '') => {
  results.push({ name, pass: Boolean(pass), detail })
  if (process.env.VERBOSE) console.log(`${pass ? 'ok' : 'FAIL'} ${name}`)
}

try {
  const page = await connect(chrome.port)

  // 1. Landing page at phone, foldable, tablet and desktop widths.
  for (const [width, height, dpr, mobile] of [
    [360, 780, 3, true],
    [412, 915, 2.6, true], // Fold6 cover-ish
    [884, 1104, 2, true], // Fold6 unfolded
    [1440, 900, 1, false],
  ]) {
    await page.setViewport(width, height, dpr, mobile)
    await page.navigate(`${base}/`)
    await page.waitFor("document.fonts.status === 'loaded' && !!document.querySelector('h1')")
    // Lazy images offscreen never start loading; load them all for the check.
    await page.evaluate("Promise.race([Promise.all([...document.images].map((i) => ((i.loading = 'eager'), i.decode().catch(() => null)))), new Promise((r) => setTimeout(r, 15000))])")
    const s = await page.evaluate(`(() => {
      const links = [...document.querySelectorAll('a')]
      const apk = links.filter((a) => /\\.apk($|\\?)/.test(a.getAttribute('href')))
      const web = links.filter((a) => a.textContent.trim() === 'Use Web App')
      return {
        h1: document.querySelector('h1').textContent,
        overflow: document.documentElement.scrollWidth - innerWidth,
        apk: apk.map((a) => ({ href: a.getAttribute('href'), text: a.textContent.trim(), visible: a.getBoundingClientRect().width > 0 })),
        web: web.map((a) => a.getAttribute('href')),
        text: document.body.innerText,
        imagesLoaded: [...document.images].every((i) => i.complete && i.naturalWidth > 0),
        images: document.images.length,
      }
    })()`)
    const at = `@${width}px`
    check(`headline ${at}`, s.h1 === 'Every Moment, Every Celebration', s.h1)
    check(`no horizontal overflow ${at}`, s.overflow <= 0, `${s.overflow}px`)
    check(
      `exactly one APK download, linking /downloads/WishKaro.apk ${at}`,
      s.apk.length === 1 && s.apk[0].href === '/downloads/WishKaro.apk' && s.apk[0].text === 'Download APK' && s.apk[0].visible,
      JSON.stringify(s.apk),
    )
    check(`"Use Web App" links /app/ ${at}`, s.web.length === 1 && s.web[0] === '/app/', JSON.stringify(s.web))
    check(`all ${s.images} screenshots load ${at}`, s.imagesLoaded && s.images >= 7)
    if (width === 360) {
      check('brand, description and export formats shown', ['WishKaro – Celebration Maker', 'Create beautiful animated wishes', 'Transparent WebM', 'Normal MP4', 'Green Screen MP4'].every((t) => s.text.includes(t)))
      check('footer credit and contacts', ['Design by Gymlover Deepak', 'dksingh7010@gmail.com', '+91 9812087010'].every((t) => s.text.includes(t)))
      check('install steps shown', s.text.includes('Install the Android app') && s.text.includes('Install unknown apps'))
    }
  }
  check('landing page has no errors', page.pageErrors().length === 0, page.pageErrors().join(' | '))

  // 2. Download: the served APK matches the checksum printed on the page.
  const apkResponse = await fetch(`${base}/downloads/WishKaro.apk`)
  if (apkResponse.ok) {
    const bytes = Buffer.from(await apkResponse.arrayBuffer())
    const sha256 = createHash('sha256').update(bytes).digest('hex')
    const shown = await page.evaluate("document.querySelector('code')?.textContent ?? ''")
    check('APK served with the Android package type', apkResponse.headers.get('content-type') === 'application/vnd.android.package-archive', apkResponse.headers.get('content-type'))
    check('APK served as an attachment named WishKaro.apk', /attachment; filename="WishKaro\.apk"/.test(apkResponse.headers.get('content-disposition') ?? ''))
    check('downloaded APK SHA-256 matches the landing page', sha256 === shown, `${sha256} (${bytes.length} bytes)`)
    if (!remote && existsSync(join(root, 'release', 'WishKaro.apk'))) {
      const release = createHash('sha256').update(readFileSync(join(root, 'release', 'WishKaro.apk'))).digest('hex')
      check('downloaded APK is release/WishKaro.apk', sha256 === release)
    }
  } else {
    check('APK download available', false, `HTTP ${apkResponse.status}${existsSync(join(dist, 'PREVIEW-BUILD-DO-NOT-DEPLOY')) ? ' (preview build: expected)' : ''}`)
  }

  // 3. Editor at /app: redirect, direct load, refresh, export.
  const redirect = await fetch(`${base}/app`, { redirect: 'manual' })
  check('/app redirects to /app/', [301, 307, 308].includes(redirect.status) && new URL(redirect.headers.get('location'), base).pathname === '/app/', `${redirect.status} → ${redirect.headers.get('location')}`)

  await page.setViewport(412, 915, 2.6, true)
  const before = page.pageErrors().length
  await page.navigate(`${base}/app`)
  await page.waitFor("!!document.querySelector('figure canvas') && document.fonts.status === 'loaded'", 60000)
  check('/app opens the editor', (await page.evaluate('location.pathname')) === '/app/')
  await page.evaluate('location.reload()')
  await page.sleep(500)
  await page.waitFor("document.readyState === 'complete' && !!document.querySelector('figure canvas')", 60000)
  check('editor survives a refresh on /app/', await page.evaluate("document.querySelector('textarea') !== null"))

  // Real MP4 export through the production worker bundle.
  // A fresh editor has an empty message, which disables export.
  await page.evaluate(`(() => {
    const t = document.querySelector('textarea')
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, 'Happy Birthday from WishKaro 🎉')
    t.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  // Phones show one editor panel at a time; click only visible controls (inactive panels are data-active="false").
  await page.evaluate(`window.__click = (text) => {
    const el = [...document.querySelectorAll('button, label')].find((e) => e.textContent.trim() === text && e.getBoundingClientRect().width > 0 && !e.closest('[data-active="false"]'))
    if (!el) throw new Error('No visible control: ' + text)
    el.click()
  }`)
  await page.evaluate("__click('Export')")
  await page.evaluate("[...document.querySelectorAll('input[name=export-format]')].find((i) => i.closest('label').textContent.includes('Normal MP4')).click()")
  await page.evaluate("__click('3 s')")
  await page.waitFor("[...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Export MP4' && !b.disabled)", 30000)
  await page.evaluate("__click('Export MP4')")
  const done = await page.waitFor(
    "document.body.innerText.match(/Export complete: (.+\\.mp4) \\(([\\d.]+) s, ([^)]+)\\)/)?.slice(1) || (document.body.innerText.includes('Export failed') && ['failed'])",
    90000,
  )
  check('MP4 export works from /app/ (production worker)', done.length === 3, done.join(', '))
  check('editor has no errors', page.pageErrors().length === before, page.pageErrors().slice(before).join(' | '))

  page.close()
} finally {
  await chrome.close()
  server?.close()
}

let failed = 0
console.log(`\nWebsite tests (${base})`)
for (const r of results) {
  console.log(`  ${r.pass ? '✓' : '✗'} ${r.name}${r.detail ? `  (${r.detail})` : ''}`)
  if (!r.pass) failed++
}
console.log(failed ? `\n${failed} failed` : '\nAll passed')
process.exit(failed ? 1 : 0)

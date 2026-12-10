// Minimal Chrome DevTools Protocol client + headless Chrome launcher for
// browser tests. No dependencies (uses Node's built-in WebSocket, Node 22+).
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const CANDIDATES = {
  win32: [
    `${process.env.PROGRAMFILES}\\Google\\Chrome\\Application\\chrome.exe`,
    `${process.env['PROGRAMFILES(X86)']}\\Google\\Chrome\\Application\\chrome.exe`,
    `${process.env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`,
    `${process.env['PROGRAMFILES(X86)']}\\Microsoft\\Edge\\Application\\msedge.exe`,
  ],
  darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium'],
  linux: ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'],
}

export function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH
  return (CANDIDATES[process.platform] ?? []).find((path) => path && existsSync(path)) ?? null
}

/** Launch headless Chrome; resolves with its DevTools port and a close() function. */
export async function launchChrome(executable) {
  const profile = await mkdtemp(join(tmpdir(), 'wishkaro-chrome-'))
  const chrome = spawn(
    executable,
    ['--headless=new', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  )
  const port = await new Promise((resolve, reject) => {
    let output = ''
    const timer = setTimeout(() => reject(new Error(`Chrome did not start:\n${output}`)), 20000)
    chrome.stderr.on('data', (chunk) => {
      output += chunk
      const match = /DevTools listening on ws:\/\/[^:]+:(\d+)\//.exec(output)
      if (match) {
        clearTimeout(timer)
        resolve(Number(match[1]))
      }
    })
    chrome.on('exit', (code) => reject(new Error(`Chrome exited (${code}):\n${output}`)))
  })
  return {
    port,
    async close() {
      chrome.kill()
      await new Promise((resolve) => setTimeout(resolve, 300))
      await rm(profile, { recursive: true, force: true }).catch(() => {})
    },
  }
}

export async function connect(port) {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl)
  let id = 0
  const pending = new Map()
  const events = []
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data)
    if (message.id) {
      pending.get(message.id)?.(message)
      pending.delete(message.id)
    } else {
      events.push(message)
    }
  }
  await new Promise((resolve) => (ws.onopen = resolve))

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      pending.set(++id, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)))
      ws.send(JSON.stringify({ id, method, params }))
    })
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

  await send('Page.enable')
  await send('Runtime.enable')

  return {
    send,
    sleep,
    events,
    async evaluate(expression) {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
      return r.result.value
    },
    async waitFor(expression, timeout = 30000) {
      const start = Date.now()
      while (Date.now() - start < timeout) {
        const value = await this.evaluate(expression).catch(() => null)
        if (value) return value
        await sleep(200)
      }
      throw new Error(`Timed out waiting for: ${expression}`)
    },
    async setViewport(width, height, deviceScaleFactor = 1, mobile = false) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile })
      await send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: mobile ? 5 : 1 })
    },
    async navigate(url) {
      await send('Page.navigate', { url })
      await sleep(300)
      await this.waitFor('document.readyState === "complete"')
    },
    async screenshot({ fullPage = false } = {}) {
      const params = { format: 'png' }
      if (fullPage) {
        const { cssContentSize: c } = await send('Page.getLayoutMetrics')
        Object.assign(params, { captureBeyondViewport: true, clip: { x: 0, y: 0, width: c.width, height: c.height, scale: 1 } })
      }
      return Buffer.from((await send('Page.captureScreenshot', params)).data, 'base64')
    },
    /** Uncaught exceptions and console.error calls seen so far. */
    pageErrors() {
      return events
        .filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error'))
        .map((e) => e.params.exceptionDetails?.exception?.description ?? e.params.args?.map((a) => a.value ?? a.description).join(' '))
    },
    close: () => ws.close(),
  }
}

// Website build for Vercel: `npm run build:web`.
//
//   /                          landing page   (site/index.html)
//   /app/                      the editor     (index.html, unchanged)
//   /downloads/WishKaro.apk    the signed Android release from release/WishKaro.apk
//
// The APK is checked before anything is built: it must be the WishKaro
// package at this package.json version, and signed with a release key (never
// the Android debug key). Its size and SHA-256 are passed to the landing page.
//
// `--preview` builds without an APK for local layout checks; the output is
// marked and must never be deployed.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const dist = join(root, 'dist')
const apkSource = join(root, 'release', 'WishKaro.apk')
const preview = process.argv.includes('--preview')

const APP_ID = 'com.gymloverdeepak.wishkaro'
const APP_LABEL = 'WishKaro'
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

const fail = (message) => {
  console.error(`build:web: ${message}`)
  process.exit(1)
}

const run = (command, args) => {
  const result = spawnSync(command, args, { encoding: 'utf8' })
  if (result.error) fail(`could not run ${command}: ${result.error.message}`)
  return { ok: result.status === 0, output: `${result.stdout}${result.stderr}` }
}

function latestBuildTools() {
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT
  if (!sdk) fail('ANDROID_HOME is not set; it is needed to verify the APK (aapt2, apksigner).')
  const dir = join(sdk, 'build-tools')
  const versions = existsSync(dir) ? readdirSync(dir).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })) : []
  if (!versions.length) fail(`no Android build-tools found in ${dir}.`)
  return join(dir, versions.at(-1))
}

/** Checks package, version, label and release signature; returns { bytes, sha256, signer }. */
function verifyApk(apk) {
  const tools = latestBuildTools()
  const exe = process.platform === 'win32' ? '.exe' : ''

  const badging = run(join(tools, `aapt2${exe}`), ['dump', 'badging', apk])
  if (!badging.ok) fail(`aapt2 could not read ${apk}:\n${badging.output}`)
  const pkg = badging.output.match(/^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'/m)
  if (!pkg) fail('APK has no package line.')
  if (pkg[1] !== APP_ID) fail(`APK package is ${pkg[1]}, expected ${APP_ID}.`)
  if (pkg[3] !== version) fail(`APK versionName is ${pkg[3]}, but package.json is ${version}.`)
  if (!badging.output.includes(`application-label:'${APP_LABEL}'`)) fail(`APK label is not ${APP_LABEL}.`)

  const java = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', `java${exe}`) : 'java'
  const signing = run(java, ['-jar', join(tools, 'lib', 'apksigner.jar'), 'verify', '--verbose', '--print-certs', apk])
  if (!signing.ok) fail(`APK signature does not verify:\n${signing.output}`)
  if (!/Verified using v2 scheme \(APK Signature Scheme v2\): true/.test(signing.output)) fail('APK is not signed with APK Signature Scheme v2.')
  // apksigner labels the signer "Signer #1" or, for v3-signed APKs, "V3.0 Signer".
  const signer = signing.output.match(/(?:Signer #1|V3\.0 Signer:) certificate DN: (.+)/)?.[1]?.trim()
  if (!signer) fail('APK has no signer certificate.')
  if (/CN=Android Debug/i.test(signer)) fail('APK is signed with the Android debug key; only a release-signed APK may be published.')

  const data = readFileSync(apk)
  return {
    bytes: data.length,
    sha256: createHash('sha256').update(data).digest('hex'),
    signer,
    certSha256: signing.output.match(/(?:Signer #1|V3\.0 Signer:) certificate SHA-256 digest: ([0-9a-f]+)/)?.[1],
    versionCode: pkg[2],
  }
}

let apk = null
if (existsSync(apkSource)) {
  apk = verifyApk(apkSource)
  console.log(`build:web: ${APP_ID} ${version} (versionCode ${apk.versionCode}, ${apk.bytes} bytes) signed by ${apk.signer}, certificate SHA-256 ${apk.certSha256}`)
} else if (!preview) {
  fail(`signed APK not found at ${apkSource}. Build and sign the release first (or pass --preview for a local, non-deployable build).`)
}

rmSync(dist, { recursive: true, force: true })
const vite = spawnSync(process.execPath, [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--mode', 'web'], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    VITE_PUBLIC_SITE_URL: process.env.VITE_PUBLIC_SITE_URL || 'https://wish-karo.vercel.app',
    VITE_APK_SIZE_BYTES: apk ? String(apk.bytes) : '',
    VITE_APK_SHA256: apk ? apk.sha256 : '',
  },
})
if (vite.status !== 0) fail('vite build failed.')

// Editor to /app/, landing page to /.
mkdirSync(join(dist, 'app'), { recursive: true })
renameSync(join(dist, 'index.html'), join(dist, 'app', 'index.html'))
renameSync(join(dist, 'site', 'index.html'), join(dist, 'index.html'))
rmSync(join(dist, 'site'), { recursive: true })

if (apk) {
  mkdirSync(join(dist, 'downloads'), { recursive: true })
  const published = join(dist, 'downloads', 'WishKaro.apk')
  copyFileSync(apkSource, published)
  const copied = createHash('sha256').update(readFileSync(published)).digest('hex')
  if (copied !== apk.sha256) fail('copied APK does not match the source checksum.')
  writeFileSync(join(dist, 'downloads', 'WishKaro.apk.sha256'), `${apk.sha256}  WishKaro.apk\n`)
  console.log(`build:web: /downloads/WishKaro.apk sha256 ${apk.sha256}`)
} else {
  writeFileSync(join(dist, 'PREVIEW-BUILD-DO-NOT-DEPLOY'), 'Built with --preview: no APK.\n')
  console.warn('build:web: PREVIEW build without an APK; do not deploy.')
}

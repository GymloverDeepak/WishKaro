// Cross-platform Gradle wrapper runner: `node scripts/gradle.mjs assembleDebug`.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const androidDir = fileURLToPath(new URL('../android', import.meta.url))

if (!existsSync(androidDir)) {
  console.error('android/ not found. Run `npx cap add android` first.')
  process.exit(1)
}

const isWindows = process.platform === 'win32'
// Absolute path: cmd.exe may not search the cwd for executables.
const gradlew = join(androidDir, isWindows ? 'gradlew.bat' : 'gradlew')
const result = spawnSync(isWindows ? `"${gradlew}"` : gradlew, process.argv.slice(2), {
  cwd: androidDir,
  stdio: 'inherit',
  shell: isWindows, // .bat files must run through a shell
})

process.exit(result.status ?? 1)

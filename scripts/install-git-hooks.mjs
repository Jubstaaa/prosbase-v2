import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'

// Runs as the root `prepare` script on every `bun install`. CI runners and Docker builds
// (no .git in the build context) must not install hooks: CI is the real gate there.
if (process.env.CI || !existsSync('.git')) process.exit(0)

const result = spawnSync('lefthook', ['install'], { stdio: 'inherit', shell: process.platform === 'win32' })
if (result.error) throw result.error
process.exit(result.status ?? 1)

import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// release-it (apps/desktop/.release-it.json) bumps apps/desktop/package.json and calls this for
// the files it does not know about. Paths resolve from the repo root, whatever the caller's cwd.
const version = process.argv[2]
if (!version) {
    console.error('Usage: node scripts/bump-desktop-version.mjs <version>')
    process.exit(1)
}

const tauriDir = fileURLToPath(new URL('../apps/desktop/src-tauri/', import.meta.url))

function update(file, edit) {
    const path = tauriDir + file
    const after = edit(readFileSync(path, 'utf8'))
    if (!after.includes(`"${version}"`)) throw new Error(`No version found to update in ${path}`)
    writeFileSync(path, after)
    console.log(`Updated ${path} → ${version}`)
}

update('tauri.conf.json', (text) => JSON.stringify({ ...JSON.parse(text), version }, null, 4) + '\n')
update('Cargo.toml', (text) => text.replace(/^version = ".*"/m, `version = "${version}"`))
// CI builds with --locked, which rejects a lockfile whose own package version is stale.
update('Cargo.lock', (text) => text.replace(/(name = "prosbase-desktop"\nversion = )".*"/, `$1"${version}"`))

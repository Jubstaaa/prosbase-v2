import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const version = process.argv[2]
if (!version) {
    console.error('Usage: node scripts/bump-version.ts <version>')
    process.exit(1)
}

const tauriDir = fileURLToPath(new URL('../src-tauri/', import.meta.url))

function update(file: string, edit: (text: string) => string): void {
    const path = tauriDir + file
    const before = readFileSync(path, 'utf8')
    const after = edit(before)

    if (after === before)
        throw new Error(`No version found to update in ${path}`)
    writeFileSync(path, after)
    console.log(`Updated ${path} → ${version}`)
}

update(
    'tauri.conf.json',
    text =>
        JSON.stringify({ ...(JSON.parse(text) as object), version }, null, 4) +
        '\n'
)
update('Cargo.toml', (text: string) =>
    text.replace(/^version = ".*"/m, `version = "${version}"`)
)

update('Cargo.lock', (text: string) =>
    text.replace(
        /(name = "prosbase-desktop"\nversion = )".*"/,
        `$1"${version}"`
    )
)

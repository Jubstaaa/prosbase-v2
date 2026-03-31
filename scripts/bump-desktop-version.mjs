import { readFileSync, writeFileSync } from 'fs'

const version = process.argv[2]
if (!version) {
    console.error('Usage: node bump-desktop-version.mjs <version>')
    process.exit(1)
}

const tauriConf = 'apps/desktop/src-tauri/tauri.conf.json'
const conf = JSON.parse(readFileSync(tauriConf, 'utf8'))
conf.version = version
writeFileSync(tauriConf, JSON.stringify(conf, null, 4) + '\n')
console.log(`Updated ${tauriConf} → ${version}`)

const cargoToml = 'apps/desktop/src-tauri/Cargo.toml'
let cargo = readFileSync(cargoToml, 'utf8')
cargo = cargo.replace(/^version = ".*"/m, `version = "${version}"`)
writeFileSync(cargoToml, cargo)
console.log(`Updated ${cargoToml} → ${version}`)

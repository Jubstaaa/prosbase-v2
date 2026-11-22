// Writes the rank emblems, rune icons and champion squares the site serves itself. The upstream
// PNGs are 130 to 360 KiB each for ranks and runes and shown at 16 to 88 px; Data Dragon serves
// champion squares over HTTP/1.1 with no cache lifetime. These WebP copies are a few KiB. Run it
// again when Riot adds a tier, a rune or a champion: `bun run generate:icons` in apps/web, then
// commit public/ and the id lists.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import sharp from 'sharp'
import { fetchDdragonChampions, fetchDdragonJson, fetchLatestDdragonVersion } from '@prosbase/shared'
import { RANK_TIERS } from '../src/lib/rank-tiers.ts'

const PUBLIC_DIR = resolve(import.meta.dir, '..', 'public')
const RANKS_DIR = resolve(PUBLIC_DIR, 'ranks')
const RUNES_DIR = resolve(PUBLIC_DIR, 'runes')
const CHAMPIONS_DIR = resolve(PUBLIC_DIR, 'champions')
const RUNE_IDS_PATH = resolve(import.meta.dir, '..', 'src', 'lib', 'rune-icon-ids.json')
const CHAMPION_IDS_PATH = resolve(import.meta.dir, '..', 'src', 'lib', 'champion-icon-ids.json')

const RANK_SOURCE = 'https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-shared-components/global/default/images'
const DDRAGON_IMAGES = 'https://ddragon.leagueoflegends.com/cdn/img'

// Twice the largest size each is shown at, for high-density screens: rank emblems up to 88 px,
// keystones 56 px in the rune tree.
const RANK_SIZE = 176
const RUNE_SIZE = 112
// Data Dragon's own size: squares are shown at up to about 110 px, and the source is never enlarged.
const CHAMPION_SIZE = 120

interface Rune {
    id: number
    icon: string
}

interface RuneTree extends Rune {
    slots: Array<{ runes: Rune[] }>
}

async function download(url: string): Promise<Buffer> {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`GET ${url} answered ${response.status}`)
    return Buffer.from(await response.arrayBuffer())
}

async function writeWebp(source: Buffer, size: number, path: string) {
    await sharp(source).resize(size, size, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 85, effort: 6 }).toFile(path)
}

function resetDir(dir: string) {
    rmSync(dir, { recursive: true, force: true })
    mkdirSync(dir, { recursive: true })
}

async function generateRanks() {
    resetDir(RANKS_DIR)
    for (const tier of RANK_TIERS) {
        await writeWebp(await download(`${RANK_SOURCE}/${tier}.png`), RANK_SIZE, resolve(RANKS_DIR, `${tier}.webp`))
    }
    console.log(`${RANK_TIERS.length} rank emblems written to public/ranks`)
}

async function generateRunes() {
    const version = await fetchLatestDdragonVersion()
    const trees = await fetchDdragonJson<RuneTree[]>(`https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/runesReforged.json`)
    const runes = trees.flatMap((tree) => [tree, ...tree.slots.flatMap((slot) => slot.runes)])

    resetDir(RUNES_DIR)
    for (const rune of runes) {
        await writeWebp(await download(`${DDRAGON_IMAGES}/${rune.icon}`), RUNE_SIZE, resolve(RUNES_DIR, `${rune.id}.webp`))
    }
    const ids = runes.map((rune) => rune.id).toSorted((a, b) => a - b)
    writeFileSync(RUNE_IDS_PATH, `${JSON.stringify(ids)}\n`)
    console.log(`${ids.length} rune icons from Data Dragon ${version} written to public/runes`)
}

async function generateChampions() {
    const version = await fetchLatestDdragonVersion()
    const champions = await fetchDdragonChampions<{ id: string }>(version)
    const ids = Object.values(champions)
        .map((champion) => champion.id)
        .toSorted()

    resetDir(CHAMPIONS_DIR)
    for (const id of ids) {
        const source = await download(`https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${id}.png`)
        await writeWebp(source, CHAMPION_SIZE, resolve(CHAMPIONS_DIR, `${id}.webp`))
    }
    writeFileSync(CHAMPION_IDS_PATH, `${JSON.stringify(ids)}\n`)
    console.log(`${ids.length} champion squares from Data Dragon ${version} written to public/champions`)
}

await generateRanks()
await generateRunes()
await generateChampions()

import {
    fetchDdragonChampions,
    fetchDdragonJson,
    fetchLatestDdragonVersion,
} from '@prosbase/shared'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import sharp from 'sharp'

import { RANK_TIERS } from '../src/lib/lol/rank-tiers.ts'

const PUBLIC_DIR = resolve(import.meta.dir, '..', 'public')
const RANKS_DIR = resolve(PUBLIC_DIR, 'ranks')
const RUNES_DIR = resolve(PUBLIC_DIR, 'runes')
const CHAMPIONS_DIR = resolve(PUBLIC_DIR, 'champions')
const RUNE_IDS_PATH = resolve(
    import.meta.dir,
    '..',
    'src',
    'lib',
    'lol',
    'rune-icon-ids.json'
)
const CHAMPION_IDS_PATH = resolve(
    import.meta.dir,
    '..',
    'src',
    'lib',
    'lol',
    'champion-icon-ids.json'
)

const RANK_SOURCE =
    'https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-shared-components/global/default/images'
const DDRAGON_IMAGES = 'https://ddragon.leagueoflegends.com/cdn/img'

const RANK_SIZE = 176
const RUNE_SIZE = 112

const CHAMPION_SIZE = 120

interface Rune {
    icon: string
    id: number
}

interface RuneTree extends Rune {
    slots: { runes: Rune[] }[]
}

async function download(url: string): Promise<Buffer> {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`GET ${url} answered ${response.status}`)
    return Buffer.from(await response.arrayBuffer())
}

async function generateChampions() {
    const version = await fetchLatestDdragonVersion()
    const champions = await fetchDdragonChampions<{ id: string }>(version)
    const ids = Object.values(champions)
        .map(champion => champion.id)
        .toSorted()

    resetDir(CHAMPIONS_DIR)
    for (const id of ids) {
        const source = await download(
            `https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${id}.png`
        )
        await writeWebp(
            source,
            CHAMPION_SIZE,
            resolve(CHAMPIONS_DIR, `${id}.webp`)
        )
    }
    writeFileSync(CHAMPION_IDS_PATH, `${JSON.stringify(ids)}\n`)
    console.log(
        `${ids.length} champion squares from Data Dragon ${version} written to public/champions`
    )
}

async function generateRanks() {
    resetDir(RANKS_DIR)
    for (const tier of RANK_TIERS) {
        await writeWebp(
            await download(`${RANK_SOURCE}/${tier}.png`),
            RANK_SIZE,
            resolve(RANKS_DIR, `${tier}.webp`)
        )
    }
    console.log(`${RANK_TIERS.length} rank emblems written to public/ranks`)
}

async function generateRunes() {
    const version = await fetchLatestDdragonVersion()
    const trees = await fetchDdragonJson<RuneTree[]>(
        `https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/runesReforged.json`
    )
    const runes = trees.flatMap(tree => [
        tree,
        ...tree.slots.flatMap(slot => slot.runes),
    ])

    resetDir(RUNES_DIR)
    for (const rune of runes) {
        await writeWebp(
            await download(`${DDRAGON_IMAGES}/${rune.icon}`),
            RUNE_SIZE,
            resolve(RUNES_DIR, `${rune.id}.webp`)
        )
    }
    const ids = runes.map(rune => rune.id).toSorted((a, b) => a - b)
    writeFileSync(RUNE_IDS_PATH, `${JSON.stringify(ids)}\n`)
    console.log(
        `${ids.length} rune icons from Data Dragon ${version} written to public/runes`
    )
}

function resetDir(dir: string) {
    rmSync(dir, { force: true, recursive: true })
    mkdirSync(dir, { recursive: true })
}

async function writeWebp(source: Buffer, size: number, path: string) {
    await sharp(source)
        .resize(size, size, { fit: 'inside', withoutEnlargement: true })
        .webp({ effort: 6, quality: 85 })
        .toFile(path)
}

await generateRanks()
await generateRunes()
await generateChampions()

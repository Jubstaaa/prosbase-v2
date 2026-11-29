import { createDdragon } from '@lolmath/ddragon'
import {
    fetchDdragonChampions,
    fetchDdragonJson,
    fetchLatestDdragonVersion,
} from '@prosbase/shared'
import { queryOptions } from '@tanstack/react-query'

import { CDN_URL } from '../images.ts'
import selfHostedChampionIds from './champion-icon-ids.json'
import selfHostedRuneIds from './rune-icon-ids.json'

export const dd = createDdragon({ language: 'en_US' })

export interface DdragonChampion {
    blurb: string
    id: string
    image: { full: string }
    info: {
        attack: number
        defense: number
        difficulty: number
        magic: number
    }
    key: string
    name: string
    tags: string[]
    title: string
}

export interface DdragonChampionDetail extends DdragonChampion {
    passive: { image: { full: string }; name: string }
    spells: DdragonSpell[]
}

export interface DdragonRuneTree extends DdragonRune {
    slots: { runes: DdragonRune[] }[]
}

interface DdragonRune {
    icon: string
    id: number
    key: string
    name: string
}

interface DdragonSpell {
    id: string
    image: { full: string }
    name: string
}

const FALLBACK_VERSION = '15.1.1'

let versionPromise: null | Promise<string> = null
let currentVersion = FALLBACK_VERSION

export async function fetchChampions(): Promise<
    Record<string, DdragonChampion>
> {
    return fetchDdragonChampions<DdragonChampion>(await getLatestVersion())
}

export async function fetchRunes(): Promise<DdragonRuneTree[]> {
    await getLatestVersion()
    return fetchDdragonJson<DdragonRuneTree[]>(dd.data.runes())
}

export function getLatestVersion(): Promise<string> {
    versionPromise ??= fetchLatestDdragonVersion()
        .then(latest => {
            currentVersion = latest
            dd.configure({ version: latest })
            return latest
        })
        .catch((error: unknown) => {
            versionPromise = null
            throw error
        })
    return versionPromise
}

export function resetLatestVersion(known?: string): void {
    versionPromise = known === undefined ? null : Promise.resolve(known)
    currentVersion = known ?? FALLBACK_VERSION
    if (known !== undefined) dd.configure({ version: known })
}

const SELF_HOSTED_CHAMPIONS = new Set<string>(selfHostedChampionIds)

export function getChampionIcon(full: string): string {
    const id = full.replace(/\.png$/, '')
    return SELF_HOSTED_CHAMPIONS.has(id)
        ? `/champions/${id}.webp`
        : dd.images.champion(full)
}

export function getProfileIconUrl(
    iconId: number,
    version = currentVersion
): string {
    return `https://ddragon.leagueoflegends.com/cdn/${version}/img/profileicon/${iconId}.png`
}

const SELF_HOSTED_RUNES = new Set<number>(selfHostedRuneIds)

export function runeIcon(rune: { icon: string; id: number }): string {
    return SELF_HOSTED_RUNES.has(rune.id)
        ? `/runes/${rune.id}.webp`
        : dd.images.rune(rune.icon)
}

const perkIconsByRunes = new WeakMap<DdragonRuneTree[], Map<number, string>>()

export function getPerkIcon(perkId: number, runes: DdragonRuneTree[]): string {
    return perkIcons(runes).get(perkId) ?? ''
}

function perkIcons(runes: DdragonRuneTree[]): Map<number, string> {
    const cached = perkIconsByRunes.get(runes)
    if (cached) return cached

    const icons = new Map<number, string>()
    for (const style of runes) {
        icons.set(style.id, runeIcon(style))
        for (const slot of style.slots) {
            for (const perk of slot.runes) {
                icons.set(perk.id, runeIcon(perk))
            }
        }
    }
    perkIconsByRunes.set(runes, icons)
    return icons
}

const SUMMONER_SPELL_MAP: Record<number, string> = {
    1: 'SummonerBoost.png',
    3: 'SummonerExhaust.png',
    4: 'SummonerFlash.png',
    6: 'SummonerHaste.png',
    7: 'SummonerHeal.png',
    11: 'SummonerSmite.png',
    12: 'SummonerTeleport.png',
    13: 'SummonerMana.png',
    14: 'SummonerDot.png',
    21: 'SummonerBarrier.png',
    30: 'SummonerPoroRecall.png',
    31: 'SummonerPoroThrow.png',
    32: 'SummonerSnowball.png',
    39: 'SummonerSnowURFSnowball_Mark.png',
    54: 'Summoner_UltBookPlaceholder.png',
    55: 'Summoner_UltBookSmitePlaceholder.png',
}

export function classIcon(className: string): string {
    return `${CDN_URL}/classes/${className.toLowerCase()}.webp`
}

export function itemIcon(itemId: number): string {
    return dd.images.item(`${itemId}.png`)
}

export function passiveIcon(passiveImageFull: string): string {
    return dd.images.passive(passiveImageFull)
}

export function spellIcon(spellImageFull: string): string {
    return dd.images.spell(spellImageFull)
}

export function summonerSpellIcon(spellId: number): string {
    const name = SUMMONER_SPELL_MAP[spellId] ?? 'SummonerFlash.png'
    return dd.images.summoner(name)
}

const STAT_SHARD_MAP: Record<number, string> = {
    5001: 'HealthPlus',
    5002: 'Armor',
    5003: 'MagicRes',
    5005: 'AttackSpeed',
    5007: 'CDRScaling',
    5008: 'AdaptiveForce',
    5010: 'Tenacity',
    5011: 'HealthScaling',
    5013: 'Armor',
}

const STAT_SHARD_COLORS: Record<number, string> = {
    5001: '#20985D',
    5002: '#20985D',
    5003: '#20985D',
    5005: '#8445FF',
    5007: '#8445FF',
    5008: '#8445FF',
    5010: '#8445FF',
    5011: '#20985D',
    5013: '#20985D',
}

export function statShardColor(shardId: number): string {
    return STAT_SHARD_COLORS[shardId] ?? '#8445FF'
}

export function statShardIcon(shardId: number): string {
    const name = STAT_SHARD_MAP[shardId]
    if (!name) return ''
    return `https://ddragon.leagueoflegends.com/cdn/img/perk-images/StatMods/StatMods${name}Icon.png`
}

async function fetchChampionDetail(
    championId: string
): Promise<DdragonChampionDetail | null> {
    const version = await getLatestVersion()

    const data = await fetchDdragonJson<{
        data: Record<string, DdragonChampionDetail>
    }>(
        `https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/champion/${championId}.json`
    )

    return Object.values(data.data)[0] ?? null
}

export const ddragonQueries = {
    championDetail: (championId: string) =>
        queryOptions({
            queryFn: () => fetchChampionDetail(championId),
            queryKey: ['ddragon', 'champion-detail', championId],
            staleTime: Infinity,
        }),
    champions: () =>
        queryOptions({
            queryFn: fetchChampions,
            queryKey: ['ddragon', 'champions'],
            staleTime: Infinity,
        }),
    runes: () =>
        queryOptions({
            queryFn: fetchRunes,
            queryKey: ['ddragon', 'runes'],
            staleTime: Infinity,
        }),
    version: () =>
        queryOptions({
            queryFn: getLatestVersion,
            queryKey: ['ddragon', 'version'],
            staleTime: Infinity,
        }),
}

type ItemGroup = [TimedItem, ...TimedItem[]]

interface TimedItem {
    itemId: number
    minutes: string
    seconds: string
    timestamp: number
}

export function groupItemsByTimestamp(
    items: { itemId: number; timestamp: number }[],
    thresholdMs = 30000
): ItemGroup[] {
    const groups: ItemGroup[] = []
    for (const item of items.toSorted((a, b) => a.timestamp - b.timestamp)) {
        const mins = Math.floor(item.timestamp / 60000)
        const secs = Math.floor((item.timestamp % 60000) / 1000)
        const entry = {
            ...item,
            minutes: String(mins),
            seconds: String(secs).padStart(2, '0'),
        }

        const current = groups.at(-1)
        if (current && item.timestamp - current[0].timestamp <= thresholdMs)
            current.push(entry)
        else groups.push([entry])
    }
    return groups
}

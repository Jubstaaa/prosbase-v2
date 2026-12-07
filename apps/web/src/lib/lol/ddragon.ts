import { createDdragon } from '@lolmath/ddragon'
import {
    fetchDdragonChampionDetail,
    fetchDdragonChampions,
    fetchDdragonRunes,
    fetchLatestDdragonVersion,
} from '@prosbase/shared'
import { queryOptions } from '@tanstack/react-query'

import selfHostedChampionIds from './champion-icon-ids.json'
import selfHostedRuneIds from './rune-icon-ids.json'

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

export const FALLBACK_DDRAGON_VERSION = '15.1.1'

const SELF_HOSTED_CHAMPIONS = new Set<string>(selfHostedChampionIds)
const SELF_HOSTED_RUNES = new Set<number>(selfHostedRuneIds)

export type DdragonImages = ReturnType<typeof ddragonImages>

export function ddragonImages(version: string) {
    const images = createDdragon({ language: 'en_US', version }).images
    const rune = (entry: { icon: string; id: number }) =>
        SELF_HOSTED_RUNES.has(entry.id)
            ? `/runes/${entry.id}.webp`
            : images.rune(entry.icon)
    return {
        champion: (full: string) => {
            const id = full.replace(/\.png$/, '')
            return SELF_HOSTED_CHAMPIONS.has(id)
                ? `/champions/${id}.webp`
                : images.champion(full)
        },
        item: (itemId: number) => images.item(`${itemId}.png`),
        passive: (full: string) => images.passive(full),
        perk: (perkId: number, runes: DdragonRuneTree[]) =>
            perkIcons(runes, rune).get(perkId) ?? '',
        profileIcon: (iconId: number) => images.profileicon(`${iconId}.png`),
        rune,
        spell: (full: string) => images.spell(full),
        summonerSpell: (spellId: number) =>
            images.summoner(SUMMONER_SPELL_MAP[spellId] ?? 'SummonerFlash.png'),
    }
}

const perkIconsByRunes = new WeakMap<DdragonRuneTree[], Map<number, string>>()

function perkIcons(
    runes: DdragonRuneTree[],
    rune: (entry: { icon: string; id: number }) => string
): Map<number, string> {
    const cached = perkIconsByRunes.get(runes)
    if (cached) return cached

    const icons = new Map<number, string>()
    for (const style of runes) {
        icons.set(style.id, rune(style))
        for (const slot of style.slots) {
            for (const perk of slot.runes) {
                icons.set(perk.id, rune(perk))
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
    return `/classes/${className.toLowerCase()}.webp`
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
    version: string,
    championId: string
): Promise<DdragonChampionDetail | null> {
    const data = await fetchDdragonChampionDetail<{
        data: Record<string, DdragonChampionDetail>
    }>(version, championId)

    return Object.values(data.data)[0] ?? null
}

export const ddragonQueries = {
    championDetail: (version: string, championId: string) =>
        queryOptions({
            queryFn: () => fetchChampionDetail(version, championId),
            queryKey: ['ddragon', 'champion-detail', championId, version],
            staleTime: Infinity,
        }),
    champions: (version: string) =>
        queryOptions({
            queryFn: () => fetchDdragonChampions<DdragonChampion>(version),
            queryKey: ['ddragon', 'champions', version],
            staleTime: Infinity,
        }),
    runes: (version: string) =>
        queryOptions({
            queryFn: () => fetchDdragonRunes<DdragonRuneTree[]>(version),
            queryKey: ['ddragon', 'runes', version],
            staleTime: Infinity,
        }),
    version: () =>
        queryOptions({
            queryFn: fetchLatestDdragonVersion,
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

export function findChampion(
    champions: Record<string, DdragonChampion> | undefined,
    slug: string | undefined
) {
    if (!champions || !slug) return undefined
    const exact = champions[slug]
    if (exact) return exact
    const wanted = slug.toLowerCase()
    return Object.values(champions).find(
        champion => champion.id.toLowerCase() === wanted
    )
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

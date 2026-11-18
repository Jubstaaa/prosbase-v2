import { useQuery } from '@tanstack/react-query'
import { createDdragon } from '@lolmath/ddragon'
import { CDN_URL } from '@prosbase/ui'

export const dd = createDdragon({ language: 'en_US' })

export interface DdragonChampion {
    key: string
    id: string
    name: string
    title: string
    blurb: string
    info: {
        attack: number
        defense: number
        magic: number
        difficulty: number
    }
    tags: string[]
    image: { full: string }
}

let versionPromise: Promise<string> | null = null
let currentVersion = '15.1.1'

async function fetchJson(url: string): Promise<any> {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`Data Dragon request failed with status ${res.status}`)
    return res.json()
}

export function getLatestVersion(): Promise<string> {
    if (!versionPromise) {
        versionPromise = fetchJson(dd.data.versions())
            .then((versions: string[]) => {
                const latest = versions[0]!
                currentVersion = latest
                dd.configure({ version: latest })
                return latest
            })
            // A cached rejection would fail every later lookup for the rest of the session.
            .catch((error) => {
                versionPromise = null
                throw error
            })
    }
    return versionPromise
}

export function useDdragonVersion() {
    return useQuery({
        queryKey: ['ddragon-version'],
        queryFn: getLatestVersion,
        staleTime: Infinity,
    })
}

// ddragon ships cosmetic variants (Jade_Ahri, Jade_Lux, ...) that reuse the base
// champion's display name. Listing them duplicates every affected champion and
// links to duplicate detail pages. Real champion ids never contain an underscore.
export async function fetchChampions(): Promise<Record<string, DdragonChampion>> {
    await getLatestVersion()
    const data = await fetchJson(dd.data.champions())
    const champions = (data.data ?? {}) as Record<string, DdragonChampion>

    return Object.fromEntries(
        Object.entries(champions).filter(([, champion]) => !champion.id.includes('_')),
    )
}

export async function fetchRunes(): Promise<any[]> {
    await getLatestVersion()
    return fetchJson(dd.data.runes())
}

export function getChampionIcon(full: string): string {
    return dd.images.champion(full)
}

export function getProfileIconUrl(iconId: number, version = currentVersion): string {
    return `https://ddragon.leagueoflegends.com/cdn/${version}/img/profileicon/${iconId}.png`
}

export function getChampionSplash(id: string): string {
    return dd.images.splash(id, 0)
}

export function getChampionLoading(id: string): string {
    return dd.images.loading(id, 0)
}

export function getRuneIcon(path: string): string {
    return dd.images.rune(path)
}

let perkIconCache: Map<number, string> | null = null

function buildPerkCache(runes: any[]): Map<number, string> {
    if (runes.length === 0) return new Map()
    if (perkIconCache?.size) return perkIconCache

    const nextCache = new Map<number, string>()
    for (const style of runes) {
        nextCache.set(style.id, dd.images.rune(style.icon))
        for (const slot of style.slots) {
            for (const perk of slot.runes) {
                nextCache.set(perk.id, dd.images.rune(perk.icon))
            }
        }
    }

    perkIconCache = nextCache
    return nextCache
}

export function getPerkIcon(perkId: number, runes: any[]): string {
    const cache = buildPerkCache(runes)
    return cache.get(perkId) ?? ''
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

export function summonerSpellIcon(spellId: number): string {
    const name = SUMMONER_SPELL_MAP[spellId] ?? 'SummonerFlash.png'
    return dd.images.summoner(name)
}

export function itemIcon(itemId: number): string {
    return dd.images.item(`${itemId}.png`)
}

export function spellIcon(spellImageFull: string): string {
    return dd.images.spell(spellImageFull)
}

export function passiveIcon(passiveImageFull: string): string {
    return dd.images.passive(passiveImageFull)
}

export function classIcon(className: string): string {
    return `${CDN_URL}/classes/${className.toLowerCase()}.webp`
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

export function statShardIcon(shardId: number): string {
    const name = STAT_SHARD_MAP[shardId]
    if (!name) return ''
    return `https://ddragon.leagueoflegends.com/cdn/img/perk-images/StatMods/StatMods${name}Icon.png`
}

export function statShardColor(shardId: number): string {
    return STAT_SHARD_COLORS[shardId] ?? '#8445FF'
}

const championDetailCache = new Map<string, any>()

export async function fetchChampionDetail(championId: string): Promise<any> {
    if (championDetailCache.has(championId)) return championDetailCache.get(championId)
    const version = await getLatestVersion()
    // dd.data.champion() has a bug (missing slash before "champion/"), build URL manually
    const data = await fetchJson(`https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/champion/${championId}.json`)
    const champ = Object.values(data.data)[0] as any
    championDetailCache.set(championId, champ)
    return champ
}

export function groupItemsByTimestamp(items: Array<{ itemId: number; timestamp: number }>, thresholdMs = 30000) {
    if (!items.length) return []
    const sorted = [...items].sort((a, b) => a.timestamp - b.timestamp)
    const groups: Array<Array<{ itemId: number; timestamp: number; minutes: string; seconds: string }>> = []
    let current: typeof groups[0] = []

    for (const item of sorted) {
        const mins = Math.floor(item.timestamp / 60000)
        const secs = Math.floor((item.timestamp % 60000) / 1000)
        const entry = { ...item, minutes: String(mins), seconds: String(secs).padStart(2, '0') }

        if (current.length === 0 || item.timestamp - current[0].timestamp <= thresholdMs) {
            current.push(entry)
        } else {
            groups.push(current)
            current = [entry]
        }
    }
    if (current.length > 0) groups.push(current)
    return groups
}

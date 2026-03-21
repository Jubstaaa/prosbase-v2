import { createDdragon } from '@lolmath/ddragon'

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

export async function getLatestVersion(): Promise<string> {
    if (!versionPromise) {
        versionPromise = fetch('https://ddragon.leagueoflegends.com/api/versions.json')
            .then((res) => res.json())
            .then((versions: string[]) => versions[0]!)
    }
    return versionPromise
}

export async function fetchChampions(): Promise<Record<string, DdragonChampion>> {
    const version = await getLatestVersion()
    const res = await fetch(`https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/champion.json`)
    const data = await res.json()
    return data.data
}

let runesData: any[] | null = null
export async function fetchRunes(): Promise<any[]> {
    if (!runesData) {
        const version = await getLatestVersion()
        const res = await fetch(`https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/runesReforged.json`)
        runesData = await res.json()
    }
    return runesData || []
}

export function getChampionIcon(id: string, version: string): string {
    return `https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${id}.png`
}

export function getChampionSplash(id: string): string {
    return `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${id}_0.jpg`
}

export function getChampionLoading(id: string): string {
    return `https://ddragon.leagueoflegends.com/cdn/img/champion/loading/${id}_0.jpg`
}

export function getRuneIcon(path: string): string {
    return `https://ddragon.leagueoflegends.com/cdn/img/${path}`
}

export function getPerkIcon(perkId: number, runes: any[]): string {
    for (const style of runes) {
        // Check slots for primary/secondary perks
        for (const slot of style.slots) {
            for (const perk of slot.runes) {
                if (perk.id === perkId) return getRuneIcon(perk.icon)
            }
        }
        // Check styles themselves
        if (style.id === perkId) return getRuneIcon(style.icon)
    }
    return ''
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

export function summonerSpellIcon(spellId: number, version: string): string {
    const name = SUMMONER_SPELL_MAP[spellId] ?? 'SummonerFlash.png'
    return `https://ddragon.leagueoflegends.com/cdn/${version}/img/spell/${name}`
}

const DDRAGON_BASE = 'https://ddragon.leagueoflegends.com'

let cachedVersion: string | null = null

export async function getLatestVersion(): Promise<string> {
    if (cachedVersion) return cachedVersion
    const res = await fetch(`${DDRAGON_BASE}/api/versions.json`)
    const versions: string[] = await res.json()
    cachedVersion = versions[0]!
    return cachedVersion
}

export function championIcon(version: string, image: string) {
    return `${DDRAGON_BASE}/cdn/${version}/img/champion/${image}`
}

export function itemIcon(version: string, image: string) {
    return `${DDRAGON_BASE}/cdn/${version}/img/item/${image}`
}

export function profileIcon(version: string, iconId: number) {
    return `${DDRAGON_BASE}/cdn/${version}/img/profileicon/${iconId}.png`
}

export function runeIcon(image: string) {
    return `https://ddragon.canisback.com/img/${image}`
}

export function summonerSpellIcon(version: string, spellId: number) {
    const spellMap: Record<number, string> = {
        1: 'SummonerBoost',
        3: 'SummonerExhaust',
        4: 'SummonerFlash',
        6: 'SummonerHaste',
        7: 'SummonerHeal',
        11: 'SummonerSmite',
        12: 'SummonerTeleport',
        13: 'SummonerMana',
        14: 'SummonerDot',
        21: 'SummonerBarrier',
        30: 'SummonerPoroRecall',
        31: 'SummonerPoroThrow',
        32: 'SummonerSnowball',
        39: 'SummonerSnowURFSnowball_Mark',
        54: 'Summoner_UltBookPlaceholder',
        55: 'Summoner_UltBookSmitePlaceholder',
    }
    const name = spellMap[spellId] ?? 'SummonerFlash'
    return `${DDRAGON_BASE}/cdn/${version}/img/spell/${name}.png`
}

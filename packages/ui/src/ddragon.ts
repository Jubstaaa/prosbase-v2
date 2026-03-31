let cachedVersion: string | null = null
let versionPromise: Promise<string> | null = null

export async function getLatestVersion(): Promise<string> {
    if (cachedVersion) return cachedVersion
    if (!versionPromise) {
        versionPromise = fetch('https://ddragon.leagueoflegends.com/api/versions.json')
            .then((res) => res.json())
            .then((versions: string[]) => {
                cachedVersion = versions[0]!
                return cachedVersion!
            })
    }
    return versionPromise
}

export function getCurrentVersion(): string {
    return cachedVersion || '15.1.1'
}

let championsCache: Record<string, any> | null = null

export async function fetchChampions(): Promise<Record<string, any>> {
    if (championsCache) return championsCache
    const version = await getLatestVersion()
    const res = await fetch(`https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/champion.json`)
    const data = await res.json()
    championsCache = data.data
    return championsCache!
}

export function getChampionByKey(championId: number, champions: Record<string, any>): any | null {
    return Object.values(champions).find((c: any) => Number(c.key) === championId) ?? null
}

export function getChampionImageUrl(championId: number, champions: Record<string, any>): string {
    const champ = getChampionByKey(championId, champions)
    if (!champ) return ''
    return `https://ddragon.leagueoflegends.com/cdn/${getCurrentVersion()}/img/champion/${champ.image.full}`
}

export function getChampionName(championId: number, champions: Record<string, any>): string {
    return getChampionByKey(championId, champions)?.name || 'Unknown'
}

export function getProfileIconUrl(iconId: number): string {
    return `https://ddragon.leagueoflegends.com/cdn/${getCurrentVersion()}/img/profileicon/${iconId}.png`
}

export function getChampionSplash(id: string): string {
    return `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${id}_0.jpg`
}

export function itemIcon(itemId: number): string {
    return `https://ddragon.leagueoflegends.com/cdn/${getCurrentVersion()}/img/item/${itemId}.png`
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
    return `https://ddragon.leagueoflegends.com/cdn/${getCurrentVersion()}/img/spell/${name}`
}

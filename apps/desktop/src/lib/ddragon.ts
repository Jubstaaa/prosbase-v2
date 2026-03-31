let cachedVersion: string | null = null

export async function getLatestVersion(): Promise<string> {
    if (cachedVersion) return cachedVersion
    const res = await fetch('https://ddragon.leagueoflegends.com/api/versions.json')
    const versions: string[] = await res.json()
    cachedVersion = versions[0]!
    return cachedVersion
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

export function getChampionImageUrl(championId: number, champions: Record<string, any>): string {
    const version = cachedVersion || '15.1.1'
    const champ = Object.values(champions).find((c: any) => Number(c.key) === championId) as any
    if (!champ) return ''
    return `https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${champ.image.full}`
}

export function getChampionName(championId: number, champions: Record<string, any>): string {
    const champ = Object.values(champions).find((c: any) => Number(c.key) === championId) as any
    return champ?.name || 'Unknown'
}

export function getRankColor(tier: string): string {
    const colors: Record<string, string> = {
        CHALLENGER: '#F4C874',
        GRANDMASTER: '#CD3E3E',
        MASTER: '#9D48E0',
        DIAMOND: '#576BCE',
        EMERALD: '#0FA86E',
        PLATINUM: '#209999',
        GOLD: '#CD8837',
        SILVER: '#80989D',
        BRONZE: '#8C5134',
        IRON: '#514033',
    }
    return colors[tier.toUpperCase()] || '#666'
}

export function formatRank(tier: string): string {
    if (!tier || tier === 'UNRANKED') return 'Unranked'
    return tier.charAt(0) + tier.slice(1).toLowerCase()
}

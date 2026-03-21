const DDRAGON_BASE = 'https://ddragon.leagueoflegends.com'

export async function getLatestVersion(): Promise<string> {
    const response = await fetch(`${DDRAGON_BASE}/api/versions.json`)
    const versions: string[] = await response.json()
    return versions[0]!
}

export function getProfileIconUrl(iconId: number, version: string): string {
    return `${DDRAGON_BASE}/cdn/${version}/img/profileicon/${iconId}.png`
}

export function getChampionImageUrl(championName: string, version: string): string {
    return `${DDRAGON_BASE}/cdn/${version}/img/champion/${championName}.png`
}

export function getItemImageUrl(itemId: number, version: string): string {
    return `${DDRAGON_BASE}/cdn/${version}/img/item/${itemId}.png`
}

export function getSpellImageUrl(spellName: string, version: string): string {
    return `${DDRAGON_BASE}/cdn/${version}/img/spell/${spellName}.png`
}

export async function getChampionsData(version: string) {
    const response = await fetch(`${DDRAGON_BASE}/cdn/${version}/data/en_US/champion.json`)
    const data = await response.json()
    return data.data as Record<string, {
        key: string
        id: string
        name: string
        tags: string[]
        image: { full: string }
    }>
}

export async function getItemsData(version: string) {
    const response = await fetch(`${DDRAGON_BASE}/cdn/${version}/data/en_US/item.json`)
    const data = await response.json()
    return data.data as Record<string, {
        name: string
        description: string
        image: { full: string }
    }>
}

export async function getRunesData(version: string) {
    const response = await fetch(`${DDRAGON_BASE}/cdn/${version}/data/en_US/runesReforged.json`)
    return response.json() as Promise<Array<{
        id: number
        key: string
        name: string
        icon: string
        slots: Array<{
            runes: Array<{
                id: number
                key: string
                name: string
                icon: string
            }>
        }>
    }>>
}

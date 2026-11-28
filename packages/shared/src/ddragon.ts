const DDRAGON_URL = 'https://ddragon.leagueoflegends.com'

export async function fetchDdragonChampions<T extends { id: string }>(
    version: string
): Promise<Record<string, T>> {
    const json = await fetchDdragonJson<{ data?: Record<string, T> }>(
        `${DDRAGON_URL}/cdn/${version}/data/en_US/champion.json`
    )
    return Object.fromEntries(
        Object.entries(json.data ?? {}).filter(
            ([, champion]) => !isChampionVariant(champion.id)
        )
    )
}

export async function fetchDdragonJson<T>(url: string): Promise<T> {
    const res = await fetch(url)
    if (!res.ok)
        throw new Error(
            `Data Dragon request failed with status ${res.status}: ${url}`
        )
    return (await res.json()) as T
}

export async function fetchLatestDdragonVersion(): Promise<string> {
    const versions = await fetchDdragonJson<string[]>(
        `${DDRAGON_URL}/api/versions.json`
    )
    const latest = versions[0]
    if (!latest) throw new Error('Data Dragon returned an empty version list')
    return latest
}

export function isChampionVariant(id: string): boolean {
    return id.includes('_')
}

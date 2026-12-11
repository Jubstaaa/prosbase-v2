import { createDdragon } from '@lolmath/ddragon'

const LANGUAGE = 'en_US'
const REQUEST_TIMEOUT_MS = 10_000

export async function fetchDdragonChampionDetail<T>(
    version: string,
    championId: string
): Promise<T> {
    const champions = ddragonAt(version).data.champions()
    return fetchDdragonJson<T>(
        champions.replace(/\.json$/, `/${championId}.json`)
    )
}

export async function fetchDdragonChampions<T extends { id: string }>(
    version: string
): Promise<Record<string, T>> {
    const json = await fetchDdragonJson<{ data?: Record<string, T> }>(
        ddragonAt(version).data.champions()
    )
    return Object.fromEntries(
        Object.entries(json.data ?? {}).filter(
            ([, champion]) => !isChampionVariant(champion.id)
        )
    )
}

export function fetchDdragonRunes<T>(version: string): Promise<T> {
    return fetchDdragonJson<T>(ddragonAt(version).data.runes())
}

export async function fetchLatestDdragonVersion(): Promise<string> {
    const versions = await fetchDdragonJson<string[]>(
        ddragonAt().data.versions()
    )
    const latest = versions[0]
    if (!latest) throw new Error('Data Dragon returned an empty version list')
    return latest
}

export function isChampionVariant(id: string): boolean {
    return id.includes('_')
}

function ddragonAt(version?: string) {
    return createDdragon({
        language: LANGUAGE,
        ...(version === undefined ? {} : { version }),
    })
}

async function fetchDdragonJson<T>(url: string): Promise<T> {
    const res = await fetch(url, {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!res.ok)
        throw new Error(
            `Data Dragon request failed with status ${res.status}: ${url}`
        )
    return (await res.json()) as T
}

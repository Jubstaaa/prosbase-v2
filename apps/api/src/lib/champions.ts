export interface ChampionEntry {
    id: string
    name: string
    title: string | null
}

const VERSIONS_URL = 'https://ddragon.leagueoflegends.com/api/versions.json'
const TTL_MS = 24 * 60 * 60 * 1000

let cache: { at: number; bySlug: Record<string, ChampionEntry>; list: ChampionEntry[] } | null = null

// ddragon ships cosmetic variants (Jade_Ahri, Jade_Lux, ...) that reuse the base
// champion's display name. Treating them as champions produces duplicate entries
// in search and duplicate indexable pages, so they are dropped. Real champion
// ids never contain an underscore.
export function isChampionVariant(id: string): boolean {
    return id.includes('_')
}

async function load() {
    const versionsRes = await fetch(VERSIONS_URL)
    const versions = (await versionsRes.json()) as string[]
    const version = versions[0]
    const res = await fetch(`https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/champion.json`)
    const json = (await res.json()) as { data?: Record<string, { id: string; name: string; title: string }> }

    const bySlug: Record<string, ChampionEntry> = {}
    const list: ChampionEntry[] = []
    for (const champ of Object.values(json.data ?? {})) {
        if (isChampionVariant(champ.id)) continue
        const entry: ChampionEntry = { id: champ.id, name: champ.name, title: champ.title ?? null }
        bySlug[champ.id.toLowerCase()] = entry
        list.push(entry)
    }

    cache = { at: Date.now(), bySlug, list }
    return cache
}

async function ensure() {
    if (cache && Date.now() - cache.at < TTL_MS) return cache
    return load()
}

export async function getChampionBySlug(slug: string): Promise<ChampionEntry | null> {
    const { bySlug } = await ensure()
    return bySlug[slug.toLowerCase()] ?? null
}

export async function getChampionList(): Promise<ChampionEntry[]> {
    const { list } = await ensure()
    return list
}

// Exact name first, then names starting with the query, then alphabetical.
export function filterChampions(list: ChampionEntry[], query: string, limit: number): ChampionEntry[] {
    const needle = query.trim().toLowerCase()
    if (!needle) return []

    return list
        .filter((champion) => champion.name.toLowerCase().includes(needle))
        .sort((a, b) => {
            const left = a.name.toLowerCase()
            const right = b.name.toLowerCase()
            const leftExact = left === needle
            const rightExact = right === needle
            if (leftExact !== rightExact) return leftExact ? -1 : 1
            const leftStarts = left.startsWith(needle)
            const rightStarts = right.startsWith(needle)
            if (leftStarts !== rightStarts) return leftStarts ? -1 : 1
            return left.localeCompare(right)
        })
        .slice(0, limit)
}

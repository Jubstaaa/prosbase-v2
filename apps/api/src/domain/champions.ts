import {
    fetchDdragonChampions,
    fetchLatestDdragonVersion,
} from '@prosbase/shared'

import { ttlLoader } from '../lib/ttl-loader.ts'

export interface ChampionEntry {
    id: string
    name: string
    title: null | string
}

const TTL_MS = 24 * 60 * 60 * 1000

async function load() {
    const champions = await fetchDdragonChampions<{
        id: string
        name: string
        title?: string
    }>(await fetchLatestDdragonVersion())

    const bySlug: Record<string, ChampionEntry> = {}
    const list: ChampionEntry[] = []
    for (const champ of Object.values(champions)) {
        const entry: ChampionEntry = {
            id: champ.id,
            name: champ.name,
            title: champ.title ?? null,
        }
        bySlug[champ.id.toLowerCase()] = entry
        list.push(entry)
    }

    return { bySlug, list }
}

const loadChampions = ttlLoader(TTL_MS, load)

export function clearChampionCache() {
    loadChampions.clear()
}

export function filterChampions(
    list: ChampionEntry[],
    query: string,
    limit: number
): ChampionEntry[] {
    const needle = query.trim().toLowerCase()
    if (!needle) return []

    return list
        .filter(champion => champion.name.toLowerCase().includes(needle))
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

export async function findChampionBySlug(
    slug: string
): Promise<ChampionEntry | null> {
    const { bySlug } = await loadChampions()
    return bySlug[slug.toLowerCase()] ?? null
}

export async function getChampionList(): Promise<ChampionEntry[]> {
    const { list } = await loadChampions()
    return list
}

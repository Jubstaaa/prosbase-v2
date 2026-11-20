import { useQuery } from '@tanstack/react-query'
import { ddragonQueries, type DdragonChampion } from './ddragon.ts'

export function useDdragonVersion() {
    return useQuery(ddragonQueries.version())
}

export function useRunes() {
    return useQuery(ddragonQueries.runes())
}

export function useChampions({ enabled = true }: { enabled?: boolean } = {}) {
    return useQuery({ ...ddragonQueries.champions(), enabled })
}

// Riot's APIs identify a champion by its numeric key; Data Dragon lists them by name.
function indexByKey(champions: Record<string, DdragonChampion>) {
    return new Map(Object.values(champions).map((champion) => [Number(champion.key), champion]))
}

export function useChampionsByKey() {
    return useQuery({ ...ddragonQueries.champions(), select: indexByKey })
}

export function useChampionDetail(championId: string | undefined) {
    return useQuery({ ...ddragonQueries.championDetail(championId ?? ''), enabled: championId !== undefined })
}

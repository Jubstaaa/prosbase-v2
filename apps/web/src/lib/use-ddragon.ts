import { useQuery } from '@tanstack/react-query'

import { type DdragonChampion, ddragonQueries } from './ddragon.ts'

export function useChampionDetail(championId: string | undefined) {
    return useQuery({
        ...ddragonQueries.championDetail(championId ?? ''),
        enabled: championId !== undefined,
    })
}

export function useChampions({ enabled = true }: { enabled?: boolean } = {}) {
    return useQuery({ ...ddragonQueries.champions(), enabled })
}

export function useChampionsByKey() {
    return useQuery({ ...ddragonQueries.champions(), select: indexByKey })
}

export function useDdragonVersion() {
    return useQuery(ddragonQueries.version())
}

export function useRunes() {
    return useQuery(ddragonQueries.runes())
}

function indexByKey(champions: Record<string, DdragonChampion>) {
    return new Map(
        Object.values(champions).map(champion => [
            Number(champion.key),
            champion,
        ])
    )
}

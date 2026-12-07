import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import {
    type DdragonChampion,
    type DdragonImages,
    ddragonImages,
    ddragonQueries,
    FALLBACK_DDRAGON_VERSION,
} from './ddragon.ts'

export function useChampionDetail(championId: string | undefined) {
    const version = useDdragonVersion()
    return useQuery({
        ...ddragonQueries.championDetail(version, championId ?? ''),
        enabled: championId !== undefined,
    })
}

export function useChampions({ enabled = true }: { enabled?: boolean } = {}) {
    return useQuery({
        ...ddragonQueries.champions(useDdragonVersion()),
        enabled,
    })
}

export function useChampionsByKey() {
    return useQuery({
        ...ddragonQueries.champions(useDdragonVersion()),
        select: indexByKey,
    })
}

export function useDdragon(): DdragonImages {
    const version = useDdragonVersion()
    return useMemo(() => ddragonImages(version), [version])
}

export function useDdragonVersion(): string {
    return useQuery(ddragonQueries.version()).data ?? FALLBACK_DDRAGON_VERSION
}

export function useRunes() {
    return useQuery(ddragonQueries.runes(useDdragonVersion()))
}

function indexByKey(champions: Record<string, DdragonChampion>) {
    return new Map(
        Object.values(champions).map(champion => [
            Number(champion.key),
            champion,
        ])
    )
}

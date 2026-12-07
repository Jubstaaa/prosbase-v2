import type {
    OverlaySpectateTarget,
    OverlayState,
} from '@prosbase/shared/esports'

import {
    queryOptions,
    replaceEqualDeep,
    skipToken,
} from '@tanstack/react-query'

import { ApiError } from '@/lib/api-core.ts'
import { api, type ApiResult } from '@/lib/api.ts'
import { ddragonQueries } from '@/lib/lol/ddragon.ts'

export const STATE_POLL_MS = 2000
export const GAME_POLL_MS = 15000
export const RETRY_MS = 10000

const unattended = {
    networkMode: 'always',
    refetchIntervalInBackground: true,
    retry: false,
} as const

export function getSpectateTarget(
    state: OverlayState
): null | OverlaySpectateTarget {
    if (state.mode !== 'spectating') return null
    const { gameName, region, tagLine } = state
    return { gameName, region, tagLine }
}

export function overlayChampionsQuery(version: string, authorized: boolean) {
    return queryOptions({
        ...ddragonQueries.champions(version),
        ...unattended,
        enabled: authorized,
        refetchInterval: retryUntilLoaded,
    })
}

export function overlayGameQuery(target: null | OverlaySpectateTarget) {
    return queryOptions({
        ...unattended,
        queryFn: target === null ? skipToken : () => fetchLiveGame(target),
        enabled: target !== null,
        gcTime: 0,
        queryKey: ['overlay-game', target],
        refetchInterval: GAME_POLL_MS,
        structuralSharing: (previous: unknown, next: unknown) =>
            next === null
                ? (previous ?? null)
                : replaceEqualDeep(previous, next),
    })
}

export function overlayKeyQuery(key: string) {
    return queryOptions({
        ...unattended,
        queryFn: () => api.overlayKeyValid(key),
        enabled: key !== '',
        queryKey: ['overlay-key', key],
        refetchInterval: retryUntilLoaded,
        staleTime: Infinity,
    })
}

export function overlayStateQuery(key: string, authorized: boolean) {
    return queryOptions({
        ...unattended,
        queryFn: () => api.overlayState(key),
        enabled: authorized,
        queryKey: ['overlay-state', key],
        refetchInterval: query =>
            query.state.status === 'error' ? RETRY_MS : STATE_POLL_MS,
    })
}

export function retryUntilLoaded(query: {
    state: { data: unknown }
}): false | number {
    return query.state.data === undefined ? RETRY_MS : false
}

async function fetchLiveGame({
    gameName,
    region,
    tagLine,
}: OverlaySpectateTarget): Promise<ApiResult<'liveGame'>> {
    try {
        return (await api.liveGame(region, gameName, tagLine)) ?? null
    } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null
        throw error
    }
}

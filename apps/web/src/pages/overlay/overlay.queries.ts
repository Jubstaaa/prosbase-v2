import { queryOptions, replaceEqualDeep } from '@tanstack/react-query'
import { ApiError, api, request } from '@/lib/api.ts'
import { fetchChampions } from '@/lib/ddragon.ts'

export const STATE_POLL_MS = 2000
export const GAME_POLL_MS = 15000
export const RETRY_MS = 10000

export interface PollData {
    status: 'idle' | 'active' | 'ended'
    options: Array<{ index: number; label: string; players: string[]; votes: number }>
    winner?: number
    timeLeft?: number
    totalVotes: number
}

export interface ActiveGame {
    gameId: number
    platformId: string
    gameLength: number
    proPlayers: Array<{
        rosterName: string
        slug: string
        photo: string | null
        nationalities: string[]
        championId: number
        gameName: string
        tagLine: string
        rank: string | null
        leaguePoints: number | null
    }>
}

export interface OverlayState {
    mode: 'idle' | 'poll' | 'spectating'
    poll?: PollData
    activeGames?: ActiveGame[]
    gameName?: string
    tagLine?: string
    region?: string
}

export interface SpectateTarget {
    region: string
    gameName: string
    tagLine: string
}

// The overlay runs unattended inside OBS, so every query has to recover by itself.
// react-query pauses `retry` while the document is hidden and OBS decides when that
// is, so recovery is driven by the background refetch interval instead.
const unattended = {
    retry: false,
    refetchIntervalInBackground: true,
    networkMode: 'always',
} as const

export function retryUntilLoaded(query: { state: { data: unknown } }): number | false {
    return query.state.data === undefined ? RETRY_MS : false
}

export function getSpectateTarget({ mode, region, gameName, tagLine }: OverlayState): SpectateTarget | null {
    if (mode !== 'spectating' || !region || !gameName || !tagLine) return null
    return { region, gameName, tagLine }
}

export function overlayKeyQuery(key: string) {
    return queryOptions({
        ...unattended,
        queryKey: ['overlay-key', key],
        queryFn: () => request<{ valid: boolean }>(`/overlay/verify?key=${encodeURIComponent(key)}`, { cache: 'no-store' }),
        enabled: key !== '',
        staleTime: Infinity,
        refetchInterval: retryUntilLoaded,
    })
}

export function overlayChampionsQuery(authorized: boolean) {
    return queryOptions({
        ...unattended,
        queryKey: ['ddragon-champions'],
        queryFn: fetchChampions,
        enabled: authorized,
        staleTime: Infinity,
        refetchInterval: retryUntilLoaded,
    })
}

export function overlayStateQuery(key: string, authorized: boolean) {
    return queryOptions({
        ...unattended,
        queryKey: ['overlay-state', key],
        queryFn: () => request<OverlayState>(`/overlay/state?key=${encodeURIComponent(key)}`, { cache: 'no-store' }),
        enabled: authorized,
        refetchInterval: (query) => (query.state.status === 'error' ? RETRY_MS : STATE_POLL_MS),
    })
}

async function fetchLiveGame({ region, gameName, tagLine }: SpectateTarget): Promise<any> {
    try {
        return (await api.liveGame(region, gameName, tagLine)) ?? null
    } catch (error) {
        // 404 is "no such summoner", which for the overlay is the same as "not in a game".
        if (error instanceof ApiError && error.status === 404) return null
        throw error
    }
}

// The target is the whole key and nothing is kept once it changes (gcTime 0), so a
// game can only be on screen for the player it was fetched for, and leaving
// spectating mode never leaves a stale game behind to flash on the next visit.
//
// Within one target, "not in a game" keeps the last game: Riot reports the game over
// in real time, but the stream is still showing its last few minutes through the
// spectator delay. The desktop ends the spectate (and changes the overlay mode) only
// after that delay, which is what clears the screen.
export function overlayGameQuery(target: SpectateTarget | null) {
    return queryOptions({
        ...unattended,
        queryKey: ['overlay-game', target],
        queryFn: () => fetchLiveGame(target!),
        enabled: target !== null,
        gcTime: 0,
        refetchInterval: GAME_POLL_MS,
        structuralSharing: (previous: unknown, next: unknown) => (next === null ? (previous ?? null) : replaceEqualDeep(previous, next)),
    })
}

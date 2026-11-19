import type { AppType } from '@prosbase/api'
import type {
    EsportsGoldPoint,
    EsportsLeagueTournaments,
    EsportsMatch,
    EsportsSchedule,
    EsportsStandings,
    LeaderboardQuery,
    PlayerListFilters,
    ProbuildQuery,
    StreamQuery,
} from '@prosbase/types'
import { hc } from 'hono/client'
import type { ClientResponse, parseResponse } from 'hono/client'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api'

// Query values as the API reads them: empty values left out, arrays joined with commas.
function compactQuery(params: object = {}) {
    const query: Record<string, string> = {}

    for (const [key, value] of Object.entries(params)) {
        if (value === undefined || value === null || value === '') continue

        if (Array.isArray(value)) {
            if (value.length === 0) continue
            query[key] = value.join(',')
            continue
        }

        query[key] = String(value)
    }

    return query
}

function queryParams<T extends object>(params?: T) {
    return compactQuery(params) as { [K in keyof T]?: string }
}

export function toQueryString(params?: Record<string, any>) {
    return new URLSearchParams(compactQuery(params)).toString()
}

export class ApiError extends Error {
    constructor(
        message: string,
        readonly status: number,
        options?: ErrorOptions,
    ) {
        super(message, options)
        this.name = 'ApiError'
    }
}

export function getErrorMessage(error: unknown, fallback: string) {
    return error instanceof ApiError ? error.message : fallback
}

async function parseBody<T>(res: Pick<Response, 'ok' | 'status' | 'json'>): Promise<T> {
    let body: unknown
    try {
        body = await res.json()
    } catch (error) {
        // An error page from a proxy is not JSON, and its status already says what failed. A
        // success that is not JSON is a broken response, not an empty result.
        if (!res.ok) throw new ApiError(`Request failed with status ${res.status}`, res.status, { cause: error })
        throw new ApiError('The server sent a response that could not be read', res.status, { cause: error })
    }

    if (!res.ok) throw new ApiError((body as { error?: string } | null)?.error || `Request failed with status ${res.status}`, res.status)

    return body as T
}

// Slugs and ids come from the address bar already decoded, so a crafted link could carry
// `/`, `?` or `..` and point the request at another API route. Encoding keeps each value in
// its own segment; `.`, `..` and an empty value cannot be encoded away (browsers resolve
// dot segments in any spelling), and no resource lives there, so they are a 404 up front.
function segment(value: string | number): string {
    const text = String(value)
    if (text === '' || text === '.' || text === '..') throw new ApiError('Not found', 404)
    return encodeURIComponent(text)
}

function apiPath(parts: TemplateStringsArray, ...values: (string | number)[]): string {
    return parts.reduce((path, part, index) => path + part + (index < values.length ? segment(values[index]) : ''), '')
}

export async function request<T = any>(path: string, init?: RequestInit): Promise<T> {
    return parseBody<T>(await fetch(`${API_URL}${path}`, init))
}

const client = hc<AppType>(API_URL)

// The body of the call's success responses, as the API route declares it.
type SuccessBody<R extends ClientResponse<unknown>> = Awaited<ReturnType<typeof parseResponse<R>>>

async function call<R extends ClientResponse<unknown>>(response: Promise<R>): Promise<SuccessBody<R>> {
    return parseBody<SuccessBody<R>>(await response)
}

function adminRequest<T = any>(path: string, method = 'GET', data?: unknown): Promise<T> {
    return request<T>(path, {
        method,
        credentials: 'include',
        ...(data !== undefined && {
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data),
        }),
    })
}

function withQuery(path: string, params?: Record<string, any>) {
    const query = toQueryString(params)
    return query ? `${path}?${query}` : path
}

interface AdminSummonersParams {
    page?: number
    limit?: number
    search?: string
    unassigned?: boolean
    region?: string
}

interface FetchSummonerData {
    gameName: string
    tagLine: string
    region: string
}

interface ManualPlayersParams {
    page?: number
    limit?: number
    search?: string
    source?: 'manual' | 'fandom' | 'all'
    accounts?: 'with' | 'without'
}

export type ProfileRequestStatus = 'pending' | 'done' | 'rejected'

export interface ProfileRequestInput {
    ghostName?: string
    rosterName: string
    role?: string
    discord?: string
    socialLinks?: string
    note?: string
}

export interface ProfileRequest {
    id: number
    ghostName: string | null
    rosterName: string
    role: string | null
    discord: string | null
    socialLinks: string | null
    note: string | null
    status: ProfileRequestStatus
    createdAt: string
}

export interface AdminSession {
    authenticated: boolean
    codeRequired?: boolean
}

export const adminApi = {
    login: (password: string, code?: string) => adminRequest('/admin/login', 'POST', code ? { password, code } : { password }),

    logout: () => adminRequest('/admin/logout', 'POST'),

    me: (): Promise<AdminSession> =>
        request<AdminSession>(`/admin/me?_=${Date.now()}`, {
            credentials: 'include',
            cache: 'no-store',
        }).catch((error) => {
            if (error instanceof ApiError && error.status === 401) return { authenticated: false }
            throw error
        }),

    fetchSummoner: (data: FetchSummonerData) => adminRequest('/admin/summoners/fetch', 'POST', data),

    createSummoner: (data: any) => adminRequest('/admin/summoners', 'POST', data),

    getSummoners: (params: AdminSummonersParams) =>
        adminRequest(withQuery('/admin/summoners', { ...params, search: params.search?.trim() })),

    exportSummonersUrl: (params: Omit<AdminSummonersParams, 'page' | 'limit'>) =>
        `${API_URL}/admin/export/summoners?${toQueryString({ ...params, search: params.search?.trim() })}`,

    assignPlayer: (summonerId: string, playerId: number | null) =>
        adminRequest(apiPath`/admin/summoners/${summonerId}`, 'PATCH', { playerId }),

    deleteSummoner: (summonerId: string) => adminRequest(apiPath`/admin/summoners/${summonerId}`, 'DELETE'),

    searchPlayers: (search: string) => adminRequest(withQuery('/admin/players', { search, limit: 20 })),

    searchPlayersBySource: (search: string, source: 'manual' | 'fandom') =>
        adminRequest(withQuery('/admin/players', { search, limit: 20, source })),

    getManualPlayers: (params: ManualPlayersParams) => adminRequest(withQuery('/admin/manual-players', params)),

    exportPlayersUrl: (params: Omit<ManualPlayersParams, 'page' | 'limit'>) => `${API_URL}/admin/export/players?${toQueryString(params)}`,

    uploadPlayerImage: (file: File) => {
        const formData = new FormData()
        formData.append('file', file)

        return request('/admin/player-images', {
            method: 'POST',
            credentials: 'include',
            body: formData,
        })
    },

    createManualPlayer: (data: any) => adminRequest('/admin/manual-players', 'POST', data),

    updateManualPlayer: (id: number, data: any) => adminRequest(apiPath`/admin/manual-players/${id}`, 'PATCH', data),

    deleteManualPlayer: (id: number) => adminRequest(apiPath`/admin/manual-players/${id}`, 'DELETE'),

    setPlayerWomenLeague: (id: number, womenLeague: boolean) =>
        adminRequest(apiPath`/admin/players/${id}/women-league`, 'PATCH', { womenLeague }),

    mergeManualPlayer: (id: number, targetPlayerId: number) =>
        adminRequest(apiPath`/admin/manual-players/${id}/merge`, 'POST', { targetPlayerId }),

    getPentakills: (params: { page?: number; limit?: number; search?: string }) => adminRequest(withQuery('/admin/pentakills', params)),

    getPentakillVideos: (params: { page?: number; limit?: number; search?: string }) =>
        adminRequest(withQuery('/admin/pentakill-videos', params)),

    createPentakillVideo: (data: { playerId: number; championId: number; url: string }) =>
        adminRequest('/admin/pentakill-videos', 'POST', data),

    updatePentakillVideo: (id: number, data: { playerId: number; championId: number; url: string }) =>
        adminRequest(apiPath`/admin/pentakill-videos/${id}`, 'PATCH', data),

    deletePentakillVideo: (id: number) => adminRequest(apiPath`/admin/pentakill-videos/${id}`, 'DELETE'),

    getSeasons: () => adminRequest('/admin/seasons'),

    createSeason: (data: { name: string; order: number }) => adminRequest('/admin/seasons', 'POST', data),

    updateSeason: (id: number, data: { name: string; order: number }) => adminRequest(apiPath`/admin/seasons/${id}`, 'PATCH', data),

    createSplit: (data: { seasonId: number; name?: string | null; order: number }) => adminRequest('/admin/splits', 'POST', data),

    updateSplit: (id: number, data: { name?: string | null; order: number }) => adminRequest(apiPath`/admin/splits/${id}`, 'PATCH', data),

    setCurrentSplit: (id: number) => adminRequest(apiPath`/admin/splits/${id}/current`, 'POST'),

    upsertSplitRegionWindow: (data: { splitId: number; regionCode: string; endAt?: string | null }) =>
        adminRequest('/admin/split-region-windows', 'POST', data),

    getProfileRequests: (params: { page?: number; limit?: number; status?: ProfileRequestStatus }) =>
        adminRequest<{ data: ProfileRequest[]; pagination: { total: number; totalPages: number } }>(
            withQuery('/admin/profile-requests', params),
        ),

    updateProfileRequestStatus: (id: number, status: ProfileRequestStatus) =>
        adminRequest<ProfileRequest>(apiPath`/admin/profile-requests/${id}`, 'PATCH', { status }),
}

export const api = {
    createProfileRequest: (data: ProfileRequestInput) =>
        request<{ success: true; id: number }>('/profile-requests', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data),
        }),

    // Pro Players
    players: (params: PlayerListFilters) => call(client.players.$get({ query: queryParams(params) })),
    player: (slug: string) => call(client.players[':slug'].$get({ param: { slug: segment(slug) } })),
    playerOverview: (slug: string) => call(client.players[':slug'].overview.$get({ param: { slug: segment(slug) } })),
    playerPentakills: (slug: string) => call(client.players[':slug'].pentakills.$get({ param: { slug: segment(slug) } })),
    playerRecords: (slug: string) => call(client.players[':slug'].records.$get({ param: { slug: segment(slug) } })),
    playerStats: (slug: string) => call(client.players[':slug'].stats.$get({ param: { slug: segment(slug) } })),

    // Teams & Leagues
    leagues: (params?: any) => request(withQuery('/leagues', params)),
    league: (slug: string) => request(apiPath`/leagues/${slug}`),
    teams: (params?: any) => request(withQuery('/teams', params)),
    countries: (params?: any) => request(withQuery('/countries', params)),
    team: (slug: string) => request(apiPath`/teams/${slug}`),

    // Live Game
    liveGame: (region: string, gameName: string, tagLine: string) => request(withQuery('/live/check', { gameName, tagLine, region })),
    playerLiveGame: (slug: string) => request(apiPath`/live/player/${slug}`),

    // Leaderboard & Search
    leaderboard: (params: LeaderboardQuery) => call(client.leaderboard.$get({ query: queryParams(params) })),
    ghosts: (params: any) => request(`/ghosts?${new URLSearchParams(params)}`),
    streams: (params?: StreamQuery) => call(client.streams.$get({ query: queryParams(params) })),
    search: (query: string) => call(client.search.$get({ query: { q: query } })),
    popularChampions: (limit: number) => call(client['champion-stats'].popular.$get({ query: queryParams({ limit }) })),

    // Probuilds
    probuilds: (params: ProbuildQuery) => call(client.probuilds.$get({ query: queryParams(params) })),
    pentakillVideos: (params: { player?: string; page?: number; limit?: number }) => request(withQuery('/pentakills/videos', params)),
    probuildDetail: (matchId: string) => call(client.probuilds[':matchId'].$get({ param: { matchId: segment(matchId) } })),
    probuildPatches: () => call(client.probuilds.patches.$get()),

    // Esports
    esportsSchedule: () => request<EsportsSchedule>('/esports/schedule'),
    esportsMatch: (matchId: string) => request<EsportsMatch>(apiPath`/esports/matches/${matchId}`),
    esportsTimeline: (gameId: string) => request<EsportsGoldPoint[]>(apiPath`/esports/games/${gameId}/timeline`),
    esportsTournaments: () => request<EsportsLeagueTournaments[]>('/esports/tournaments'),
    esportsStandings: (tournamentId: string) => request<EsportsStandings>(apiPath`/esports/tournaments/${tournamentId}/standings`),

    getMeta: (path: string) => call(client.meta.$get({ query: { path } })),
}

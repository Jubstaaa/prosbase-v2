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
import type { ClientResponse, InferRequestType, InferResponseType, parseResponse } from 'hono/client'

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

export function toQueryString(params?: object) {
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

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
    return parseBody<T>(await fetch(`${API_URL}${path}`, init))
}

const client = hc<AppType>(API_URL)
// The admin session lives in a cookie, which a cross-origin fetch only sends when asked to.
const adminClient = hc<AppType>(API_URL, { init: { credentials: 'include' } }).admin

// The body of the call's success responses, as the API route declares it.
type SuccessBody<R extends ClientResponse<unknown>> = Awaited<ReturnType<typeof parseResponse<R>>>

async function call<R extends ClientResponse<unknown>>(response: Promise<R>): Promise<SuccessBody<R>> {
    return parseBody<SuccessBody<R>>(await response)
}

// pages/dashboard/players.tsx is being split elsewhere and still reads these responses in shapes
// they do not have (`pagination` on /teams, which sends `meta`). Other callers annotate with the
// exported response types; drop this once that page reads the typed responses.
function untypedForPlayersPage<T>(response: Promise<T>): Promise<any> {
    return response
}

interface ListParams {
    page?: number
    limit?: number
    search?: string
}

interface AdminSummonersParams {
    page?: number
    limit?: number
    search?: string
    unassigned?: boolean
    region?: string
}

interface ManualPlayersParams {
    page?: number
    limit?: number
    search?: string
    source?: 'manual' | 'fandom' | 'all'
    accounts?: 'with' | 'without'
}

type ManualPlayerInput = InferRequestType<(typeof adminClient)['manual-players']['$post']>['json']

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
    login: (password: string, code?: string) => call(adminClient.login.$post({ json: code ? { password, code } : { password } })),

    logout: () => call(adminClient.logout.$post()),

    me: (): Promise<AdminSession> =>
        request<AdminSession>(`/admin/me?_=${Date.now()}`, {
            credentials: 'include',
            cache: 'no-store',
        }).catch((error) => {
            if (error instanceof ApiError && error.status === 401) return { authenticated: false }
            throw error
        }),

    fetchSummoner: (data: InferRequestType<typeof adminClient.summoners.fetch.$post>['json']) =>
        call(adminClient.summoners.fetch.$post({ json: data })),

    createSummoner: (data: InferRequestType<typeof adminClient.summoners.$post>['json']) =>
        call(adminClient.summoners.$post({ json: data })),

    getSummoners: (params: AdminSummonersParams) =>
        call(adminClient.summoners.$get({ query: queryParams({ ...params, search: params.search?.trim() }) })),

    exportSummonersUrl: (params: Omit<AdminSummonersParams, 'page' | 'limit'>) =>
        `${API_URL}/admin/export/summoners?${toQueryString({ ...params, search: params.search?.trim() })}`,

    assignPlayer: (summonerId: string, playerId: number | null) =>
        call(adminClient.summoners[':id'].$patch({ param: { id: segment(summonerId) }, json: { playerId } })),

    deleteSummoner: (summonerId: string) => call(adminClient.summoners[':id'].$delete({ param: { id: segment(summonerId) } })),

    searchPlayers: (search: string) => call(adminClient.players.$get({ query: queryParams({ search, limit: 20 }) })),

    searchPlayersBySource: (search: string, source: 'manual' | 'fandom') =>
        call(adminClient.players.$get({ query: queryParams({ search, limit: 20, source }) })),

    getManualPlayers: (params: ManualPlayersParams) =>
        untypedForPlayersPage(call(adminClient['manual-players'].$get({ query: queryParams(params) }))),

    exportPlayersUrl: (params: Omit<ManualPlayersParams, 'page' | 'limit'>) => `${API_URL}/admin/export/players?${toQueryString(params)}`,

    // Multipart: the typed client only builds a form body for routes that validate one.
    uploadPlayerImage: (file: File) => {
        const formData = new FormData()
        formData.append('file', file)

        return request<InferResponseType<(typeof adminClient)['player-images']['$post'], 201>>('/admin/player-images', {
            method: 'POST',
            credentials: 'include',
            body: formData,
        })
    },

    createManualPlayer: (data: ManualPlayerInput) => call(adminClient['manual-players'].$post({ json: data })),

    updateManualPlayer: (id: number, data: ManualPlayerInput) =>
        call(adminClient['manual-players'][':id'].$patch({ param: { id: segment(id) }, json: data })),

    deleteManualPlayer: (id: number) => call(adminClient['manual-players'][':id'].$delete({ param: { id: segment(id) } })),

    setPlayerWomenLeague: (id: number, womenLeague: boolean) =>
        call(adminClient.players[':id']['women-league'].$patch({ param: { id: segment(id) }, json: { womenLeague } })),

    mergeManualPlayer: (id: number, targetPlayerId: number) =>
        call(adminClient['manual-players'][':id'].merge.$post({ param: { id: segment(id) }, json: { targetPlayerId } })),

    getPentakills: (params: { page?: number; limit?: number; search?: string }) =>
        call(adminClient.pentakills.$get({ query: queryParams(params) })),

    getPentakillVideos: (params: { page?: number; limit?: number; search?: string }) =>
        call(adminClient['pentakill-videos'].$get({ query: queryParams(params) })),

    createPentakillVideo: (data: { playerId: number; championId: number; url: string }) =>
        call(adminClient['pentakill-videos'].$post({ json: data })),

    updatePentakillVideo: (id: number, data: { playerId: number; championId: number; url: string }) =>
        call(adminClient['pentakill-videos'][':id'].$patch({ param: { id: segment(id) }, json: data })),

    deletePentakillVideo: (id: number) => call(adminClient['pentakill-videos'][':id'].$delete({ param: { id: segment(id) } })),

    getSeasons: () => call(adminClient.seasons.$get()),

    createSeason: (data: { name: string; order: number }) => call(adminClient.seasons.$post({ json: data })),

    updateSeason: (id: number, data: { name: string; order: number }) =>
        call(adminClient.seasons[':id'].$patch({ param: { id: segment(id) }, json: data })),

    createSplit: (data: { seasonId: number; name?: string | null; order: number }) => call(adminClient.splits.$post({ json: data })),

    updateSplit: (id: number, data: { name?: string | null; order: number }) =>
        call(adminClient.splits[':id'].$patch({ param: { id: segment(id) }, json: data })),

    setCurrentSplit: (id: number) => call(adminClient.splits[':id'].current.$post({ param: { id: segment(id) } })),

    upsertSplitRegionWindow: (data: { splitId: number; regionCode: string; endAt?: string | null }) =>
        call(adminClient['split-region-windows'].$post({ json: data })),

    getProfileRequests: (params: { page?: number; limit?: number; status?: ProfileRequestStatus }) =>
        call(adminClient['profile-requests'].$get({ query: queryParams(params) })),

    updateProfileRequestStatus: (id: number, status: ProfileRequestStatus) =>
        call(adminClient['profile-requests'][':id'].$patch({ param: { id: segment(id) }, json: { status } })),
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
    leagues: (params: ListParams = {}) => call(client.leagues.$get({ query: queryParams(params) })),
    league: (slug: string) => call(client.leagues[':slug'].$get({ param: { slug: segment(slug) } })),
    teams: (params: ListParams & { league?: string } = {}) =>
        untypedForPlayersPage(call(client.teams.$get({ query: queryParams(params) }))),
    countries: (params: ListParams = {}) => untypedForPlayersPage(call(client.countries.$get({ query: queryParams(params) }))),
    team: (slug: string) => call(client.teams[':slug'].$get({ param: { slug: segment(slug) } })),

    // Live Game
    liveGame: (region: string, gameName: string, tagLine: string) => call(client.live.check.$get({ query: { gameName, tagLine, region } })),
    playerLiveGame: (slug: string) => call(client.live.player[':slug'].$get({ param: { slug: segment(slug) } })),

    // Leaderboard & Search
    leaderboard: (params: LeaderboardQuery) => call(client.leaderboard.$get({ query: queryParams(params) })),
    ghosts: (params: ListParams & { region?: string }) => call(client.ghosts.$get({ query: queryParams(params) })),
    streams: (params?: StreamQuery) => call(client.streams.$get({ query: queryParams(params) })),
    search: (query: string) => call(client.search.$get({ query: { q: query } })),
    popularChampions: (limit: number) => call(client['champion-stats'].popular.$get({ query: queryParams({ limit }) })),

    // Probuilds
    probuilds: (params: ProbuildQuery) => call(client.probuilds.$get({ query: queryParams(params) })),
    pentakillVideos: (params: { player?: string; page?: number; limit?: number }) =>
        call(client.pentakills.videos.$get({ query: queryParams(params) })),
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

// What a call resolves to, for components that keep a response in state or pass it down.
export type ApiResult<K extends keyof typeof api> = Awaited<ReturnType<(typeof api)[K]>>
export type AdminApiResult<K extends keyof typeof adminApi> = Awaited<ReturnType<(typeof adminApi)[K]>>
export type TeamListPage = InferResponseType<typeof client.teams.$get, 200>
export type CountryList = InferResponseType<typeof client.countries.$get, 200>

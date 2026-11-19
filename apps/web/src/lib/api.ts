import type {
    CursorResponse,
    DataFreshness,
    EsportsGoldPoint,
    EsportsLeagueTournaments,
    EsportsMatch,
    EsportsSchedule,
    EsportsStandings,
    LeaderboardQuery,
    LeaderboardResponse,
    LiveStream,
    PaginatedResponse,
    PlayerListFilters,
    PlayerListRow,
    PlayerOverview,
    PlayerProfile,
    PopularChampion,
    ProbuildDetail,
    ProbuildListRow,
    ProbuildQuery,
    RouteMeta,
    SearchResults,
    StreamQuery,
} from '@prosbase/types'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api'

export function toQueryString(params?: Record<string, any>) {
    if (!params) return ''

    const queryParams = new URLSearchParams()

    for (const [key, value] of Object.entries(params)) {
        if (value === undefined || value === null || value === '') continue

        if (Array.isArray(value)) {
            if (value.length === 0) continue
            queryParams.set(key, value.join(','))
            continue
        }

        queryParams.set(key, String(value))
    }

    return queryParams.toString()
}

export class ApiError extends Error {
    constructor(
        message: string,
        readonly status: number,
    ) {
        super(message)
        this.name = 'ApiError'
    }
}

export function getErrorMessage(error: unknown, fallback: string) {
    return error instanceof ApiError ? error.message : fallback
}

export async function request<T = any>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${API_URL}${path}`, init)
    const body = await res.json().catch(() => null)

    if (!res.ok) throw new ApiError(body?.error || `Request failed with status ${res.status}`, res.status)

    return body as T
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

    assignPlayer: (summonerId: string, playerId: number | null) => adminRequest(`/admin/summoners/${summonerId}`, 'PATCH', { playerId }),

    deleteSummoner: (summonerId: string) => adminRequest(`/admin/summoners/${summonerId}`, 'DELETE'),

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

    updateManualPlayer: (id: number, data: any) => adminRequest(`/admin/manual-players/${id}`, 'PATCH', data),

    deleteManualPlayer: (id: number) => adminRequest(`/admin/manual-players/${id}`, 'DELETE'),

    setPlayerWomenLeague: (id: number, womenLeague: boolean) => adminRequest(`/admin/players/${id}/women-league`, 'PATCH', { womenLeague }),

    mergeManualPlayer: (id: number, targetPlayerId: number) =>
        adminRequest(`/admin/manual-players/${id}/merge`, 'POST', { targetPlayerId }),

    getPentakills: (params: { page?: number; limit?: number; search?: string }) => adminRequest(withQuery('/admin/pentakills', params)),

    getPentakillVideos: (params: { page?: number; limit?: number; search?: string }) =>
        adminRequest(withQuery('/admin/pentakill-videos', params)),

    createPentakillVideo: (data: { playerId: number; championId: number; url: string }) =>
        adminRequest('/admin/pentakill-videos', 'POST', data),

    updatePentakillVideo: (id: number, data: { playerId: number; championId: number; url: string }) =>
        adminRequest(`/admin/pentakill-videos/${id}`, 'PATCH', data),

    deletePentakillVideo: (id: number) => adminRequest(`/admin/pentakill-videos/${id}`, 'DELETE'),

    getSeasons: () => adminRequest('/admin/seasons'),

    createSeason: (data: { name: string; order: number }) => adminRequest('/admin/seasons', 'POST', data),

    updateSeason: (id: number, data: { name: string; order: number }) => adminRequest(`/admin/seasons/${id}`, 'PATCH', data),

    createSplit: (data: { seasonId: number; name?: string | null; order: number }) => adminRequest('/admin/splits', 'POST', data),

    updateSplit: (id: number, data: { name?: string | null; order: number }) => adminRequest(`/admin/splits/${id}`, 'PATCH', data),

    setCurrentSplit: (id: number) => adminRequest(`/admin/splits/${id}/current`, 'POST'),

    upsertSplitRegionWindow: (data: { splitId: number; regionCode: string; endAt?: string | null }) =>
        adminRequest('/admin/split-region-windows', 'POST', data),

    getProfileRequests: (params: { page?: number; limit?: number; status?: ProfileRequestStatus }) =>
        adminRequest<{ data: ProfileRequest[]; pagination: { total: number; totalPages: number } }>(
            withQuery('/admin/profile-requests', params),
        ),

    updateProfileRequestStatus: (id: number, status: ProfileRequestStatus) =>
        adminRequest<ProfileRequest>(`/admin/profile-requests/${id}`, 'PATCH', { status }),
}

export const api = {
    createProfileRequest: (data: ProfileRequestInput) =>
        request<{ success: true; id: number }>('/profile-requests', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data),
        }),

    // Pro Players
    players: (params: PlayerListFilters) => request<CursorResponse<PlayerListRow>>(withQuery('/players', params)),
    player: (slug: string) => request<PlayerProfile>(`/players/${slug}`),
    playerOverview: (slug: string) => request<PlayerOverview>(`/players/${slug}/overview`),
    playerPentakills: (slug: string) => request(`/players/${slug}/pentakills`),
    playerRecords: (slug: string) => request(`/players/${slug}/records`),
    playerStats: (slug: string) => request(`/players/${slug}/stats`),

    // Teams & Leagues
    leagues: (params?: any) => request(withQuery('/leagues', params)),
    league: (slug: string) => request(`/leagues/${slug}`),
    teams: (params?: any) => request(withQuery('/teams', params)),
    countries: (params?: any) => request(withQuery('/countries', params)),
    team: (slug: string) => request(`/teams/${slug}`),

    // Live Game
    liveGame: (region: string, gameName: string, tagLine: string) =>
        request(`/live/check?gameName=${encodeURIComponent(gameName)}&tagLine=${encodeURIComponent(tagLine)}&region=${region}`),
    playerLiveGame: (slug: string) => request(`/live/player/${slug}`),

    // Leaderboard & Search
    leaderboard: (params: LeaderboardQuery) => request<LeaderboardResponse>(withQuery('/leaderboard', params)),
    ghosts: (params: any) => request(`/ghosts?${new URLSearchParams(params)}`),
    streams: (params?: StreamQuery) => request<PaginatedResponse<LiveStream>>(withQuery('/streams', params)),
    search: (query: string) => request<SearchResults>(`/search?q=${encodeURIComponent(query)}`),
    popularChampions: (limit: number) =>
        request<{ data: PopularChampion[]; meta?: { freshness?: DataFreshness } }>(`/champion-stats/popular?limit=${limit}`),

    // Probuilds
    probuilds: (params: ProbuildQuery) => request<CursorResponse<ProbuildListRow>>(withQuery('/probuilds', params)),
    pentakillVideos: (params: { player?: string; page?: number; limit?: number }) => request(withQuery('/pentakills/videos', params)),
    probuildDetail: (matchId: string) => request<ProbuildDetail>(`/probuilds/${matchId}`),
    probuildPatches: () => request<string[]>('/probuilds/patches'),

    // Esports
    esportsSchedule: () => request<EsportsSchedule>('/esports/schedule'),
    esportsMatch: (matchId: string) => request<EsportsMatch>(`/esports/matches/${matchId}`),
    esportsTimeline: (gameId: string) => request<EsportsGoldPoint[]>(`/esports/games/${gameId}/timeline`),
    esportsTournaments: () => request<EsportsLeagueTournaments[]>('/esports/tournaments'),
    esportsStandings: (tournamentId: string) => request<EsportsStandings>(`/esports/tournaments/${tournamentId}/standings`),

    getMeta: (path: string) => request<RouteMeta>(`/meta?path=${encodeURIComponent(path)}`),
}

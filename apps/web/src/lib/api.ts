import type {
    DataFreshness,
    EsportsGoldPoint,
    EsportsLeagueTournaments,
    EsportsMatch,
    EsportsSchedule,
    EsportsStandings,
    PopularChampion,
    SearchResults,
} from '@prosbase/types'

// Shape shared by the paginated list endpoints. Typing it lets pages read meta.freshness
// (and meta.version) without the response collapsing to `{}` through useInfiniteQuery.
interface ListMeta {
    page: number
    limit: number
    total: number
    totalPages: number
    hasNextPage: boolean
    hasPrevPage: boolean
    version?: string
    nextCursor?: string | null
    freshness?: DataFreshness | null
}

interface ListResponse<T = any> {
    data: T[]
    meta?: ListMeta
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api'

function toQueryString(params?: Record<string, any>) {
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

async function fetchJson(url: string, init?: RequestInit) {
    const res = await fetch(url, init)
    const data = await res.json()

    if (!res.ok) {
        const error = new Error(data?.error || `Request failed with status ${res.status}`) as Error & { status?: number }
        error.status = res.status
        throw error
    }

    return data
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

export const adminApi = {
    login: (password: string) =>
        fetch(`${API_URL}/admin/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ password }),
        }).then(res => res.json()),

    logout: () =>
        fetch(`${API_URL}/admin/logout`, {
            method: 'POST',
            credentials: 'include',
        }).then(res => res.json()),

    me: () =>
        fetch(`${API_URL}/admin/me?_=${Date.now()}`, {
            credentials: 'include',
            cache: 'no-store',
        }).then(res => res.json()),

    fetchSummoner: (data: FetchSummonerData) =>
        fetch(`${API_URL}/admin/summoners/fetch`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(data),
        }).then(res => res.json()),

    createSummoner: (data: any) =>
        fetch(`${API_URL}/admin/summoners`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(data),
        }).then(res => res.json()),

    getSummoners: (params: AdminSummonersParams) =>
        fetch(`${API_URL}/admin/summoners?${toQueryString({ ...params, search: params.search?.trim() })}`, {
            credentials: 'include',
        }).then(res => res.json()),

    exportSummonersUrl: (params: Omit<AdminSummonersParams, 'page' | 'limit'>) =>
        `${API_URL}/admin/export/summoners?${toQueryString({ ...params, search: params.search?.trim() })}`,

    assignPlayer: (summonerId: string, playerId: number | null) =>
        fetch(`${API_URL}/admin/summoners/${summonerId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ playerId }),
        }).then(res => res.json()),

    deleteSummoner: (summonerId: string) =>
        fetch(`${API_URL}/admin/summoners/${summonerId}`, {
            method: 'DELETE',
            credentials: 'include',
        }).then(res => res.json()),

    searchPlayers: (search: string) =>
        fetch(`${API_URL}/admin/players?search=${encodeURIComponent(search)}&limit=20`, {
            credentials: 'include',
        }).then(res => res.json()),

    searchPlayersBySource: (search: string, source: 'manual' | 'fandom') =>
        fetch(`${API_URL}/admin/players?search=${encodeURIComponent(search)}&limit=20&source=${source}`, {
            credentials: 'include',
        }).then(res => res.json()),

    getManualPlayers: (params: ManualPlayersParams) => {
        const q = toQueryString(params)
        return fetch(`${API_URL}/admin/manual-players?${q}`, {
            credentials: 'include',
        }).then(res => res.json())
    },

    exportPlayersUrl: (params: Omit<ManualPlayersParams, 'page' | 'limit'>) =>
        `${API_URL}/admin/export/players?${toQueryString(params)}`,

    uploadPlayerImage: async (file: File) => {
        const formData = new FormData()
        formData.append('file', file)

        return fetchJson(`${API_URL}/admin/player-images`, {
            method: 'POST',
            credentials: 'include',
            body: formData,
        })
    },

    createManualPlayer: (data: any) =>
        fetchJson(`${API_URL}/admin/manual-players`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(data),
        }),

    updateManualPlayer: (id: number, data: any) =>
        fetchJson(`${API_URL}/admin/manual-players/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(data),
        }),

    deleteManualPlayer: (id: number) =>
        fetchJson(`${API_URL}/admin/manual-players/${id}`, {
            method: 'DELETE',
            credentials: 'include',
        }),

    setPlayerWomenLeague: (id: number, womenLeague: boolean) =>
        fetchJson(`${API_URL}/admin/players/${id}/women-league`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ womenLeague }),
        }),

    mergeManualPlayer: (id: number, targetPlayerId: number) =>
        fetchJson(`${API_URL}/admin/manual-players/${id}/merge`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ targetPlayerId }),
        }),

    getPentakills: (params: { page?: number; limit?: number; search?: string }) => {
        const q = toQueryString(params)
        return fetch(`${API_URL}/admin/pentakills?${q}`, {
            credentials: 'include',
        }).then(res => res.json())
    },

    getPentakillVideos: (params: { page?: number; limit?: number; search?: string }) => {
        const q = toQueryString(params)
        return fetch(`${API_URL}/admin/pentakill-videos?${q}`, {
            credentials: 'include',
        }).then(res => res.json())
    },

    createPentakillVideo: (data: { playerId: number; championId: number; url: string }) =>
        fetch(`${API_URL}/admin/pentakill-videos`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(data),
        }).then(res => res.json()),

    updatePentakillVideo: (id: number, data: { playerId: number; championId: number; url: string }) =>
        fetch(`${API_URL}/admin/pentakill-videos/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(data),
        }).then(res => res.json()),

    deletePentakillVideo: (id: number) =>
        fetch(`${API_URL}/admin/pentakill-videos/${id}`, {
            method: 'DELETE',
            credentials: 'include',
        }).then(res => res.json()),

    getSeasons: () =>
        fetch(`${API_URL}/admin/seasons`, {
            credentials: 'include',
        }).then(res => res.json()),

    createSeason: (data: { name: string; order: number }) =>
        fetch(`${API_URL}/admin/seasons`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(data),
        }).then(res => res.json()),

    updateSeason: (id: number, data: { name: string; order: number }) =>
        fetch(`${API_URL}/admin/seasons/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(data),
        }).then(res => res.json()),

    createSplit: (data: { seasonId: number; name?: string | null; order: number }) =>
        fetch(`${API_URL}/admin/splits`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(data),
        }).then(res => res.json()),

    updateSplit: (id: number, data: { name?: string | null; order: number }) =>
        fetch(`${API_URL}/admin/splits/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(data),
        }).then(res => res.json()),

    setCurrentSplit: (id: number) =>
        fetch(`${API_URL}/admin/splits/${id}/current`, {
            method: 'POST',
            credentials: 'include',
        }).then(res => res.json()),

    upsertSplitRegionWindow: (data: { splitId: number; regionCode: string; endAt?: string | null }) =>
        fetch(`${API_URL}/admin/split-region-windows`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(data),
        }).then(res => res.json()),

    getProfileRequests: (params: { page?: number; limit?: number; status?: ProfileRequestStatus }) =>
        fetchJson(`${API_URL}/admin/profile-requests?${toQueryString(params)}`, {
            credentials: 'include',
        }) as Promise<{ data: ProfileRequest[]; pagination: { total: number; totalPages: number } }>,

    updateProfileRequestStatus: (id: number, status: ProfileRequestStatus) =>
        fetchJson(`${API_URL}/admin/profile-requests/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ status }),
        }) as Promise<ProfileRequest>,
}

export const api = {
    createProfileRequest: (data: ProfileRequestInput) =>
        fetchJson(`${API_URL}/profile-requests`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data),
        }) as Promise<{ success: true; id: number }>,

    // Pro Players
    players: (params: any) => {
        const q = toQueryString(params)
        return fetch(`${API_URL}/players?${q}`).then(res => res.json())
    },
    player: (slug: string) => fetchJson(`${API_URL}/players/${slug}`),
    playerOverview: (slug: string) => fetchJson(`${API_URL}/players/${slug}/overview`),
    playerPentakills: (slug: string) => fetchJson(`${API_URL}/players/${slug}/pentakills`),
    playerRecords: (slug: string) => fetchJson(`${API_URL}/players/${slug}/records`),
    playerStats: (slug: string) => fetchJson(`${API_URL}/players/${slug}/stats`),

    // Teams & Leagues
    leagues: (params?: any) => {
        const q = toQueryString(params)
        return fetch(`${API_URL}/leagues${q ? `?${q}` : ''}`).then(res => res.json())
    },
    league: (slug: string) => fetch(`${API_URL}/leagues/${slug}`).then(res => res.json()),
    teams: (params?: any) => {
        const q = toQueryString(params)
        return fetch(`${API_URL}/teams${q ? `?${q}` : ''}`).then(res => res.json())
    },
    countries: (params?: any) => {
        const q = toQueryString(params)
        return fetch(`${API_URL}/countries${q ? `?${q}` : ''}`).then(res => res.json())
    },
    team: (slug: string) => fetch(`${API_URL}/teams/${slug}`).then(res => res.json()),

    // Live Game
    liveGame: (region: string, gameName: string, tagLine: string) =>
        fetchJson(`${API_URL}/live/check?gameName=${encodeURIComponent(gameName)}&tagLine=${encodeURIComponent(tagLine)}&region=${region}`),
    playerLiveGame: (slug: string) =>
        fetchJson(`${API_URL}/live/player/${slug}`),

    // Leaderboard & Search
    leaderboard: (params: any): Promise<ListResponse> => {
        const q = toQueryString(params)
        return fetch(`${API_URL}/leaderboard?${q}`).then(res => res.json())
    },
    ghosts: (params: any) => {
        const q = new URLSearchParams(params).toString()
        return fetch(`${API_URL}/ghosts?${q}`).then(res => res.json())
    },
    streams: (params?: any) => {
        const q = params ? new URLSearchParams(params).toString() : ''
        return fetch(`${API_URL}/streams${q ? `?${q}` : ''}`).then(res => res.json())
    },
    search: (query: string): Promise<SearchResults> =>
        fetch(`${API_URL}/search?q=${encodeURIComponent(query)}`).then(res => res.json()),
    popularChampions: (limit: number): Promise<{ data: PopularChampion[]; meta?: { freshness?: DataFreshness } }> =>
        fetch(`${API_URL}/champion-stats/popular?limit=${limit}`).then(res => res.json()),

    // Probuilds
    probuilds: (params: any) => {
        const q = toQueryString(params)
        return fetch(`${API_URL}/probuilds?${q}`).then(res => res.json())
    },
    pentakillVideos: (params: { player?: string; page?: number; limit?: number }) => {
        const q = toQueryString(params)
        return fetch(`${API_URL}/pentakills/videos?${q}`).then(res => res.json())
    },
    probuildDetail: (matchId: string) =>
        fetch(`${API_URL}/probuilds/${matchId}`).then(res => res.json()),
    probuildPatches: (): Promise<string[]> =>
        fetch(`${API_URL}/probuilds/patches`).then(res => res.json()),

    // Esports
    esportsSchedule: (): Promise<EsportsSchedule> =>
        fetchJson(`${API_URL}/esports/schedule`),
    esportsMatch: (matchId: string): Promise<EsportsMatch> =>
        fetchJson(`${API_URL}/esports/matches/${matchId}`),
    esportsTimeline: (gameId: string): Promise<EsportsGoldPoint[]> =>
        fetchJson(`${API_URL}/esports/games/${gameId}/timeline`),
    esportsTournaments: (): Promise<EsportsLeagueTournaments[]> =>
        fetchJson(`${API_URL}/esports/tournaments`),
    esportsStandings: (tournamentId: string): Promise<EsportsStandings> =>
        fetchJson(`${API_URL}/esports/tournaments/${tournamentId}/standings`),

    getMeta: (path: string): Promise<import('@prosbase/types').RouteMeta> =>
        fetchJson(`${API_URL}/meta?path=${encodeURIComponent(path)}`),
}

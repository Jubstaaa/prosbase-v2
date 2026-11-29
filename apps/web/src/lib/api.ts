import type { AppType } from '@prosbase/api'
import type {
    LeaderboardQuery,
    PlayerListFilters,
    ProbuildQuery,
    StreamQuery,
} from '@prosbase/shared/player'
import type {
    ClientResponse,
    InferRequestType,
    InferResponseType,
    parseResponse,
} from 'hono/client'

import { hc } from 'hono/client'

export const API_URL =
    import.meta.env.VITE_API_URL || 'http://localhost:3001/api'

export class ApiError extends Error {
    constructor(
        message: string,
        readonly status: number,
        options?: ErrorOptions
    ) {
        super(message, options)
        this.name = 'ApiError'
    }
}

export function getErrorMessage(error: unknown, fallback: string) {
    return error instanceof ApiError ? error.message : fallback
}

export function isNotFound(error: unknown): boolean {
    return error instanceof ApiError && error.status === 404
}

export function toQueryString(params?: object) {
    return new URLSearchParams(compactQuery(params)).toString()
}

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

async function parseBody<T>(
    res: Pick<Response, 'json' | 'ok' | 'status'>
): Promise<T> {
    let body: unknown
    try {
        body = await res.json()
    } catch (error) {
        if (!res.ok)
            throw new ApiError(
                `Request failed with status ${res.status}`,
                res.status,
                { cause: error }
            )
        throw new ApiError(
            'The server sent a response that could not be read',
            res.status,
            { cause: error }
        )
    }

    if (!res.ok)
        throw new ApiError(
            (body as null | { error?: string })?.error ||
                `Request failed with status ${res.status}`,
            res.status
        )

    return body as T
}

function queryParams<T extends object>(params?: T) {
    return compactQuery(params) as { [K in keyof T]?: string }
}

function segment(value: number | string): string {
    const text = String(value)
    if (text === '' || text === '.' || text === '..')
        throw new ApiError('Not found', 404)
    return encodeURIComponent(text)
}

const client = hc<AppType>(API_URL)

const adminClient = hc<AppType>(API_URL, {
    init: { credentials: 'include' },
}).admin

export type ProfileRequestInput = InferRequestType<
    (typeof client)['profile-requests']['$post']
>['json']

export type ProfileRequestStatus = InferRequestType<
    (typeof adminClient)['profile-requests'][':id']['$patch']
>['json']['status']

interface AdminSummonersParams {
    limit?: number | undefined
    page?: number | undefined
    region?: string | undefined
    search?: string | undefined
    unassigned?: boolean | undefined
}

interface ListParams {
    limit?: number | undefined
    page?: number | undefined
    search?: string | undefined
}

type ManualPlayerInput = InferRequestType<
    (typeof adminClient)['manual-players']['$post']
>['json']

interface ManualPlayersParams {
    accounts?: 'with' | 'without' | undefined
    limit?: number | undefined
    page?: number | undefined
    search?: string | undefined
    source?: 'all' | 'fandom' | 'manual' | undefined
}

type SuccessBody<R extends ClientResponse<unknown>> = Awaited<
    ReturnType<typeof parseResponse<R>>
>
async function call<R extends ClientResponse<unknown>>(
    response: Promise<R>
): Promise<SuccessBody<R>> {
    return parseBody<SuccessBody<R>>(await response)
}

const fresh = { init: { cache: 'no-store' } } as const

export const adminApi = {
    assignPlayer: (puuid: string, playerId: null | number) =>
        call(
            adminClient.summoners[':puuid'].$patch({
                json: { playerId },
                param: { puuid: segment(puuid) },
            })
        ),

    createManualPlayer: (data: ManualPlayerInput) =>
        call(adminClient['manual-players'].$post({ json: data })),

    createPentakillVideo: (data: {
        championId: number
        playerId: number
        url: string
    }) => call(adminClient['pentakill-videos'].$post({ json: data })),

    createSeason: (data: { name: string; order: number }) =>
        call(adminClient.seasons.$post({ json: data })),

    createSplit: (data: {
        name?: null | string
        order: number
        seasonId: number
    }) => call(adminClient.splits.$post({ json: data })),

    createSummoner: (
        data: InferRequestType<typeof adminClient.summoners.$post>['json']
    ) => call(adminClient.summoners.$post({ json: data })),

    deleteManualPlayer: (id: number) =>
        call(
            adminClient['manual-players'][':id'].$delete({
                param: { id: segment(id) },
            })
        ),

    deletePentakillVideo: (id: number) =>
        call(
            adminClient['pentakill-videos'][':id'].$delete({
                param: { id: segment(id) },
            })
        ),

    deleteSummoner: (puuid: string) =>
        call(
            adminClient.summoners[':puuid'].$delete({
                param: { puuid: segment(puuid) },
            })
        ),

    exportPlayersUrl: (params: Omit<ManualPlayersParams, 'limit' | 'page'>) =>
        `${API_URL}/admin/export/players?${toQueryString(params)}`,

    exportSummonersUrl: (
        params: Omit<AdminSummonersParams, 'limit' | 'page'>
    ) =>
        `${API_URL}/admin/export/summoners?${toQueryString({ ...params, search: params.search?.trim() })}`,

    fetchSummoner: (
        data: InferRequestType<typeof adminClient.summoners.fetch.$post>['json']
    ) => call(adminClient.summoners.fetch.$post({ json: data })),

    getManualPlayers: (params: ManualPlayersParams) =>
        call(
            adminClient['manual-players'].$get({ query: queryParams(params) })
        ),

    getPentakills: (params: {
        limit?: number | undefined
        page?: number | undefined
        search?: string | undefined
    }) => call(adminClient.pentakills.$get({ query: queryParams(params) })),

    getPentakillVideos: (params: {
        limit?: number | undefined
        page?: number | undefined
        search?: string | undefined
    }) =>
        call(
            adminClient['pentakill-videos'].$get({ query: queryParams(params) })
        ),

    getProfileRequests: (params: {
        limit?: number | undefined
        page?: number | undefined
        status?: ProfileRequestStatus | undefined
    }) =>
        call(
            adminClient['profile-requests'].$get({ query: queryParams(params) })
        ),

    getSeasons: () => call(adminClient.seasons.$get()),

    getSummoners: (params: AdminSummonersParams) =>
        call(
            adminClient.summoners.$get({
                query: queryParams({
                    ...params,
                    search: params.search?.trim(),
                }),
            })
        ),

    login: (password: string, code?: string) =>
        call(
            adminClient.login.$post({
                json: code ? { code, password } : { password },
            })
        ),

    logout: () => call(adminClient.logout.$post()),

    me: () =>
        call(adminClient.me.$get(undefined, fresh)).catch((error: unknown) => {
            if (error instanceof ApiError && error.status === 401)
                return { authenticated: false, codeRequired: undefined }
            throw error
        }),

    mergeManualPlayer: (id: number, targetPlayerId: number) =>
        call(
            adminClient['manual-players'][':id'].merge.$post({
                json: { targetPlayerId },
                param: { id: segment(id) },
            })
        ),

    searchPlayers: (search: string) =>
        call(
            adminClient.players.$get({
                query: queryParams({ limit: 20, search }),
            })
        ),

    searchPlayersBySource: (search: string, source: 'fandom' | 'manual') =>
        call(
            adminClient.players.$get({
                query: queryParams({ limit: 20, search, source }),
            })
        ),

    setCurrentSplit: (id: number) =>
        call(
            adminClient.splits[':id'].current.$post({
                param: { id: segment(id) },
            })
        ),

    setPlayerWomenLeague: (id: number, womenLeague: boolean) =>
        call(
            adminClient.players[':id']['women-league'].$patch({
                json: { womenLeague },
                param: { id: segment(id) },
            })
        ),

    updateManualPlayer: (id: number, data: ManualPlayerInput) =>
        call(
            adminClient['manual-players'][':id'].$patch({
                json: data,
                param: { id: segment(id) },
            })
        ),

    updatePentakillVideo: (
        id: number,
        data: { championId: number; playerId: number; url: string }
    ) =>
        call(
            adminClient['pentakill-videos'][':id'].$patch({
                json: data,
                param: { id: segment(id) },
            })
        ),

    updateProfileRequestStatus: (id: number, status: ProfileRequestStatus) =>
        call(
            adminClient['profile-requests'][':id'].$patch({
                json: { status },
                param: { id: segment(id) },
            })
        ),

    updateSeason: (id: number, data: { name: string; order: number }) =>
        call(
            adminClient.seasons[':id'].$patch({
                json: data,
                param: { id: segment(id) },
            })
        ),

    updateSplit: (id: number, data: { name?: null | string; order: number }) =>
        call(
            adminClient.splits[':id'].$patch({
                json: data,
                param: { id: segment(id) },
            })
        ),

    uploadPlayerImage: (file: File) => {
        const formData = new FormData()
        formData.append('file', file)

        return call(
            adminClient['player-images'].$post(undefined, {
                init: { body: formData },
            })
        )
    },

    upsertSplitRegionWindow: (data: {
        endAt?: null | string
        regionCode: string
        splitId: number
    }) => call(adminClient['split-region-windows'].$post({ json: data })),
}

export const api = {
    countries: (params: ListParams = {}) =>
        call(client.countries.$get({ query: queryParams(params) })),

    createProfileRequest: (data: ProfileRequestInput) =>
        call(client['profile-requests'].$post({ json: data })),
    esportsMatch: (matchId: string) =>
        call(
            client.esports.matches[':matchId'].$get({
                param: { matchId: segment(matchId) },
            })
        ),

    esportsSchedule: () => call(client.esports.schedule.$get()),
    esportsStandings: (tournamentId: string) =>
        call(
            client.esports.tournaments[':tournamentId'].standings.$get({
                param: { tournamentId: segment(tournamentId) },
            })
        ),
    esportsTimeline: (gameId: string) =>
        call(
            client.esports.games[':gameId'].timeline.$get({
                param: { gameId: segment(gameId) },
            })
        ),
    esportsTournaments: () => call(client.esports.tournaments.$get()),

    getMeta: (path: string) => call(client.meta.$get({ query: { path } })),
    ghosts: (params: ListParams & { region?: string }) =>
        call(client.ghosts.$get({ query: queryParams(params) })),

    leaderboard: (params: LeaderboardQuery) =>
        call(client.leaderboard.$get({ query: queryParams(params) })),
    league: (slug: string) =>
        call(client.leagues[':slug'].$get({ param: { slug: segment(slug) } })),

    leagues: (params: ListParams = {}) =>
        call(client.leagues.$get({ query: queryParams(params) })),

    liveGame: (region: string, gameName: string, tagLine: string) =>
        call(client.live.check.$get({ query: { gameName, region, tagLine } })),

    overlayKeyValid: (key: string) =>
        call(client.overlay.verify.$get({ query: { key } }, fresh)),

    overlayState: (key: string) =>
        call(client.overlay.state.$get({ query: { key } }, fresh)),
    pentakillVideos: (params: {
        limit?: number | undefined
        page?: number | undefined
        player?: string | undefined
    }) => call(client.pentakills.videos.$get({ query: queryParams(params) })),
    player: (slug: string) =>
        call(client.players[':slug'].$get({ param: { slug: segment(slug) } })),
    playerLiveGame: (slug: string) =>
        call(
            client.live.player[':slug'].$get({ param: { slug: segment(slug) } })
        ),
    playerOverview: (slug: string) =>
        call(
            client.players[':slug'].overview.$get({
                param: { slug: segment(slug) },
            })
        ),

    playerPentakills: (slug: string) =>
        call(
            client.players[':slug'].pentakills.$get({
                param: { slug: segment(slug) },
            })
        ),
    playerRecords: (slug: string) =>
        call(
            client.players[':slug'].records.$get({
                param: { slug: segment(slug) },
            })
        ),

    players: (params: PlayerListFilters) =>
        call(client.players.$get({ query: queryParams(params) })),
    playerStats: (slug: string) =>
        call(
            client.players[':slug'].stats.$get({
                param: { slug: segment(slug) },
            })
        ),

    popularChampions: (limit: number) =>
        call(
            client['champion-stats'].popular.$get({
                query: queryParams({ limit }),
            })
        ),
    probuildDetail: (matchId: string) =>
        call(
            client.probuilds[':matchId'].$get({
                param: { matchId: segment(matchId) },
            })
        ),
    probuildPatches: () => call(client.probuilds.patches.$get()),

    probuilds: (params: ProbuildQuery) =>
        call(client.probuilds.$get({ query: queryParams(params) })),
    search: (query: string) =>
        call(client.search.$get({ query: { q: query } })),

    streams: (params?: StreamQuery) =>
        call(client.streams.$get({ query: queryParams(params) })),
    team: (slug: string) =>
        call(client.teams[':slug'].$get({ param: { slug: segment(slug) } })),

    teams: (params: ListParams & { league?: string } = {}) =>
        call(client.teams.$get({ query: queryParams(params) })),
}

export type AdminApiResult<K extends keyof typeof adminApi> = Awaited<
    ReturnType<(typeof adminApi)[K]>
>
export type ApiResult<K extends keyof typeof api> = Awaited<
    ReturnType<(typeof api)[K]>
>
export type CountryList = InferResponseType<typeof client.countries.$get, 200>
export type ManualPlayerListPage = InferResponseType<
    (typeof adminClient)['manual-players']['$get'],
    200
>
export type TeamListPage = InferResponseType<typeof client.teams.$get, 200>

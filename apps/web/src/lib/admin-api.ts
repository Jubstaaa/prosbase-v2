import type { InferRequestType, InferResponseType } from 'hono/client'

import {
    adminClient,
    API_URL,
    ApiError,
    call,
    fresh,
    queryParams,
    segment,
    toQueryString,
} from '@/lib/api-core.ts'

interface AdminSummonersParams {
    limit?: number | undefined
    page?: number | undefined
    region?: string | undefined
    search?: string | undefined
    unassigned?: boolean | undefined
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

export type AdminApiResult<K extends keyof typeof adminApi> = Awaited<
    ReturnType<(typeof adminApi)[K]>
>

export type ManualPlayerListPage = InferResponseType<
    (typeof adminClient)['manual-players']['$get'],
    200
>

export type ProfileRequestStatus = InferRequestType<
    (typeof adminClient)['profile-requests'][':id']['$patch']
>['json']['status']

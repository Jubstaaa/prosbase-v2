import {
    type QueryClient,
    useMutation,
    useQueryClient,
} from '@tanstack/react-query'

import { adminApi } from '@/lib/admin-api.ts'
import { playerOptions } from '@/lib/lol/player-options.ts'

import { adminKeys } from './dashboard.queries.ts'

type NewSummoner = Parameters<typeof adminApi.createSummoner>[0]
type PentakillVideoInput = Parameters<typeof adminApi.createPentakillVideo>[0]

type PlayerPayload = Parameters<typeof adminApi.createManualPlayer>[0]

export function usePentakillVideoMutations() {
    const queryClient = useQueryClient()
    const onSuccess = () => invalidatePentakillVideos(queryClient)

    return {
        remove: useMutation({
            mutationFn: adminApi.deletePentakillVideo,
            onSuccess,
        }),
        save: useMutation({
            mutationFn: ({
                id,
                video,
            }: {
                id: null | number
                video: PentakillVideoInput
            }) =>
                id === null
                    ? adminApi.createPentakillVideo(video)
                    : adminApi.updatePentakillVideo(id, video),
            onSuccess,
        }),
    }
}

export function usePlayerMutations() {
    const queryClient = useQueryClient()
    const onSuccess = () => invalidatePlayerData(queryClient)

    return {
        merge: useMutation({
            mutationFn: ({
                id,
                targetPlayerId,
            }: {
                id: number
                targetPlayerId: number
            }) => adminApi.mergeManualPlayer(id, targetPlayerId),
            onSuccess,
        }),
        remove: useMutation({
            mutationFn: adminApi.deleteManualPlayer,
            onSuccess,
        }),
        save: useMutation({
            mutationFn: ({
                id,
                payload,
            }: {
                id: null | number
                payload: PlayerPayload
            }) =>
                id === null
                    ? adminApi.createManualPlayer(payload)
                    : adminApi.updateManualPlayer(id, payload),
            onSuccess,
        }),
        setWomenLeague: useMutation({
            mutationFn: ({
                id,
                womenLeague,
            }: {
                id: number
                womenLeague: boolean
            }) => adminApi.setPlayerWomenLeague(id, womenLeague),
            onSuccess,
        }),
    }
}

export function useSeasonMutations() {
    const queryClient = useQueryClient()
    const onSuccess = () =>
        Promise.all(
            [adminKeys.seasons, ['players']].map(queryKey =>
                queryClient.invalidateQueries({ queryKey })
            )
        )

    return {
        createSeason: useMutation({
            mutationFn: adminApi.createSeason,
            onSuccess,
        }),
        createSplit: useMutation({
            mutationFn: adminApi.createSplit,
            onSuccess,
        }),
        setCurrentSplit: useMutation({
            mutationFn: adminApi.setCurrentSplit,
            onSuccess,
        }),
        upsertWindow: useMutation({
            mutationFn: adminApi.upsertSplitRegionWindow,
            onSuccess,
        }),
    }
}

export function useSummonerMutations() {
    const queryClient = useQueryClient()
    const onSuccess = () => invalidatePlayerData(queryClient)

    return {
        assign: useMutation({
            mutationFn: ({
                playerId,
                summonerId,
            }: {
                playerId: null | number
                summonerId: string
            }) => adminApi.assignPlayer(summonerId, playerId),
            onSuccess,
        }),
        create: useMutation({
            mutationFn: (summoner: NewSummoner) =>
                adminApi.createSummoner(summoner),
            onSuccess,
        }),
        remove: useMutation({ mutationFn: adminApi.deleteSummoner, onSuccess }),
    }
}

function invalidatePentakillVideos(queryClient: QueryClient) {
    return Promise.all([
        queryClient.invalidateQueries({ queryKey: adminKeys.pentakillVideos }),
        queryClient.invalidateQueries({ queryKey: ['pentakill-videos'] }),
        queryClient.invalidateQueries({
            predicate: ({ queryKey }) =>
                queryKey[0] === 'players' && queryKey.at(-1) === 'pentakills',
        }),
    ])
}

function invalidatePlayerData(queryClient: QueryClient) {
    return Promise.all(
        [
            adminKeys.summoners,
            adminKeys.manualPlayers,
            adminKeys.options,
            ['players'],
            playerOptions.queryKey,
        ].map(queryKey => queryClient.invalidateQueries({ queryKey }))
    )
}

import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { adminApi } from '@/lib/api.ts'
import { playerOptions } from '@/lib/player-options.ts'
import { adminKeys } from './dashboard.queries.ts'

type NewSummoner = Parameters<typeof adminApi.createSummoner>[0]
type PlayerPayload = Parameters<typeof adminApi.createManualPlayer>[0]

// A player's accounts are summoner rows (a player save can reassign them too), so a write to
// either side changes both dashboard lists, the pickers that list them, and the public pages.
function invalidatePlayerData(queryClient: QueryClient) {
    return Promise.all(
        [adminKeys.summoners, adminKeys.manualPlayers, adminKeys.options, ['players'], playerOptions.queryKey].map((queryKey) =>
            queryClient.invalidateQueries({ queryKey }),
        ),
    )
}

export function useSummonerMutations() {
    const queryClient = useQueryClient()
    const onSuccess = () => invalidatePlayerData(queryClient)

    return {
        assign: useMutation({
            mutationFn: ({ summonerId, playerId }: { summonerId: string; playerId: number | null }) =>
                adminApi.assignPlayer(summonerId, playerId),
            onSuccess,
        }),
        remove: useMutation({ mutationFn: adminApi.deleteSummoner, onSuccess }),
        create: useMutation({ mutationFn: (summoner: NewSummoner) => adminApi.createSummoner(summoner), onSuccess }),
    }
}

export function usePlayerMutations() {
    const queryClient = useQueryClient()
    const onSuccess = () => invalidatePlayerData(queryClient)

    return {
        save: useMutation({
            mutationFn: ({ id, payload }: { id: number | null; payload: PlayerPayload }) =>
                id === null ? adminApi.createManualPlayer(payload) : adminApi.updateManualPlayer(id, payload),
            onSuccess,
        }),
        remove: useMutation({ mutationFn: adminApi.deleteManualPlayer, onSuccess }),
        merge: useMutation({
            mutationFn: ({ id, targetPlayerId }: { id: number; targetPlayerId: number }) => adminApi.mergeManualPlayer(id, targetPlayerId),
            onSuccess,
        }),
        setWomenLeague: useMutation({
            mutationFn: ({ id, womenLeague }: { id: number; womenLeague: boolean }) => adminApi.setPlayerWomenLeague(id, womenLeague),
            onSuccess,
        }),
    }
}

type PentakillVideoInput = Parameters<typeof adminApi.createPentakillVideo>[0]

// Videos also appear on the public pentakill page, the home page and each player's tab.
function invalidatePentakillVideos(queryClient: QueryClient) {
    return Promise.all([
        queryClient.invalidateQueries({ queryKey: adminKeys.pentakillVideos }),
        queryClient.invalidateQueries({ queryKey: ['pentakill-videos'] }),
        queryClient.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] === 'players' && queryKey.at(-1) === 'pentakills' }),
    ])
}

export function usePentakillVideoMutations() {
    const queryClient = useQueryClient()
    const onSuccess = () => invalidatePentakillVideos(queryClient)

    return {
        save: useMutation({
            mutationFn: ({ id, video }: { id: number | null; video: PentakillVideoInput }) =>
                id === null ? adminApi.createPentakillVideo(video) : adminApi.updatePentakillVideo(id, video),
            onSuccess,
        }),
        remove: useMutation({ mutationFn: adminApi.deletePentakillVideo, onSuccess }),
    }
}

// The current split decides which peaks a player's overview counts as this season.
export function useSeasonMutations() {
    const queryClient = useQueryClient()
    const onSuccess = () => Promise.all([adminKeys.seasons, ['players']].map((queryKey) => queryClient.invalidateQueries({ queryKey })))

    return {
        createSeason: useMutation({ mutationFn: adminApi.createSeason, onSuccess }),
        createSplit: useMutation({ mutationFn: adminApi.createSplit, onSuccess }),
        setCurrentSplit: useMutation({ mutationFn: adminApi.setCurrentSplit, onSuccess }),
        upsertWindow: useMutation({ mutationFn: adminApi.upsertSplitRegionWindow, onSuccess }),
    }
}

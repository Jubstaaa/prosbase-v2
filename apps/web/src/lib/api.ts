import type {
    LeaderboardQuery,
    PlayerListFilters,
    ProbuildQuery,
    StreamQuery,
} from '@prosbase/shared/player'
import type { InferRequestType, InferResponseType } from 'hono/client'

import {
    call,
    client,
    fresh,
    type ListParams,
    queryParams,
    segment,
} from '@/lib/api-core.ts'

export type ProfileRequestInput = InferRequestType<
    (typeof client)['profile-requests']['$post']
>['json']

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

export type ApiResult<K extends keyof typeof api> = Awaited<
    ReturnType<(typeof api)[K]>
>
export type CountryList = InferResponseType<typeof client.countries.$get, 200>
export type TeamListPage = InferResponseType<typeof client.teams.$get, 200>

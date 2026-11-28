import type { FeedResult } from './client.ts'
import type {
    RawDetails,
    RawEventDetailsResponse,
    RawLeaguesResponse,
    RawScheduleResponse,
    RawStandingsResponse,
    RawTournamentsResponse,
    RawWindow,
} from './raw-schemas.ts'

import { livestats, persisted } from './client.ts'
import {
    rawDetails,
    rawEventDetailsResponse,
    rawLeaguesResponse,
    rawScheduleResponse,
    rawStandingsResponse,
    rawTournamentsResponse,
    rawWindow,
} from './raw-schemas.ts'

export function fetchDetails(
    gameId: string,
    startingTime: string
): Promise<FeedResult<RawDetails>> {
    return livestats(`details/${gameId}`, rawDetails, { startingTime })
}

export function fetchEventDetails(
    matchId: string
): Promise<FeedResult<RawEventDetailsResponse>> {
    return persisted('getEventDetails', rawEventDetailsResponse, {
        id: matchId,
    })
}

export function fetchLeagues(): Promise<FeedResult<RawLeaguesResponse>> {
    return persisted('getLeagues', rawLeaguesResponse)
}

export function fetchLive(): Promise<FeedResult<RawScheduleResponse>> {
    return persisted('getLive', rawScheduleResponse)
}

export function fetchSchedule(
    leagueIds: string[],
    pageToken?: string
): Promise<FeedResult<RawScheduleResponse>> {
    return persisted('getSchedule', rawScheduleResponse, {
        leagueId: leagueIds.join(','),
        pageToken,
    })
}

export function fetchStandings(
    tournamentId: string
): Promise<FeedResult<RawStandingsResponse>> {
    return persisted('getStandings', rawStandingsResponse, { tournamentId })
}

export function fetchTournaments(
    leagueId: string
): Promise<FeedResult<RawTournamentsResponse>> {
    return persisted('getTournamentsForLeague', rawTournamentsResponse, {
        leagueId,
    })
}

export function fetchWindow(
    gameId: string,
    startingTime?: string
): Promise<FeedResult<RawWindow>> {
    return livestats(`window/${gameId}`, rawWindow, { startingTime })
}

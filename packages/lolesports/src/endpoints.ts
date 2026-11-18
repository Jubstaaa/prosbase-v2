import { livestats, persisted } from './client.ts'
import type {
    RawDetails,
    RawEventDetailsResponse,
    RawLeaguesResponse,
    RawScheduleResponse,
    RawStandingsResponse,
    RawTournamentsResponse,
    RawWindow,
} from './raw.types.ts'

export function fetchSchedule(leagueIds: string[], pageToken?: string) {
    return persisted<RawScheduleResponse>('getSchedule', { leagueId: leagueIds.join(','), pageToken })
}

export function fetchLeagues() {
    return persisted<RawLeaguesResponse>('getLeagues')
}

export function fetchLive() {
    return persisted<RawScheduleResponse>('getLive')
}

export function fetchEventDetails(matchId: string) {
    return persisted<RawEventDetailsResponse>('getEventDetails', { id: matchId })
}

export function fetchTournaments(leagueId: string) {
    return persisted<RawTournamentsResponse>('getTournamentsForLeague', { leagueId })
}

export function fetchStandings(tournamentId: string) {
    return persisted<RawStandingsResponse>('getStandings', { tournamentId })
}

export function fetchWindow(gameId: string, startingTime?: string) {
    return livestats<RawWindow>(`window/${gameId}`, { startingTime })
}

export function fetchDetails(gameId: string, startingTime: string) {
    return livestats<RawDetails>(`details/${gameId}`, { startingTime })
}

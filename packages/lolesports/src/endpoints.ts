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

export function fetchSchedule(leagueIds: string[], pageToken?: string) {
    return persisted('getSchedule', rawScheduleResponse, { leagueId: leagueIds.join(','), pageToken })
}

export function fetchLeagues() {
    return persisted('getLeagues', rawLeaguesResponse)
}

export function fetchLive() {
    return persisted('getLive', rawScheduleResponse)
}

export function fetchEventDetails(matchId: string) {
    return persisted('getEventDetails', rawEventDetailsResponse, { id: matchId })
}

export function fetchTournaments(leagueId: string) {
    return persisted('getTournamentsForLeague', rawTournamentsResponse, { leagueId })
}

export function fetchStandings(tournamentId: string) {
    return persisted('getStandings', rawStandingsResponse, { tournamentId })
}

export function fetchWindow(gameId: string, startingTime?: string) {
    return livestats(`window/${gameId}`, rawWindow, { startingTime })
}

export function fetchDetails(gameId: string, startingTime: string) {
    return livestats(`details/${gameId}`, rawDetails, { startingTime })
}

import type { EsportsEvent, EsportsEventTeam, EsportsSchedule } from '@prosbase/shared'

// Schedule fixtures for screens that show a team's or a league's matches next to other data.
export function esportsTeam(code: string, prosbaseSlug: string | null, gameWins = 0): EsportsEventTeam {
    return { id: code, name: `${code} Esports`, code, image: null, prosbaseSlug, gameWins, outcome: null, record: null }
}

export function esportsEvent(
    matchId: string,
    state: EsportsEvent['state'],
    leagueSlug: string,
    teams: EsportsEventTeam[],
    startTime = '2026-11-20T10:00:00Z',
): EsportsEvent {
    return {
        matchId,
        startTime,
        state,
        blockName: 'Week 1',
        league: { slug: leagueSlug, name: leagueSlug.toUpperCase(), image: null },
        bestOf: 3,
        teams,
        streams: [],
    }
}

export function esportsSchedule(events: Partial<Pick<EsportsSchedule, 'live' | 'upcoming' | 'recent'>>): EsportsSchedule {
    return { leagues: [], live: [], upcoming: [], recent: [], updatedAt: '2026-11-20T10:00:00Z', ...events }
}

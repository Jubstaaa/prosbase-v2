import type {
    EsportsEvent,
    EsportsEventTeam,
    EsportsSchedule,
} from '@prosbase/shared/esports'

export function esportsEvent(
    matchId: string,
    state: EsportsEvent['state'],
    leagueSlug: string,
    teams: EsportsEventTeam[],
    startTime = '2026-11-20T10:00:00Z'
): EsportsEvent {
    return {
        bestOf: 3,
        blockName: 'Week 1',
        league: {
            image: null,
            name: leagueSlug.toUpperCase(),
            slug: leagueSlug,
        },
        matchId,
        startTime,
        state,
        streams: [],
        teams,
    }
}

export function esportsSchedule(
    events: Partial<Pick<EsportsSchedule, 'live' | 'recent' | 'upcoming'>>
): EsportsSchedule {
    return {
        leagues: [],
        live: [],
        recent: [],
        upcoming: [],
        updatedAt: '2026-11-20T10:00:00Z',
        ...events,
    }
}

export function esportsTeam(
    code: string,
    prosbaseSlug: null | string,
    gameWins = 0
): EsportsEventTeam {
    return {
        code,
        gameWins,
        id: code,
        image: null,
        name: `${code} Esports`,
        outcome: null,
        prosbaseSlug,
        record: null,
    }
}

import type { EsportsBracketMatch, EsportsEvent, EsportsStandingRow, EsportsStandings, EsportsTeamRef } from '@prosbase/types'

export interface EsportsMatchRowProps {
    showDate?: boolean
    showLeague?: boolean
    event: EsportsEvent
}

export interface EsportsTeamLabelProps {
    showName?: boolean
    team: EsportsTeamRef
    className?: string
}

export interface EsportsLiveBannerProps {
    teamSlug: string | null | undefined
}

export interface EsportsStandingsProps {
    standings: EsportsStandings
}

export interface EsportsRankingRowProps {
    row: EsportsStandingRow
}

export interface EsportsBracketRowProps {
    match: EsportsBracketMatch
}

export interface EsportsPreferencesProps {
    showSound?: boolean
}

export interface EsportsFollowButtonProps {
    teamKey: string
    teamName: string
    className?: string
}

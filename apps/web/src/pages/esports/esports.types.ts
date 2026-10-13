import type {
    EsportsEvent,
    EsportsEventTeam,
    EsportsGame,
    EsportsGoldPoint,
    EsportsLeagueRef,
    EsportsMatch,
    EsportsMedia,
    EsportsPlayerLine,
    EsportsSide,
} from '@prosbase/types'

export type EsportsTab = 'live' | 'upcoming' | 'results'

export interface EsportsTabOption {
    id: EsportsTab
    label: string
}

export interface EsportsDayGroup {
    key: string
    label: string
    events: EsportsEvent[]
}

export interface EsportsLeagueFilterProps {
    selected: string
    followingCount: number
    leagues: EsportsLeagueRef[]
    onChange: (slug: string) => void
}

export interface EsportsLiveCardProps {
    event: EsportsEvent
}

export interface EsportsLiveCardTeamProps {
    team: EsportsEventTeam | undefined
}

export interface EsportsHeaderTeamProps {
    isLoser: boolean
    align: 'left' | 'right'
    team: EsportsEventTeam | undefined
}

export interface EsportsMatchHeaderProps {
    match: EsportsMatch
}

export interface EsportsMediaLinksProps {
    title: string
    media: EsportsMedia[]
}

export interface EsportsGameTabsProps {
    selectedId: string | null
    games: EsportsGame[]
    onSelect: (gameId: string) => void
}

export interface EsportsScoreboardProps {
    game: EsportsGame
    teams: EsportsEventTeam[]
}

export interface EsportsSideTableProps {
    hasStats: boolean
    isLive: boolean
    side: 'blue' | 'red'
    team: EsportsEventTeam | undefined
    data: EsportsSide
}

export interface EsportsPlayerNameProps {
    player: EsportsPlayerLine
}

export interface EsportsObjectivesProps {
    isBlueLeft: boolean
    blueWinProbability: number | null
    blueCode: string
    redCode: string
    blue: EsportsSide
    red: EsportsSide
}

export interface EsportsDragonIconProps {
    dragon: string
    className: string
}

export interface EsportsGoldChartProps {
    isBlueLeft: boolean
    blueCode: string
    redCode: string
    gameId: string
}

export type EsportsChartMode = 'gold' | 'win'

export interface EsportsLeadValue {
    minute: number
    value: number
    point: EsportsGoldPoint
}

export interface EsportsLeadChartProps {
    isBlueTop: boolean
    mode: EsportsChartMode
    maxAbs: number
    bottomCode: string
    topCode: string
    bottomLabel: string
    topLabel: string
    values: EsportsLeadValue[]
}

export interface EsportsLeadTooltipProps {
    isBlueTop: boolean
    bottomCode: string
    topCode: string
    value: EsportsLeadValue
}

export interface ObjectiveCounts {
    baron: number
    dragon: number
    inhibitor: number
    tower: number
    kill: number
}

export type EsportsAnnouncedEvent = 'firstBlood' | 'kill' | 'tower' | 'inhibitor' | 'dragon' | 'baron'

export interface EsportsAnnouncement {
    id: number
    event: EsportsAnnouncedEvent
    side: 'blue' | 'red'
}

export interface EsportsAnnouncementBannerProps {
    announcement: EsportsAnnouncement | null
    blueCode: string
    redCode: string
}

export interface ChimeState {
    gameId: string
    blue: ObjectiveCounts
    red: ObjectiveCounts
}

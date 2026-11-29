import type {
    EsportsMatch,
    EsportsSchedule,
    EsportsSide,
    EsportsStandings,
    EsportsTeamRef,
} from '@prosbase/shared/esports'

import leven from 'leven'

import { trackedLeague } from './leagues.ts'

export interface EntityIndex {
    player: (
        name: string,
        role: string,
        team: IndexTeam | null
    ) => IndexPlayer | null
    team: (
        ref: { code: string; name: string },
        leagueSlug: null | string
    ) => IndexTeam | null
}

export interface IndexPlayer {
    id: number
    isRetired: boolean
    photo: null | string
    role: null | string
    rosterName: null | string
    slug: string
    teamId: null | number
}

export interface IndexTeam {
    id: number
    isDisbanded: boolean
    isRenamed: boolean
    leagueSlugs: string[]
    name: string
    shortName: null | string
    slug: string
}

const ROLE_TO_PROSBASE: Record<string, string> = {
    bottom: 'BOT',
    jungle: 'JUNGLE',
    mid: 'MID',
    support: 'SUPPORT',
    top: 'TOP',
}

export function createEntityIndex(
    teams: IndexTeam[],
    players: IndexPlayer[]
): EntityIndex {
    const active = (team: IndexTeam) => !team.isDisbanded && !team.isRenamed
    const teamsByName = groupBy(teams, team => normalizeName(team.name))
    const teamsByCode = groupBy(teams.filter(active), team =>
        normalizeName(team.shortName)
    )
    const activeTeams = teams.filter(active)
    const rosters = groupBy(
        players.filter(player => player.teamId !== null),
        player => String(player.teamId)
    )
    const playersByName = groupBy(players, player =>
        normalizeName(player.rosterName)
    )

    function team(
        ref: { code: string; name: string },
        leagueSlug: null | string
    ) {
        const byName = teamsByName.get(normalizeName(ref.name)) ?? []
        if (byName.length > 0) return single(byName.filter(active))

        const byCode = teamsByCode.get(normalizeName(ref.code)) ?? []
        const wanted = new Set(
            leagueSlug ? (trackedLeague(leagueSlug)?.prosbaseSlugs ?? []) : []
        )
        const inLeague = byCode.filter(candidate =>
            candidate.leagueSlugs.some(slug => wanted.has(slug))
        )
        const codeHit = single(byCode) ?? single(inLeague)
        if (codeHit) return codeHit

        const full = normalizeName(ref.name)
        return single(
            activeTeams.filter(candidate => {
                const base = normalizeName(candidate.name)
                return (
                    base.length >= 4 &&
                    (full.startsWith(base) || full.endsWith(base))
                )
            })
        )
    }

    function player(name: string, role: string, onTeam: IndexTeam | null) {
        const roster = onTeam ? (rosters.get(String(onTeam.id)) ?? []) : []
        const exact = single(
            roster.filter(
                candidate =>
                    normalizeName(candidate.rosterName) === normalizeName(name)
            )
        )
        if (exact) return exact
        const close = single(
            roster.filter(
                candidate =>
                    candidate.rosterName &&
                    nearlyEqual(candidate.rosterName, name)
            )
        )
        if (close) return close

        const wantedRole = ROLE_TO_PROSBASE[role]
        const namesakes = (playersByName.get(normalizeName(name)) ?? []).filter(
            candidate => !candidate.isRetired
        )
        const onlyOne = single(namesakes)
        if (onlyOne)
            return !onlyOne.role || onlyOne.role === wantedRole ? onlyOne : null
        return single(
            namesakes.filter(candidate => candidate.role === wantedRole)
        )
    }

    return { player, team }
}

export function linkMatch(
    match: EsportsMatch,
    index: EntityIndex
): EsportsMatch {
    const leagueSlug = match.league.slug
    const teamsById = new Map(
        match.teams.flatMap(team =>
            team.id ? [[team.id, index.team(team, leagueSlug)] as const] : []
        )
    )

    const linkSide = (side: EsportsSide): EsportsSide => {
        const onTeam = teamsById.get(side.teamId) ?? null
        return {
            ...side,
            players: side.players.map(line => {
                const hit = index.player(line.name, line.role, onTeam)
                return {
                    ...line,
                    photo: hit?.photo ?? null,
                    prosbaseSlug: hit?.slug ?? null,
                }
            }),
        }
    }

    return {
        ...match,
        games: match.games.map(game =>
            game.snapshot
                ? {
                      ...game,
                      snapshot: {
                          ...game.snapshot,
                          blue: linkSide(game.snapshot.blue),
                          red: linkSide(game.snapshot.red),
                      },
                  }
                : game
        ),
        teams: match.teams.map(team => ({
            ...team,
            prosbaseSlug: (team.id && teamsById.get(team.id)?.slug) || null,
        })),
    }
}

export function linkSchedule(
    schedule: EsportsSchedule,
    index: EntityIndex
): EsportsSchedule {
    const link = (events: EsportsSchedule['live']) =>
        events.map(event => ({
            ...event,
            teams: event.teams.map(team =>
                linkTeam(team, index, event.league.slug)
            ),
        }))
    return {
        ...schedule,
        live: link(schedule.live),
        recent: link(schedule.recent),
        upcoming: link(schedule.upcoming),
    }
}

export function linkStandings(
    standings: EsportsStandings,
    index: EntityIndex,
    leagueSlug: null | string
): EsportsStandings {
    return {
        ...standings,
        stages: standings.stages.map(stage => ({
            ...stage,
            sections: stage.sections.map(section => ({
                ...section,
                matches: section.matches.map(match => ({
                    ...match,
                    teams: match.teams.map(team =>
                        linkTeam(team, index, leagueSlug)
                    ),
                })),
                rankings: section.rankings.map(row => ({
                    ...row,
                    team: linkTeam(row.team, index, leagueSlug),
                })),
            })),
        })),
    }
}

function confusable(value: string) {
    return normalizeName(value).replaceAll(/[il1]/g, 'l').replaceAll('0', 'o')
}

function groupBy<T>(items: T[], key: (item: T) => string) {
    const map = Map.groupBy(items, key)
    map.delete('')
    return map
}

function linkTeam<T extends EsportsTeamRef>(
    ref: T,
    index: EntityIndex,
    leagueSlug: null | string
): T {
    return { ...ref, prosbaseSlug: index.team(ref, leagueSlug)?.slug ?? null }
}

function nearlyEqual(a: string, b: string) {
    const na = normalizeName(a)
    const nb = normalizeName(b)
    if (confusable(a) === confusable(b)) return true
    if (
        Math.min(na.length, nb.length) >= 3 &&
        (na.includes(nb) || nb.includes(na))
    )
        return true
    return leven(confusable(a), confusable(b)) <= 1
}

function normalizeName(value: null | string | undefined) {
    return (value ?? '')
        .normalize('NFKD')
        .replaceAll(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replaceAll(/[^a-z0-9]/g, '')
}

function single<T>(items: T[]): null | T {
    const [only] = items
    return items.length === 1 && only !== undefined ? only : null
}

import type { EsportsMatch, EsportsSchedule, EsportsSide, EsportsStandings, EsportsTeamRef } from '@prosbase/types'
import { trackedLeague } from './leagues.ts'

export interface IndexTeam {
    id: number
    name: string
    shortName: string | null
    slug: string
    isDisbanded: boolean
    isRenamed: boolean
    leagueSlugs: string[]
}

export interface IndexPlayer {
    id: number
    rosterName: string | null
    slug: string
    photo: string | null
    role: string | null
    teamId: number | null
    isRetired: boolean
}

export interface EntityIndex {
    team: (ref: { name: string; code: string }, leagueSlug: string | null) => IndexTeam | null
    player: (name: string, role: string, team: IndexTeam | null) => IndexPlayer | null
}

const ROLE_TO_PROSBASE: Record<string, string> = { top: 'TOP', jungle: 'JUNGLE', mid: 'MID', bottom: 'BOT', support: 'SUPPORT' }

export function normalizeName(value: string | null | undefined) {
    return (value ?? '')
        .normalize('NFKD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
}

// lolesports spells some handles with look-alike characters ("KoIdo" for Koldo, "Nan0").
function confusable(value: string) {
    return normalizeName(value).replace(/[il1]/g, 'l').replace(/0/g, 'o')
}

function editDistance(a: string, b: string) {
    const row = Array.from({ length: b.length + 1 }, (_, j) => j)
    for (let i = 1; i <= a.length; i++) {
        let previous = row[0]!
        row[0] = i
        for (let j = 1; j <= b.length; j++) {
            const current = row[j]!
            row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1))
            previous = current
        }
    }
    return row[b.length]!
}

function nearlyEqual(a: string, b: string) {
    const na = normalizeName(a)
    const nb = normalizeName(b)
    if (confusable(a) === confusable(b)) return true
    if (Math.min(na.length, nb.length) >= 3 && (na.includes(nb) || nb.includes(na))) return true
    return editDistance(confusable(a), confusable(b)) <= 1
}

function single<T>(items: T[]) {
    return items.length === 1 ? items[0]! : null
}

function groupBy<T>(items: T[], key: (item: T) => string) {
    const map = new Map<string, T[]>()
    for (const item of items) {
        const k = key(item)
        if (!k) continue
        const list = map.get(k) ?? []
        list.push(item)
        map.set(k, list)
    }
    return map
}

export function createEntityIndex(teams: IndexTeam[], players: IndexPlayer[]): EntityIndex {
    const active = (team: IndexTeam) => !team.isDisbanded && !team.isRenamed
    const teamsByName = groupBy(teams, (team) => normalizeName(team.name))
    const teamsByCode = groupBy(teams.filter(active), (team) => normalizeName(team.shortName))
    const activeTeams = teams.filter(active)
    const rosters = groupBy(
        players.filter((player) => player.teamId !== null),
        (player) => String(player.teamId),
    )
    const playersByName = groupBy(players, (player) => normalizeName(player.rosterName))

    // A disbanded or renamed team keeps its name in the wiki but has no page on prosbase,
    // so an exact-name hit on one means "do not link" rather than "try the code next".
    function team(ref: { name: string; code: string }, leagueSlug: string | null) {
        const byName = teamsByName.get(normalizeName(ref.name)) ?? []
        if (byName.length > 0) return single(byName.filter(active))

        const byCode = teamsByCode.get(normalizeName(ref.code)) ?? []
        const wanted = new Set(leagueSlug ? (trackedLeague(leagueSlug)?.prosbaseSlugs ?? []) : [])
        const inLeague = byCode.filter((candidate) => candidate.leagueSlugs.some((slug) => wanted.has(slug)))
        const codeHit = single(byCode) ?? single(inLeague)
        if (codeHit) return codeHit

        // Sponsor names wrap the wiki name: "Team Liquid Alienware", "Cloud9 Kia".
        const full = normalizeName(ref.name)
        return single(
            activeTeams.filter((candidate) => {
                const base = normalizeName(candidate.name)
                return base.length >= 4 && (full.startsWith(base) || full.endsWith(base))
            }),
        )
    }

    function player(name: string, role: string, onTeam: IndexTeam | null) {
        const roster = onTeam ? (rosters.get(String(onTeam.id)) ?? []) : []
        const exact = single(roster.filter((candidate) => normalizeName(candidate.rosterName) === normalizeName(name)))
        if (exact) return exact
        const close = single(roster.filter((candidate) => candidate.rosterName && nearlyEqual(candidate.rosterName, name)))
        if (close) return close

        // Off-roster fallback for stale wiki rosters; only taken when it cannot be a
        // namesake, so a wrong link is never shown.
        const wantedRole = ROLE_TO_PROSBASE[role]
        const namesakes = (playersByName.get(normalizeName(name)) ?? []).filter((candidate) => !candidate.isRetired)
        const onlyOne = single(namesakes)
        if (onlyOne) return !onlyOne.role || onlyOne.role === wantedRole ? onlyOne : null
        return single(namesakes.filter((candidate) => candidate.role === wantedRole))
    }

    return { team, player }
}

function linkTeam<T extends EsportsTeamRef>(ref: T, index: EntityIndex, leagueSlug: string | null): T {
    return { ...ref, prosbaseSlug: index.team(ref, leagueSlug)?.slug ?? null }
}

export function linkSchedule(schedule: EsportsSchedule, index: EntityIndex): EsportsSchedule {
    const link = (events: EsportsSchedule['live']) =>
        events.map((event) => ({
            ...event,
            teams: event.teams.map((team) => linkTeam(team, index, event.league.slug)),
        }))
    return { ...schedule, live: link(schedule.live), upcoming: link(schedule.upcoming), recent: link(schedule.recent) }
}

export function linkMatch(match: EsportsMatch, index: EntityIndex): EsportsMatch {
    const leagueSlug = match.league.slug
    const teamsById = new Map(match.teams.filter((team) => team.id).map((team) => [team.id!, index.team(team, leagueSlug)]))

    const linkSide = (side: EsportsSide): EsportsSide => {
        const onTeam = teamsById.get(side.teamId) ?? null
        return {
            ...side,
            players: side.players.map((line) => {
                const hit = index.player(line.name, line.role, onTeam)
                return { ...line, prosbaseSlug: hit?.slug ?? null, photo: hit?.photo ?? null }
            }),
        }
    }

    return {
        ...match,
        teams: match.teams.map((team) => ({ ...team, prosbaseSlug: (team.id && teamsById.get(team.id)?.slug) || null })),
        games: match.games.map((game) =>
            game.snapshot
                ? { ...game, snapshot: { ...game.snapshot, blue: linkSide(game.snapshot.blue), red: linkSide(game.snapshot.red) } }
                : game,
        ),
    }
}

export function linkStandings(standings: EsportsStandings, index: EntityIndex, leagueSlug: string | null): EsportsStandings {
    return {
        ...standings,
        stages: standings.stages.map((stage) => ({
            ...stage,
            sections: stage.sections.map((section) => ({
                ...section,
                rankings: section.rankings.map((row) => ({ ...row, team: linkTeam(row.team, index, leagueSlug) })),
                matches: section.matches.map((match) => ({
                    ...match,
                    teams: match.teams.map((team) => linkTeam(team, index, leagueSlug)),
                })),
            })),
        })),
    }
}

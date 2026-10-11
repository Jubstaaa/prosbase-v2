import { db, leagues, players, teamLeagues, teams } from '@prosbase/db'
import { eq, isNull } from 'drizzle-orm'
import {
    ESPORTS_KEYS,
    createEntityIndex,
    fetchEventDetails,
    fetchStandings,
    linkMatch,
    linkSchedule,
    linkStandings,
    loadGameSnapshot,
    loadGoldTimeline,
    normalizeMatch,
    normalizeStandings,
} from '@prosbase/lolesports'
import type { EntityIndex } from '@prosbase/lolesports'
import type {
    EsportsGame,
    EsportsGameSnapshot,
    EsportsGoldPoint,
    EsportsLeagueTournaments,
    EsportsMatch,
    EsportsSchedule,
    EsportsStandings,
} from '@prosbase/types'
import { redis } from '../redis.ts'

const ENTITY_INDEX_TTL_MS = 10 * 60_000
const IMMUTABLE_TTL_S = 30 * 24 * 60 * 60
// A finished game whose feed has nothing (stats never recorded) is remembered briefly so
// every page view does not ask the feed again.
const MISSING_SNAPSHOT_TTL_S = 60 * 60
const MATCH_TTL_S = { inProgress: 10, unstarted: 60, completed: 6 * 60 * 60 }

let entityIndex: { builtAt: number, index: Promise<EntityIndex> } | null = null

async function buildEntityIndex() {
    const [teamRows, leagueRows, playerRows] = await Promise.all([
        db.select({
            id: teams.id,
            name: teams.name,
            shortName: teams.shortName,
            slug: teams.slug,
            isDisbanded: teams.isDisbanded,
            isRenamed: teams.isRenamed,
        }).from(teams),
        db.select({ teamId: teamLeagues.teamId, slug: leagues.slug })
            .from(teamLeagues)
            .innerJoin(leagues, eq(teamLeagues.leagueId, leagues.id)),
        db.select({
            id: players.id,
            rosterName: players.rosterName,
            slug: players.slug,
            photo: players.photo,
            role: players.role,
            teamId: players.teamId,
            isRetired: players.isRetired,
        }).from(players).where(isNull(players.deathdate)),
    ])

    const leagueSlugsByTeam = new Map<number, string[]>()
    for (const row of leagueRows) {
        leagueSlugsByTeam.set(row.teamId, [...(leagueSlugsByTeam.get(row.teamId) ?? []), row.slug])
    }
    return createEntityIndex(
        teamRows.map((team) => ({ ...team, leagueSlugs: leagueSlugsByTeam.get(team.id) ?? [] })),
        playerRows,
    )
}

function getEntityIndex() {
    if (!entityIndex || Date.now() - entityIndex.builtAt > ENTITY_INDEX_TTL_MS) {
        const index = buildEntityIndex()
        entityIndex = { builtAt: Date.now(), index }
        index.catch(() => { entityIndex = null })
    }
    return entityIndex.index
}

async function readJson<T>(key: string): Promise<T | null> {
    const raw = await redis.get(key)
    return raw ? JSON.parse(raw) as T : null
}

async function writeJson(key: string, value: unknown, ttlSeconds: number) {
    await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds)
}

export async function getEsportsSchedule(): Promise<EsportsSchedule | null> {
    const schedule = await readJson<EsportsSchedule>(ESPORTS_KEYS.schedule)
    return schedule ? linkSchedule(schedule, await getEntityIndex()) : null
}

async function findScheduled(matchId: string) {
    const schedule = await readJson<EsportsSchedule>(ESPORTS_KEYS.schedule)
    if (!schedule) return null
    return [...schedule.live, ...schedule.upcoming, ...schedule.recent].find((event) => event.matchId === matchId) ?? null
}

async function finishedSnapshot(gameId: string, teamCodes: Map<string, string>): Promise<EsportsGameSnapshot | null> {
    const key = ESPORTS_KEYS.finalSnapshot(gameId)
    const cached = await redis.get(key)
    if (cached) return cached === 'none' ? null : JSON.parse(cached) as EsportsGameSnapshot

    const result = await loadGameSnapshot(gameId, teamCodes)
    if (result.status === 'ok' && result.snapshot.frameState === 'finished') {
        await writeJson(key, result.snapshot, IMMUTABLE_TTL_S)
        return result.snapshot
    }
    if (result.status === 'empty') await redis.set(key, 'none', 'EX', MISSING_SNAPSHOT_TTL_S)
    return result.status === 'ok' ? result.snapshot : null
}

async function withSnapshot(game: EsportsGame, teamCodes: Map<string, string>): Promise<EsportsGame> {
    if (game.state === 'inProgress') {
        return { ...game, snapshot: await readJson<EsportsGameSnapshot>(ESPORTS_KEYS.liveSnapshot(game.id)) }
    }
    if (game.state === 'completed') return { ...game, snapshot: await finishedSnapshot(game.id, teamCodes) }
    return game
}

export async function getEsportsMatch(matchId: string): Promise<EsportsMatch | null> {
    const cacheKey = ESPORTS_KEYS.match(matchId)
    const cached = await readJson<EsportsMatch>(cacheKey)
    if (cached) return cached

    const [details, scheduled] = await Promise.all([fetchEventDetails(matchId), findScheduled(matchId)])
    if (details.status === 'error') throw new Error(`Esports feed unavailable: ${details.reason}`)
    if (details.status !== 'ok') return null

    const base = normalizeMatch(details.data, scheduled)
    if (!base) return null

    const teamCodes = new Map(base.teams.filter((team) => team.id).map((team) => [team.id!, team.code]))
    const games = await Promise.all(base.games.map((game) => withSnapshot(game, teamCodes)))
    const match = linkMatch({ ...base, games }, await getEntityIndex())

    await writeJson(cacheKey, match, MATCH_TTL_S[match.state])
    return match
}

export async function getEsportsTimeline(gameId: string): Promise<EsportsGoldPoint[]> {
    const key = ESPORTS_KEYS.timeline(gameId)
    const cached = await readJson<EsportsGoldPoint[]>(key)
    if (cached) return cached

    const timeline = await loadGoldTimeline(gameId)
    if (!timeline) return []
    await writeJson(key, timeline, IMMUTABLE_TTL_S)
    return timeline
}

export async function getEsportsTournaments(): Promise<EsportsLeagueTournaments[]> {
    return await readJson<EsportsLeagueTournaments[]>(ESPORTS_KEYS.catalog) ?? []
}

export async function getEsportsStandings(tournamentId: string): Promise<EsportsStandings | null> {
    const res = await fetchStandings(tournamentId)
    if (res.status === 'error') throw new Error(`Esports feed unavailable: ${res.reason}`)
    if (res.status !== 'ok') return null

    const catalog = await getEsportsTournaments()
    const leagueSlug = catalog.find((entry) => entry.tournaments.some((tournament) => tournament.id === tournamentId))?.league.slug ?? null
    return linkStandings(normalizeStandings(res.data, tournamentId), await getEntityIndex(), leagueSlug)
}

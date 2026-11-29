import type { GoldTimeline, WinWeights } from '@prosbase/lolesports'
import type {
    EsportsGame,
    EsportsGameSnapshot,
    EsportsLeagueTournaments,
    EsportsMatch,
    EsportsSchedule,
    EsportsStandings,
} from '@prosbase/shared/esports'

import {
    db,
    esportsGameFrames,
    esportsWinModels,
    leagues,
    players,
    teamLeagues,
    teams,
} from '@prosbase/db'
import {
    blueWinProbability,
    createEntityIndex,
    ESPORTS_KEYS,
    fetchEventDetails,
    fetchStandings,
    gameEventSchema,
    gameSnapshotSchema,
    goldTimelineSchema,
    isSettledFrame,
    leagueTournamentsSchema,
    linkMatch,
    linkSchedule,
    linkStandings,
    liveGameRefSchema,
    loadGameSnapshot,
    loadGoldTimeline,
    normalizeMatch,
    normalizeStandings,
    readValidJson,
    scheduleSchema,
    writeJson,
} from '@prosbase/lolesports'
import { asc, desc, eq, isNull } from 'drizzle-orm'
import { z } from 'zod'

import { NotFoundError, UpstreamError } from '../../lib/errors.ts'
import { ttlLoader } from '../../lib/ttl-loader.ts'
import { createLogger } from '../../logger.ts'
import { redis } from '../../redis.ts'

const log = createLogger('esports')

export const ESPORTS_ID_PATTERN = /^\d{6,20}$/

const ENTITY_INDEX_TTL_MS = 10 * 60_000

const gameEventsSchema = z.array(gameEventSchema)
const liveGameRefsSchema = z.array(liveGameRefSchema)
const catalogSchema = z.array(leagueTournamentsSchema)

function feedUnavailable(reason: string) {
    return new UpstreamError('Esports feed unavailable', {
        context: { reason },
        log: 'warn',
    })
}
const IMMUTABLE_TTL_S = 30 * 24 * 60 * 60

const MISSING_SNAPSHOT_TTL_S = 60 * 60
const MATCH_TTL_S = { completed: 6 * 60 * 60, inProgress: 10, unstarted: 60 }
const INCOMPLETE_TTL_S = 5 * 60

const UNKNOWN_MATCH_TTL_S = 10 * 60
const NONE = 'none'

const loadWinModel = ttlLoader(ENTITY_INDEX_TTL_MS, async () => {
    const weights = await db
        .select({ weights: esportsWinModels.weights })
        .from(esportsWinModels)
        .orderBy(desc(esportsWinModels.trainedAt))
        .limit(1)
        .then(([row]) => row?.weights ?? null)
        .catch((error: unknown) => {
            log.warn({ err: error }, 'Win model could not be loaded')
            return null
        })
    return { weights }
})

async function buildEntityIndex() {
    const [teamRows, leagueRows, playerRows] = await Promise.all([
        db
            .select({
                id: teams.id,
                isDisbanded: teams.isDisbanded,
                isRenamed: teams.isRenamed,
                name: teams.name,
                shortName: teams.shortName,
                slug: teams.slug,
            })
            .from(teams),
        db
            .select({ slug: leagues.slug, teamId: teamLeagues.teamId })
            .from(teamLeagues)
            .innerJoin(leagues, eq(teamLeagues.leagueId, leagues.id)),
        db
            .select({
                id: players.id,
                isRetired: players.isRetired,
                photo: players.photo,
                role: players.role,
                rosterName: players.rosterName,
                slug: players.slug,
                teamId: players.teamId,
            })
            .from(players)
            .where(isNull(players.deathdate)),
    ])

    const leagueRowsByTeam = Map.groupBy(leagueRows, row => row.teamId)
    return createEntityIndex(
        teamRows.map(team => ({
            ...team,
            leagueSlugs: (leagueRowsByTeam.get(team.id) ?? []).map(
                row => row.slug
            ),
        })),
        playerRows
    )
}

async function getWinWeights(): Promise<null | WinWeights> {
    return (await loadWinModel()).weights
}

function withWinProbability(
    snapshot: EsportsGameSnapshot | null,
    weights: null | WinWeights
) {
    if (!snapshot) return snapshot
    return {
        ...snapshot,
        blueWinProbability:
            weights && snapshot.hasStats
                ? blueWinProbability(weights, snapshot.blue, snapshot.red)
                : null,
    }
}

const getEntityIndex = ttlLoader(ENTITY_INDEX_TTL_MS, buildEntityIndex)

const inFlight = new Map<string, Promise<unknown>>()

export function clearEsportsCaches() {
    loadWinModel.clear()
    getEntityIndex.clear()
}

export async function findEsportsMatch(
    matchId: string
): Promise<EsportsMatch | null> {
    const cached = await redis.get(ESPORTS_KEYS.match(matchId))
    if (cached)
        return cached === NONE ? null : (JSON.parse(cached) as EsportsMatch)
    return singleFlight(`match:${matchId}`, () => buildMatch(matchId))
}

export async function findEsportsSchedule(): Promise<EsportsSchedule | null> {
    const schedule = await readValidJson(
        redis,
        ESPORTS_KEYS.schedule,
        scheduleSchema
    )
    return schedule ? linkSchedule(schedule, await getEntityIndex()) : null
}

export async function getEsportsStandings(
    tournamentId: string
): Promise<EsportsStandings> {
    const res = await fetchStandings(tournamentId)
    if (res.status === 'error') throw feedUnavailable(res.reason)
    if (res.status !== 'ok') throw new NotFoundError('Standings not found')

    const catalog = await getEsportsTournaments()
    const leagueSlug =
        catalog.find(entry =>
            entry.tournaments.some(tournament => tournament.id === tournamentId)
        )?.league.slug ?? null
    return linkStandings(
        normalizeStandings(res.data, tournamentId),
        await getEntityIndex(),
        leagueSlug
    )
}

export async function getEsportsTimeline(
    gameId: string
): Promise<GoldTimeline> {
    const recorded = await recordedTimeline(gameId, await getWinWeights())
    if (recorded) return recorded
    const cached = await readValidJson(
        redis,
        ESPORTS_KEYS.timeline(gameId),
        goldTimelineSchema
    )
    return (
        cached ??
        singleFlight(`timeline:${gameId}`, () => buildTimeline(gameId))
    )
}

export async function getEsportsTournaments(): Promise<
    EsportsLeagueTournaments[]
> {
    return (
        (await readValidJson(redis, ESPORTS_KEYS.catalog, catalogSchema)) ?? []
    )
}

export function isMissingFinalFrames(match: EsportsMatch) {
    return match.games.some(
        game =>
            game.state === 'completed' &&
            (!game.snapshot ||
                (game.snapshot.hasStats &&
                    !isSettledFrame(
                        game.snapshot.frameState,
                        game.snapshot.frameTime
                    )))
    )
}

async function buildMatch(matchId: string): Promise<EsportsMatch | null> {
    const cacheKey = ESPORTS_KEYS.match(matchId)
    const [details, scheduled] = await Promise.all([
        fetchEventDetails(matchId),
        findScheduled(matchId),
    ])
    if (details.status === 'error') throw feedUnavailable(details.reason)

    const base =
        details.status === 'ok' ? normalizeMatch(details.data, scheduled) : null
    if (!base) {
        await redis.set(cacheKey, NONE, 'EX', UNKNOWN_MATCH_TTL_S)
        return null
    }

    const feedLive = new Set(
        (
            (await readValidJson(
                redis,
                ESPORTS_KEYS.liveGames,
                liveGameRefsSchema
            )) ?? []
        ).map(ref => ref.gameId)
    )
    const baseGames = base.games.map(game =>
        feedLive.has(game.id) ? { ...game, state: 'inProgress' as const } : game
    )
    const teamCodes = new Map(
        base.teams.flatMap(team =>
            team.id ? [[team.id, team.code] as const] : []
        )
    )
    const [withSnapshots, weights] = await Promise.all([
        Promise.all(baseGames.map(game => withSnapshot(game, teamCodes))),
        getWinWeights(),
    ])

    const games = withSnapshots.map(game => ({
        ...game,
        blueTeamId: game.snapshot?.blue.teamId || game.blueTeamId,
        redTeamId: game.snapshot?.red.teamId || game.redTeamId,
        snapshot: withWinProbability(game.snapshot, weights),
    }))
    const match = linkMatch({ ...base, games }, await getEntityIndex())

    await writeJson(
        redis,
        cacheKey,
        match,
        isMissingFinalFrames(match)
            ? INCOMPLETE_TTL_S
            : MATCH_TTL_S[match.state]
    )
    return match
}

async function buildTimeline(gameId: string): Promise<GoldTimeline> {
    const timeline = await loadGoldTimeline(gameId)
    if (!timeline) return { complete: false, points: [] }
    await writeJson(
        redis,
        ESPORTS_KEYS.timeline(gameId),
        timeline,
        timeline.complete ? IMMUTABLE_TTL_S : INCOMPLETE_TTL_S
    )
    return timeline
}

async function findScheduled(matchId: string) {
    const schedule = await readValidJson(
        redis,
        ESPORTS_KEYS.schedule,
        scheduleSchema
    )
    if (!schedule) return null
    return (
        [...schedule.live, ...schedule.upcoming, ...schedule.recent].find(
            event => event.matchId === matchId
        ) ?? null
    )
}

async function finishedSnapshot(
    gameId: string,
    teamCodes: Map<string, string>
): Promise<EsportsGameSnapshot | null> {
    const key = ESPORTS_KEYS.finalSnapshot(gameId)
    const cached = await redis.get(key)
    if (cached === NONE) return null
    const stored = cached ? parseStoredSnapshot(cached) : null
    if (stored) return stored

    const result = await loadGameSnapshot(gameId, teamCodes)
    if (
        result.status === 'ok' &&
        isSettledFrame(result.snapshot.frameState, result.snapshot.frameTime)
    ) {
        await writeJson(redis, key, result.snapshot, IMMUTABLE_TTL_S)
        return result.snapshot
    }
    if (result.status === 'empty')
        await redis.set(key, NONE, 'EX', MISSING_SNAPSHOT_TTL_S)
    return result.status === 'ok' ? result.snapshot : null
}

function parseStoredSnapshot(raw: string): EsportsGameSnapshot | null {
    try {
        return gameSnapshotSchema.safeParse(JSON.parse(raw)).data ?? null
    } catch {
        return null
    }
}

async function recordedTimeline(
    gameId: string,
    weights: null | WinWeights
): Promise<GoldTimeline | null> {
    const frames = await db
        .select()
        .from(esportsGameFrames)
        .where(eq(esportsGameFrames.gameId, gameId))
        .orderBy(asc(esportsGameFrames.minute))
        .catch((error: unknown) => {
            log.warn(
                { err: error, gameId },
                `Recorded frames for game ${gameId} could not be read`
            )
            return []
        })
    if (frames.length < 3) return null
    return {
        complete: true,
        points: frames.map(frame => {
            const blue = {
                barons: frame.blueBarons,
                dragons: frame.blueDragons,
                gold: frame.blueGold,
                inhibitors: frame.blueInhibitors,
                kills: frame.blueKills,
                towers: frame.blueTowers,
            }
            const red = {
                barons: frame.redBarons,
                dragons: frame.redDragons,
                gold: frame.redGold,
                inhibitors: frame.redInhibitors,
                kills: frame.redKills,
                towers: frame.redTowers,
            }
            return {
                blue: frame.blueGold,
                minute: frame.minute,
                red: frame.redGold,
                ...(weights
                    ? {
                          blueWinProbability: blueWinProbability(
                              weights,
                              blue,
                              red
                          ),
                      }
                    : {}),
                stats: {
                    blue: {
                        dragons: frame.blueDragons.length,
                        kills: frame.blueKills,
                        towers: frame.blueTowers,
                    },
                    red: {
                        dragons: frame.redDragons.length,
                        kills: frame.redKills,
                        towers: frame.redTowers,
                    },
                },
            }
        }),
    }
}

function singleFlight<T>(key: string, build: () => Promise<T>): Promise<T> {
    const running = inFlight.get(key)
    if (running) return running as Promise<T>
    const promise = build().finally(() => inFlight.delete(key))
    inFlight.set(key, promise)
    return promise
}

async function withSnapshot(
    game: EsportsGame,
    teamCodes: Map<string, string>
): Promise<EsportsGame> {
    if (game.state === 'unstarted') return game
    const [snapshot, events] = await Promise.all([
        game.state === 'inProgress'
            ? readValidJson(
                  redis,
                  ESPORTS_KEYS.liveSnapshot(game.id),
                  gameSnapshotSchema
              )
            : finishedSnapshot(game.id, teamCodes),
        readValidJson(redis, ESPORTS_KEYS.events(game.id), gameEventsSchema),
    ])
    return { ...game, events: events ?? [], snapshot }
}

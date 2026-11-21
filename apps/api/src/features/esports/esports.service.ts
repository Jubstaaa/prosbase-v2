import { db, esportsGameFrames, esportsWinModels, leagues, players, teamLeagues, teams } from '@prosbase/db'
import { asc, desc, eq, isNull } from 'drizzle-orm'
import {
    ESPORTS_KEYS,
    blueWinProbability,
    createEntityIndex,
    fetchEventDetails,
    fetchStandings,
    isSettledFrame,
    linkMatch,
    linkSchedule,
    linkStandings,
    loadGameSnapshot,
    loadGoldTimeline,
    normalizeMatch,
    normalizeStandings,
    readValidJson,
    writeJson,
    scheduleSchema,
    gameSnapshotSchema,
    gameEventSchema,
    liveGameRefSchema,
    goldTimelineSchema,
    leagueTournamentsSchema,
} from '@prosbase/lolesports'
import type { GoldTimeline, WinWeights } from '@prosbase/lolesports'
import { z } from 'zod'
import { NotFoundError, UpstreamError } from '../../lib/errors.ts'
import type {
    EsportsGame,
    EsportsGameSnapshot,
    EsportsLeagueTournaments,
    EsportsMatch,
    EsportsSchedule,
    EsportsStandings,
} from '@prosbase/shared'
import { ttlLoader } from '../../lib/ttl-loader.ts'
import { createLogger } from '../../logger.ts'
import { redis } from '../../redis.ts'

const log = createLogger('esports')

// Riot's ids are 18 digits; the cap keeps arbitrary long strings out of the Redis key space.
export const ESPORTS_ID_PATTERN = /^\d{6,20}$/

const ENTITY_INDEX_TTL_MS = 10 * 60_000

const gameEventsSchema = z.array(gameEventSchema)
const liveGameRefsSchema = z.array(liveGameRefSchema)
const catalogSchema = z.array(leagueTournamentsSchema)

// An outage on the feed's side, logged at warn like a Riot outage. The client returns the
// reason rather than throwing, so it travels as context.
function feedUnavailable(reason: string) {
    return new UpstreamError('Esports feed unavailable', { context: { reason }, log: 'warn' })
}
const IMMUTABLE_TTL_S = 30 * 24 * 60 * 60
// A finished game whose feed has nothing (stats never recorded) is remembered briefly so
// every page view does not ask the feed again.
const MISSING_SNAPSHOT_TTL_S = 60 * 60
const MATCH_TTL_S = { inProgress: 10, unstarted: 60, completed: 6 * 60 * 60 }
const INCOMPLETE_TTL_S = 5 * 60
// Unknown match ids are remembered too, so crawling made-up ids cannot hammer the
// unofficial feed and its shared public key.
const UNKNOWN_MATCH_TTL_S = 10 * 60
const NONE = 'none'

// The worker publishes only trustworthy models, so the newest row is the one to use. No row
// (or no table yet) simply means no win probability is shown. The result is wrapped because
// the cache cannot hold a bare null.
const loadWinModel = ttlLoader(ENTITY_INDEX_TTL_MS, async () => {
    const weights = await db
        .select({ weights: esportsWinModels.weights })
        .from(esportsWinModels)
        .orderBy(desc(esportsWinModels.trainedAt))
        .limit(1)
        .then(([row]) => row?.weights ?? null)
        .catch((error) => {
            log.warn({ err: error }, 'Win model could not be loaded')
            return null
        })
    return { weights }
})

async function getWinWeights(): Promise<WinWeights | null> {
    return (await loadWinModel()).weights
}

function withWinProbability(snapshot: EsportsGameSnapshot | null, weights: WinWeights | null) {
    if (!snapshot) return snapshot
    return {
        ...snapshot,
        blueWinProbability: weights && snapshot.hasStats ? blueWinProbability(weights, snapshot.blue, snapshot.red) : null,
    }
}

async function buildEntityIndex() {
    const [teamRows, leagueRows, playerRows] = await Promise.all([
        db
            .select({
                id: teams.id,
                name: teams.name,
                shortName: teams.shortName,
                slug: teams.slug,
                isDisbanded: teams.isDisbanded,
                isRenamed: teams.isRenamed,
            })
            .from(teams),
        db
            .select({ teamId: teamLeagues.teamId, slug: leagues.slug })
            .from(teamLeagues)
            .innerJoin(leagues, eq(teamLeagues.leagueId, leagues.id)),
        db
            .select({
                id: players.id,
                rosterName: players.rosterName,
                slug: players.slug,
                photo: players.photo,
                role: players.role,
                teamId: players.teamId,
                isRetired: players.isRetired,
            })
            .from(players)
            .where(isNull(players.deathdate)),
    ])

    const leagueRowsByTeam = Map.groupBy(leagueRows, (row) => row.teamId)
    return createEntityIndex(
        teamRows.map((team) => ({ ...team, leagueSlugs: (leagueRowsByTeam.get(team.id) ?? []).map((row) => row.slug) })),
        playerRows,
    )
}

const getEntityIndex = ttlLoader(ENTITY_INDEX_TTL_MS, buildEntityIndex)

const inFlight = new Map<string, Promise<unknown>>()

// Concurrent misses for the same key share one build, so a page that suddenly gets many
// viewers (a series just ended) fans out to the feed once rather than once per viewer.
function singleFlight<T>(key: string, build: () => Promise<T>): Promise<T> {
    const running = inFlight.get(key)
    if (running) return running as Promise<T>
    const promise = build().finally(() => inFlight.delete(key))
    inFlight.set(key, promise)
    return promise
}

export async function findEsportsSchedule(): Promise<EsportsSchedule | null> {
    const schedule = await readValidJson(redis, ESPORTS_KEYS.schedule, scheduleSchema)
    return schedule ? linkSchedule(schedule, await getEntityIndex()) : null
}

async function findScheduled(matchId: string) {
    const schedule = await readValidJson(redis, ESPORTS_KEYS.schedule, scheduleSchema)
    if (!schedule) return null
    return [...schedule.live, ...schedule.upcoming, ...schedule.recent].find((event) => event.matchId === matchId) ?? null
}

// A copy that is not JSON, or from an older release that no longer parses, is reloaded like a
// missing one rather than failing the match page.
function parseStoredSnapshot(raw: string): EsportsGameSnapshot | null {
    try {
        return gameSnapshotSchema.safeParse(JSON.parse(raw)).data ?? null
    } catch {
        return null
    }
}

async function finishedSnapshot(gameId: string, teamCodes: Map<string, string>): Promise<EsportsGameSnapshot | null> {
    const key = ESPORTS_KEYS.finalSnapshot(gameId)
    const cached = await redis.get(key)
    if (cached === NONE) return null
    const stored = cached ? parseStoredSnapshot(cached) : null
    if (stored) return stored

    const result = await loadGameSnapshot(gameId, teamCodes)
    if (result.status === 'ok' && isSettledFrame(result.snapshot.frameState, result.snapshot.frameTime)) {
        await writeJson(redis, key, result.snapshot, IMMUTABLE_TTL_S)
        return result.snapshot
    }
    if (result.status === 'empty') await redis.set(key, NONE, 'EX', MISSING_SNAPSHOT_TTL_S)
    return result.status === 'ok' ? result.snapshot : null
}

async function withSnapshot(game: EsportsGame, teamCodes: Map<string, string>): Promise<EsportsGame> {
    if (game.state === 'unstarted') return game
    const [snapshot, events] = await Promise.all([
        game.state === 'inProgress'
            ? readValidJson(redis, ESPORTS_KEYS.liveSnapshot(game.id), gameSnapshotSchema)
            : finishedSnapshot(game.id, teamCodes),
        readValidJson(redis, ESPORTS_KEYS.events(game.id), gameEventsSchema),
    ])
    return { ...game, snapshot, events: events ?? [] }
}

// Right after a series ends its last game can still lack final frames, or only have the
// frames from shortly before the end; caching that for hours would freeze a mid-game
// scoreboard as the result.
export function isMissingFinalFrames(match: EsportsMatch) {
    return match.games.some(
        (game) =>
            game.state === 'completed' &&
            (!game.snapshot || (game.snapshot.hasStats && !isSettledFrame(game.snapshot.frameState, game.snapshot.frameTime))),
    )
}

async function buildMatch(matchId: string): Promise<EsportsMatch | null> {
    const cacheKey = ESPORTS_KEYS.match(matchId)
    const [details, scheduled] = await Promise.all([fetchEventDetails(matchId), findScheduled(matchId)])
    if (details.status === 'error') throw feedUnavailable(details.reason)

    const base = details.status === 'ok' ? normalizeMatch(details.data, scheduled) : null
    if (!base) {
        await redis.set(cacheKey, NONE, 'EX', UNKNOWN_MATCH_TTL_S)
        return null
    }

    // The worker spots games running in the feed before Riot's schedule marks them started.
    const feedLive = new Set(((await readValidJson(redis, ESPORTS_KEYS.liveGames, liveGameRefsSchema)) ?? []).map((ref) => ref.gameId))
    const baseGames = base.games.map((game) => (feedLive.has(game.id) ? { ...game, state: 'inProgress' as const } : game))
    const teamCodes = new Map(base.teams.filter((team) => team.id).map((team) => [team.id!, team.code]))
    const [withSnapshots, weights] = await Promise.all([
        Promise.all(baseGames.map((game) => withSnapshot(game, teamCodes))),
        getWinWeights(),
    ])
    // Event details can list default sides before the draft settles them; the live feed's
    // rosters are the truth, so its team ids win and each lineup sits under its own team.
    const games = withSnapshots.map((game) => ({
        ...game,
        blueTeamId: game.snapshot?.blue.teamId || game.blueTeamId,
        redTeamId: game.snapshot?.red.teamId || game.redTeamId,
        snapshot: withWinProbability(game.snapshot, weights),
    }))
    const match = linkMatch({ ...base, games }, await getEntityIndex())

    await writeJson(redis, cacheKey, match, isMissingFinalFrames(match) ? INCOMPLETE_TTL_S : MATCH_TTL_S[match.state])
    return match
}

export async function findEsportsMatch(matchId: string): Promise<EsportsMatch | null> {
    const cached = await redis.get(ESPORTS_KEYS.match(matchId))
    if (cached) return cached === NONE ? null : (JSON.parse(cached) as EsportsMatch)
    return singleFlight(`match:${matchId}`, () => buildMatch(matchId))
}

async function buildTimeline(gameId: string): Promise<GoldTimeline> {
    const timeline = await loadGoldTimeline(gameId)
    if (!timeline) return { points: [], complete: false }
    await writeJson(redis, ESPORTS_KEYS.timeline(gameId), timeline, timeline.complete ? IMMUTABLE_TTL_S : INCOMPLETE_TTL_S)
    return timeline
}

// Recorded games carry every stat per minute, so their curve can include win probability;
// others fall back to the gold-only curve from the feed.
async function recordedTimeline(gameId: string, weights: WinWeights | null): Promise<GoldTimeline | null> {
    const frames = await db
        .select()
        .from(esportsGameFrames)
        .where(eq(esportsGameFrames.gameId, gameId))
        .orderBy(asc(esportsGameFrames.minute))
        .catch((error) => {
            log.warn({ err: error, gameId }, `Recorded frames for game ${gameId} could not be read`)
            return []
        })
    if (frames.length < 3) return null
    return {
        complete: true,
        points: frames.map((frame) => {
            const blue = {
                gold: frame.blueGold,
                kills: frame.blueKills,
                towers: frame.blueTowers,
                inhibitors: frame.blueInhibitors,
                barons: frame.blueBarons,
                dragons: frame.blueDragons,
            }
            const red = {
                gold: frame.redGold,
                kills: frame.redKills,
                towers: frame.redTowers,
                inhibitors: frame.redInhibitors,
                barons: frame.redBarons,
                dragons: frame.redDragons,
            }
            return {
                minute: frame.minute,
                blue: frame.blueGold,
                red: frame.redGold,
                ...(weights ? { blueWinProbability: blueWinProbability(weights, blue, red) } : {}),
                stats: {
                    blue: { kills: frame.blueKills, towers: frame.blueTowers, dragons: frame.blueDragons.length },
                    red: { kills: frame.redKills, towers: frame.redTowers, dragons: frame.redDragons.length },
                },
            }
        }),
    }
}

export async function getEsportsTimeline(gameId: string): Promise<GoldTimeline> {
    const recorded = await recordedTimeline(gameId, await getWinWeights())
    if (recorded) return recorded
    const cached = await readValidJson(redis, ESPORTS_KEYS.timeline(gameId), goldTimelineSchema)
    return cached ?? singleFlight(`timeline:${gameId}`, () => buildTimeline(gameId))
}

export async function getEsportsTournaments(): Promise<EsportsLeagueTournaments[]> {
    return (await readValidJson(redis, ESPORTS_KEYS.catalog, catalogSchema)) ?? []
}

export async function getEsportsStandings(tournamentId: string): Promise<EsportsStandings> {
    const res = await fetchStandings(tournamentId)
    if (res.status === 'error') throw feedUnavailable(res.reason)
    if (res.status !== 'ok') throw new NotFoundError('Standings not found')

    const catalog = await getEsportsTournaments()
    const leagueSlug = catalog.find((entry) => entry.tournaments.some((tournament) => tournament.id === tournamentId))?.league.slug ?? null
    return linkStandings(normalizeStandings(res.data, tournamentId), await getEntityIndex(), leagueSlug)
}

export function clearEsportsCaches() {
    loadWinModel.clear()
    getEntityIndex.clear()
}

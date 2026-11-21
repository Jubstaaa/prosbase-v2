import { db as defaultDb, esportsGameFrames, esportsGames, esportsWinModels } from '@prosbase/db'
import type { Database } from '@prosbase/db'
import { desc, gte, inArray } from 'drizzle-orm'
import {
    fetchEventDetails as defaultFetchEventDetails,
    isTrustworthy,
    loadGameRecord as defaultLoadGameRecord,
    trainWinModel,
} from '@prosbase/lolesports'
import type { EsportsEvent } from '@prosbase/shared'
import type { GameRecord, JsonStore, WinSample } from '@prosbase/lolesports'
import { createLogger } from '../runtime/logger.ts'

export const RECORDER_LOOP = 'esports-recorder'
export const WIN_MODEL_LOOP = 'esports-win-model'
const recorderLog = createLogger(RECORDER_LOOP)
const winModelLog = createLogger(WIN_MODEL_LOOP)

// A year spans enough patches to calibrate well while still dropping stale metas.
const TRAINING_WINDOW_MS = 365 * 24 * 60 * 60_000
const RETRAIN_AFTER_MS = 24 * 60 * 60_000
const FRAME_BATCH_GAMES = 200

export interface RecorderDeps {
    db: Database
    fetchEventDetails: typeof defaultFetchEventDetails
    loadGameRecord: (gameId: string) => Promise<GameRecord | null>
}

const defaultDeps: RecorderDeps = {
    db: defaultDb,
    fetchEventDetails: defaultFetchEventDetails,
    loadGameRecord: (gameId) => defaultLoadGameRecord(gameId),
}

export type SkipReason = 'feed-unavailable' | 'no-completed-games' | 'already-recorded' | 'game-not-loadable' | 'score-mismatch'
export type SeriesOutcome = { status: 'recorded'; games: number } | { status: 'skipped'; reason: SkipReason }

type SeriesTeams = { id?: string | null; code?: string | null; result?: { gameWins?: number | null } | null }[]
type LoadedGame = { gameId: string; record: GameRecord }

const skipped = (reason: SkipReason): SeriesOutcome => ({ status: 'skipped', reason })

// The score must account for every recorded game, or a missing team (or no teams at all)
// would pass the per-team comparison unchecked.
function winnersMatchScore(games: LoadedGame[], teams: SeriesTeams) {
    const wins = new Map<string, number>()
    for (const { record } of games) {
        const winner = record.blueWon ? record.blueTeamId : record.redTeamId
        wins.set(winner, (wins.get(winner) ?? 0) + 1)
    }
    const scoredGames = teams.reduce((sum, team) => sum + (team.result?.gameWins ?? 0), 0)
    return scoredGames === games.length && teams.every((team) => (wins.get(team.id ?? '') ?? 0) === (team.result?.gameWins ?? 0))
}

async function loadGames(gameIds: string[], loadGameRecord: RecorderDeps['loadGameRecord']) {
    const games: LoadedGame[] = []
    for (const gameId of gameIds) {
        const record = await loadGameRecord(gameId)
        if (!record) return { missing: gameId }
        games.push({ gameId, record })
    }
    return { games }
}

async function writeSeries(db: Database, event: EsportsEvent, games: LoadedGame[], teams: SeriesTeams) {
    const codeOf = new Map(teams.map((team) => [team.id ?? '', team.code ?? '']))
    await db.transaction(async (tx) => {
        for (const { gameId, record } of games) {
            await tx
                .insert(esportsGames)
                .values({
                    gameId,
                    matchId: event.matchId,
                    leagueSlug: event.league.slug,
                    blueTeamId: record.blueTeamId,
                    redTeamId: record.redTeamId,
                    blueTeamCode: codeOf.get(record.blueTeamId) ?? '',
                    redTeamCode: codeOf.get(record.redTeamId) ?? '',
                    blueWon: record.blueWon,
                    durationMin: record.durationMin,
                    patch: record.patch,
                    playedAt: new Date(record.startedAt),
                })
                .onConflictDoNothing()
            if (record.frames.length === 0) continue
            await tx
                .insert(esportsGameFrames)
                .values(
                    record.frames.map((frame) => ({
                        gameId,
                        minute: frame.minute,
                        blueGold: frame.blue.gold,
                        redGold: frame.red.gold,
                        blueKills: frame.blue.kills,
                        redKills: frame.red.kills,
                        blueTowers: frame.blue.towers,
                        redTowers: frame.red.towers,
                        blueInhibitors: frame.blue.inhibitors,
                        redInhibitors: frame.red.inhibitors,
                        blueBarons: frame.blue.barons,
                        redBarons: frame.red.barons,
                        blueDragons: frame.blue.dragons,
                        redDragons: frame.red.dragons,
                    })),
                )
                .onConflictDoNothing()
        }
    })
}

// Records every finished game of a series, or none of them: the inferred winners must
// reproduce the official series score, which is the only check the feed allows.
export async function recordSeries(event: EsportsEvent, deps: Partial<RecorderDeps> = {}): Promise<SeriesOutcome> {
    const { db, fetchEventDetails, loadGameRecord } = { ...defaultDeps, ...deps }
    const { matchId } = event

    const details = await fetchEventDetails(matchId)
    if (details.status !== 'ok') {
        recorderLog.warn(
            { matchId, reason: details.status === 'error' ? details.reason : details.status },
            `Series ${matchId}: feed unavailable`,
        )
        return skipped('feed-unavailable')
    }
    const match = details.data.data?.event?.match
    const gameIds = (match?.games ?? []).flatMap((game) => (game.id && game.state === 'completed' ? [game.id] : []))
    if (gameIds.length === 0) return skipped('no-completed-games')

    const known = await db.select({ gameId: esportsGames.gameId }).from(esportsGames).where(inArray(esportsGames.gameId, gameIds))
    if (known.length === gameIds.length) return skipped('already-recorded')

    const loaded = await loadGames(gameIds, loadGameRecord)
    if (!loaded.games) {
        // Info, not warn: leagues that switch live stats off leave such series behind for good.
        recorderLog.info({ matchId, gameId: loaded.missing }, `Series ${matchId}: game ${loaded.missing} has no usable record, skipped`)
        return skipped('game-not-loadable')
    }

    const teams = match?.teams ?? []
    if (!winnersMatchScore(loaded.games, teams)) {
        recorderLog.warn({ matchId }, `Series ${matchId} winners do not match the score, skipped`)
        return skipped('score-mismatch')
    }

    await writeSeries(db, event, loaded.games, teams)
    return { status: 'recorded', games: loaded.games.length }
}

// Writes are all-or-nothing per series, so one stored game means the whole series is stored.
async function recordedMatchIds(db: Database, matchIds: string[]) {
    if (matchIds.length === 0) return new Set<string>()
    const rows = await db.select({ matchId: esportsGames.matchId }).from(esportsGames).where(inArray(esportsGames.matchId, matchIds))
    return new Set(rows.map((row) => row.matchId))
}

// A series that loads but cannot be verified stays that way between runs; without a memory it
// would be fetched and logged again every 10 minutes. A day lets a corrected feed through.
const UNRECORDABLE_TTL_S = 24 * 60 * 60
const UNRECORDABLE: ReadonlySet<SkipReason> = new Set(['game-not-loadable', 'score-mismatch'])

export interface SkipMemory {
    recent(matchIds: string[]): Promise<Set<string>>
    remember(matchId: string, reason: SkipReason): Promise<void>
}

export function storeSkipMemory(store: JsonStore): SkipMemory {
    const key = (matchId: string) => `esports-recorder:unrecordable:${matchId}`
    return {
        recent: async (matchIds) => {
            const hits = await Promise.all(matchIds.map((matchId) => store.get(key(matchId))))
            return new Set(matchIds.filter((_, index) => hits[index] !== null))
        },
        remember: async (matchId, reason) => {
            await store.set(key(matchId), reason, 'EX', UNRECORDABLE_TTL_S)
        },
    }
}

function logRun(series: number, recorded: number, skipped: Map<SkipReason, number>) {
    if (series === 0) return
    recorderLog.info(
        { recorded, skipped: Object.fromEntries(skipped) },
        `Recorded ${recorded} games from ${series} series, skipped ${JSON.stringify(Object.fromEntries(skipped))}`,
    )
    if (recorded === 0 && skipped.get('no-completed-games') === series) {
        recorderLog.warn({ series, recorded }, `None of ${series} finished series had a finished game; has the feed changed?`)
    }
}

export async function recordRecentSeries(
    events: EsportsEvent[],
    gameBudget: number,
    deps: Partial<RecorderDeps> & { skipMemory: SkipMemory },
) {
    const { db } = { ...defaultDeps, ...deps }
    const stored = await recordedMatchIds(
        db,
        events.map((event) => event.matchId),
    )
    const unrecorded = events.filter((series) => !stored.has(series.matchId))
    const unrecordable = await deps.skipMemory.recent(unrecorded.map((event) => event.matchId))

    let recorded = 0
    let series = 0
    const skipped = new Map<SkipReason, number>()
    for (const event of unrecorded.filter((candidate) => !unrecordable.has(candidate.matchId))) {
        if (recorded >= gameBudget) break
        series++
        const outcome = await recordSeries(event, deps)
        if (outcome.status === 'recorded') {
            recorded += outcome.games
            continue
        }
        skipped.set(outcome.reason, (skipped.get(outcome.reason) ?? 0) + 1)
        if (UNRECORDABLE.has(outcome.reason)) await deps.skipMemory.remember(event.matchId, outcome.reason)
    }

    logRun(series, recorded, skipped)
    return recorded
}

export async function retrainWinModel({ force = false, db = defaultDb }: { force?: boolean; db?: Database } = {}) {
    const [latest] = await db
        .select({ trainedAt: esportsWinModels.trainedAt })
        .from(esportsWinModels)
        .orderBy(desc(esportsWinModels.trainedAt))
        .limit(1)
    if (!force && latest && Date.now() - latest.trainedAt.getTime() < RETRAIN_AFTER_MS) return

    const games = await db
        .select({ gameId: esportsGames.gameId, blueWon: esportsGames.blueWon })
        .from(esportsGames)
        .where(gte(esportsGames.playedAt, new Date(Date.now() - TRAINING_WINDOW_MS)))
    if (games.length === 0) return
    const blueWon = new Map(games.map((game) => [game.gameId, game.blueWon]))

    // Loaded a slice of games at a time so raw rows never pile up next to the samples.
    const samples: WinSample[] = []
    for (let i = 0; i < games.length; i += FRAME_BATCH_GAMES) {
        const batch = games.slice(i, i + FRAME_BATCH_GAMES).map((game) => game.gameId)
        const frames = await db.select().from(esportsGameFrames).where(inArray(esportsGameFrames.gameId, batch))
        for (const frame of frames) {
            samples.push({
                gameId: frame.gameId,
                blueWon: blueWon.get(frame.gameId) ?? false,
                blue: {
                    gold: frame.blueGold,
                    kills: frame.blueKills,
                    towers: frame.blueTowers,
                    inhibitors: frame.blueInhibitors,
                    barons: frame.blueBarons,
                    dragons: frame.blueDragons,
                },
                red: {
                    gold: frame.redGold,
                    kills: frame.redKills,
                    towers: frame.redTowers,
                    inhibitors: frame.redInhibitors,
                    barons: frame.redBarons,
                    dragons: frame.redDragons,
                },
            })
        }
    }
    const { weights, metrics } = trainWinModel(samples)
    if (!isTrustworthy(metrics)) {
        winModelLog.warn(
            { games: metrics.games, logLoss: metrics.logLoss, baseline: metrics.baselineLogLoss },
            'Model not published: too few games, no better than the baseline, or poorly calibrated',
        )
        return
    }
    await db.insert(esportsWinModels).values({ weights, metrics, games: metrics.games })
    winModelLog.info(
        { games: metrics.games, accuracy: metrics.accuracy },
        `Published model on ${metrics.games} games, accuracy ${metrics.accuracy}`,
    )
}

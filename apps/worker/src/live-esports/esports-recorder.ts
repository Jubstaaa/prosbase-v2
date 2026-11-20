import { db as defaultDb, esportsGameFrames, esportsGames, esportsWinModels } from '@prosbase/db'
import type { Database } from '@prosbase/db'
import { desc, gte, inArray } from 'drizzle-orm'
import {
    ESPORTS_KEYS,
    fetchEventDetails as defaultFetchEventDetails,
    isTrustworthy,
    loadGameRecord as defaultLoadGameRecord,
    readValidJson,
    scheduleSchema,
    trainWinModel,
} from '@prosbase/lolesports'
import type { EsportsEvent } from '@prosbase/shared'
import type { GameRecord, JsonStore, WinSample } from '@prosbase/lolesports'
import { createLogger } from '../runtime/logger.ts'

// Named like the loops that run these, so a loop's failures and its own lines share a module.
const recorderLog = createLogger('esports-recorder')
const winModelLog = createLogger('esports-win-model')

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

// Records every finished game of a series, or none of them: the inferred winners must
// reproduce the official series score, which is the only check the feed allows.
export async function recordSeries(event: EsportsEvent, deps: Partial<RecorderDeps> = {}): Promise<number> {
    const { db, fetchEventDetails, loadGameRecord } = { ...defaultDeps, ...deps }
    const details = await fetchEventDetails(event.matchId)
    if (details.status !== 'ok') return 0
    const match = details.data.data?.event?.match
    const games = (match?.games ?? []).filter((game) => game.id && game.state === 'completed')
    if (games.length === 0) return 0

    const known = await db
        .select({ gameId: esportsGames.gameId })
        .from(esportsGames)
        .where(
            inArray(
                esportsGames.gameId,
                games.map((game) => game.id!),
            ),
        )
    if (known.length === games.length) return 0

    const records: { gameId: string; record: GameRecord }[] = []
    for (const game of games) {
        const record = await loadGameRecord(game.id!)
        if (!record) return 0
        records.push({ gameId: game.id!, record })
    }

    const wins = new Map<string, number>()
    for (const { record } of records) {
        const winner = record.blueWon ? record.blueTeamId : record.redTeamId
        wins.set(winner, (wins.get(winner) ?? 0) + 1)
    }
    const teams = match?.teams ?? []
    // The score must account for every recorded game, or a missing team (or no teams at all)
    // would pass the per-team comparison unchecked.
    const scoredGames = teams.reduce((sum, team) => sum + (team.result?.gameWins ?? 0), 0)
    const consistent =
        scoredGames === records.length && teams.every((team) => (wins.get(team.id ?? '') ?? 0) === (team.result?.gameWins ?? 0))
    if (!consistent) {
        recorderLog.warn({ matchId: event.matchId }, `Series ${event.matchId} winners do not match the score, skipped`)
        return 0
    }

    const codeOf = new Map(teams.map((team) => [team.id ?? '', team.code ?? '']))
    await db.transaction(async (tx) => {
        for (const { gameId, record } of records) {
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
    return records.length
}

export async function recordRecentSeries(events: EsportsEvent[], gameBudget: number, deps: Partial<RecorderDeps> = {}) {
    let recorded = 0
    for (const event of events) {
        if (recorded >= gameBudget) break
        recorded += await recordSeries(event, deps)
    }
    if (recorded > 0) recorderLog.info({ recorded }, `Recorded ${recorded} games`)
    return recorded
}

// The recent series of the schedule the schedule loop last published.
export async function recordFinishedSeries(store: JsonStore, gameBudget: number, deps: Partial<RecorderDeps> = {}) {
    const schedule = await readValidJson(store, ESPORTS_KEYS.schedule, scheduleSchema)
    return schedule ? recordRecentSeries(schedule.recent, gameBudget, deps) : 0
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

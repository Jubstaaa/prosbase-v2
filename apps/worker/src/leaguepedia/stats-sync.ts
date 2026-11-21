import { db as defaultDb, scoreboardPlayers } from '@prosbase/db'
import type { Database } from '@prosbase/db'
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { cargoExport as defaultCargoExport, cargoValue, parseCargoRows, type CargoValue } from './cargo.ts'
import { createLogger } from '../runtime/logger.ts'
import { startGuardedLoop } from '../runtime/loop.ts'

const log = createLogger('stats-sync')

const PAGE_LIMIT = 1000

export interface StatsSyncDeps {
    db: Database
    cargoExport: typeof defaultCargoExport
}

const defaultDeps: StatsSyncDeps = { db: defaultDb, cargoExport: defaultCargoExport }
const OVERLAP_MS = 3 * 24 * 60 * 60 * 1000

const FIELDS = [
    'SP.UniqueLine=UniqueLine',
    'P._pageID=PlayerId',
    'SP.Link=Link',
    'SP.Champion=Champion',
    'SP.Role=Role',
    'SP.Kills=Kills',
    'SP.Deaths=Deaths',
    'SP.Assists=Assists',
    'SP.Gold=Gold',
    'SP.CS=CS',
    'SP.DamageToChampions=DamageToChampions',
    'SP.VisionScore=VisionScore',
    'SP.TeamKills=TeamKills',
    'SP.TeamGold=TeamGold',
    'SP.PlayerWin=PlayerWin',
    'SP.Team=Team',
    'SP.OverviewPage=OverviewPage',
    'SG.Tournament=Tournament',
    'SG.Gamelength_Number=GameLength',
    'SG.DateTime_UTC=PlayedAt',
].join(',')

export const scoreboardRow = z.object({
    UniqueLine: cargoValue,
    PlayerId: cargoValue,
    Link: cargoValue,
    Champion: cargoValue,
    Role: cargoValue,
    Kills: cargoValue,
    Deaths: cargoValue,
    Assists: cargoValue,
    Gold: cargoValue,
    CS: cargoValue,
    DamageToChampions: cargoValue,
    VisionScore: cargoValue,
    TeamKills: cargoValue,
    TeamGold: cargoValue,
    PlayerWin: cargoValue,
    Team: cargoValue,
    OverviewPage: cargoValue,
    Tournament: cargoValue,
    GameLength: cargoValue,
    PlayedAt: cargoValue,
})

type ScoreboardLine = z.infer<typeof scoreboardRow>
type StatField = 'Kills' | 'Deaths' | 'Assists' | 'Gold' | 'CS' | 'DamageToChampions' | 'VisionScore' | 'TeamKills' | 'TeamGold'

const STAT_FIELDS: StatField[] = ['Kills', 'Deaths', 'Assists', 'Gold', 'CS', 'DamageToChampions', 'VisionScore', 'TeamKills', 'TeamGold']

// Cargo sends a field it has no value for as null or '' (or leaves it out). That is a
// documented 0 for a stat and an unknown game length, not a malformed value.
function readNumber(value: CargoValue): number | null | 'malformed' {
    if (value == null || value === '') return null
    const n = Number(value)
    return Number.isFinite(n) ? n : 'malformed'
}

function toScoreboardValue(r: ScoreboardLine, stats: Record<StatField, number>, gameLengthMin: number | null) {
    return {
        uniqueLine: String(r.UniqueLine),
        playerId: Number(r.PlayerId),
        playerLink: String(r.Link ?? ''),
        champion: String(r.Champion ?? ''),
        role: r.Role ? String(r.Role) : null,
        kills: stats.Kills,
        deaths: stats.Deaths,
        assists: stats.Assists,
        gold: stats.Gold,
        cs: stats.CS,
        damageToChampions: stats.DamageToChampions,
        visionScore: stats.VisionScore,
        teamKills: stats.TeamKills,
        teamGold: stats.TeamGold,
        win: String(r.PlayerWin ?? '').toLowerCase() === 'yes',
        team: r.Team ? String(r.Team) : null,
        overviewPage: String(r.OverviewPage ?? ''),
        tournament: r.Tournament ? String(r.Tournament) : null,
        gameLengthMin,
        playedAt: parsePlayedAt(r.PlayedAt),
    }
}

// Rows are insert-only, so a line with a stat that is not a number is left out rather than
// stored with a made-up 0 for good; a later run that overlaps it can store a corrected line.
// The game length column is nullable, so a bad length only costs that field. `malformed`
// lists the unique lines per field for the log.
export function scoreboardValues(lines: ScoreboardLine[]) {
    const malformed = new Map<string, string[]>()
    const flag = (field: string, line: string) => malformed.set(field, [...(malformed.get(field) ?? []), line])

    const values = lines
        .filter((r) => r.PlayerId && r.UniqueLine)
        .flatMap((r) => {
            const uniqueLine = String(r.UniqueLine)
            const stats = {} as Record<StatField, number>
            const badStats = STAT_FIELDS.filter((field) => {
                const n = readNumber(r[field])
                stats[field] = n === 'malformed' ? 0 : (n ?? 0)
                return n === 'malformed'
            })
            const gameLength = readNumber(r.GameLength)
            if (gameLength === 'malformed') flag('GameLength', uniqueLine)
            for (const field of badStats) flag(field, uniqueLine)
            if (badStats.length > 0) return []
            return [toScoreboardValue(r, stats, gameLength === 'malformed' ? null : gameLength)]
        })

    return { values, malformed }
}

const SAMPLE_LINES = 3

function logMalformed(malformed: Map<string, string[]>, offset: number) {
    if (malformed.size === 0) return
    const counts = Object.fromEntries([...malformed].map(([field, lines]) => [field, lines.length]))
    const samples = Object.fromEntries([...malformed].map(([field, lines]) => [field, lines.slice(0, SAMPLE_LINES)]))
    log.warn(
        { malformed: counts, samples, offset },
        `Non-numeric stats at offset ${offset}, lines left out or length unknown: ${JSON.stringify(counts)}`,
    )
}

function parsePlayedAt(value: CargoValue): Date | null {
    if (!value) return null
    const iso = String(value).replace(' ', 'T') + 'Z'
    const date = new Date(iso)
    return Number.isNaN(date.getTime()) ? null : date
}

function toCargoTimestamp(date: Date): string {
    return date.toISOString().slice(0, 19).replace('T', ' ')
}

// An unbounded query over ScoreboardPlayers+ScoreboardGames+Players makes Cargo
// answer 503 ("Backend fetch failed") after ~16s, so this must produce a bounded
// window once any row exists. Only an empty table yields null; that unbounded pull
// cannot succeed either, so history is loaded in slices by scripts/backfill-stats.ts.
export function computeSyncSince(newest: Date | string | null | undefined): string | null {
    if (!newest) return null
    const newestMs = new Date(newest).getTime()
    if (!Number.isFinite(newestMs)) return null
    return toCargoTimestamp(new Date(newestMs - OVERLAP_MS))
}

async function resolveSince(db: Database): Promise<string | null> {
    const [row] = await db.select({ max: sql<string | null>`max(${scoreboardPlayers.playedAt})` }).from(scoreboardPlayers)
    return computeSyncSince(row?.max)
}

export async function runStatsSync(sinceOverride?: string, untilOverride?: string, overrides: Partial<StatsSyncDeps> = {}) {
    const { db, cargoExport } = { ...defaultDeps, ...overrides }
    const since = sinceOverride ?? (await resolveSince(db))
    let where = ''
    if (since) where = `SG.DateTime_UTC >= '${since}'`
    if (untilOverride) where += (where ? ' AND ' : '') + `SG.DateTime_UTC < '${untilOverride}'`
    log.info(`Fetching scoreboard rows ${where || '(all history)'}`)

    const query = {
        tables: 'ScoreboardPlayers=SP,ScoreboardGames=SG,Players=P',
        joinOn: 'SP.GameId=SG.GameId,SP.Link=P.OverviewPage',
        fields: FIELDS,
        orderBy: 'SG.DateTime_UTC',
        where,
    }
    let offset = 0
    let total = 0

    while (true) {
        const batch = await cargoExport(query, PAGE_LIMIT, offset)
        if (batch.length === 0) break

        const { values, malformed } = scoreboardValues(parseCargoRows(query.tables, scoreboardRow, batch))
        logMalformed(malformed, offset)

        if (values.length > 0) {
            // Scoreboard rows are immutable historical facts; skip existing.
            await db.insert(scoreboardPlayers).values(values).onConflictDoNothing({ target: scoreboardPlayers.uniqueLine })
            total += values.length
        }

        log.debug({ total, offset }, `Processed ${total} rows (offset ${offset})`)
        if (batch.length < PAGE_LIMIT) break
        offset += PAGE_LIMIT
    }

    log.info({ total }, `Done. ${total} rows processed; rows already stored were skipped`)
}

export function startStatsSyncLoop() {
    return startGuardedLoop({
        name: 'stats-sync',
        intervalMs: 6 * 60 * 60 * 1000,
        startupDelayMs: 90_000,
        run: () => runStatsSync(),
    })
}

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
type NumericField =
    'Kills' | 'Deaths' | 'Assists' | 'Gold' | 'CS' | 'DamageToChampions' | 'VisionScore' | 'TeamKills' | 'TeamGold' | 'GameLength'

// Cargo sends an empty stat as null or '', which counts as 0. Anything else that is not a
// number still stores as 0, but is counted per field so the run can report it.
function statReader(malformed: Map<string, number>) {
    return (line: ScoreboardLine, field: NumericField): number => {
        const n = Number(line[field])
        if (Number.isFinite(n)) return n
        malformed.set(field, (malformed.get(field) ?? 0) + 1)
        return 0
    }
}

export function scoreboardValues(lines: ScoreboardLine[]) {
    const malformed = new Map<string, number>()
    const stat = statReader(malformed)

    const values = lines
        .filter((r) => r.PlayerId && r.UniqueLine)
        .map((r) => ({
            uniqueLine: String(r.UniqueLine),
            playerId: Number(r.PlayerId),
            playerLink: String(r.Link ?? ''),
            champion: String(r.Champion ?? ''),
            role: r.Role ? String(r.Role) : null,
            kills: stat(r, 'Kills'),
            deaths: stat(r, 'Deaths'),
            assists: stat(r, 'Assists'),
            gold: stat(r, 'Gold'),
            cs: stat(r, 'CS'),
            damageToChampions: stat(r, 'DamageToChampions'),
            visionScore: stat(r, 'VisionScore'),
            teamKills: stat(r, 'TeamKills'),
            teamGold: stat(r, 'TeamGold'),
            win: String(r.PlayerWin ?? '').toLowerCase() === 'yes',
            team: r.Team ? String(r.Team) : null,
            overviewPage: String(r.OverviewPage ?? ''),
            tournament: r.Tournament ? String(r.Tournament) : null,
            gameLengthMin: r.GameLength != null ? stat(r, 'GameLength') : null,
            playedAt: parsePlayedAt(r.PlayedAt),
        }))

    return { values, malformed }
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
        if (malformed.size > 0) {
            const fields = Object.fromEntries(malformed)
            log.warn({ malformed: fields, offset }, `Non-numeric stats stored as 0 at offset ${offset}: ${JSON.stringify(fields)}`)
        }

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

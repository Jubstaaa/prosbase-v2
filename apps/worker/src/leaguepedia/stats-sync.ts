import type { Database } from '@prosbase/db'

import { db as defaultDb, scoreboardPlayers } from '@prosbase/db'
import { sql } from 'drizzle-orm'
import { z } from 'zod'

import { createLogger } from '../runtime/logger.ts'
import { startGuardedLoop } from '../runtime/loop.ts'
import {
    cargoValue,
    type CargoValue,
    cargoExport as defaultCargoExport,
    parseCargoRows,
} from './cargo.ts'

const log = createLogger('stats-sync')

const PAGE_LIMIT = 1000

export interface StatsSyncDeps {
    cargoExport: typeof defaultCargoExport
    db: Database
}

const defaultDeps: StatsSyncDeps = {
    cargoExport: defaultCargoExport,
    db: defaultDb,
}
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
    Assists: cargoValue,
    Champion: cargoValue,
    CS: cargoValue,
    DamageToChampions: cargoValue,
    Deaths: cargoValue,
    GameLength: cargoValue,
    Gold: cargoValue,
    Kills: cargoValue,
    Link: cargoValue,
    OverviewPage: cargoValue,
    PlayedAt: cargoValue,
    PlayerId: cargoValue,
    PlayerWin: cargoValue,
    Role: cargoValue,
    Team: cargoValue,
    TeamGold: cargoValue,
    TeamKills: cargoValue,
    Tournament: cargoValue,
    UniqueLine: cargoValue,
    VisionScore: cargoValue,
})

type ScoreboardLine = z.infer<typeof scoreboardRow>
type StatField =
    | 'Assists'
    | 'CS'
    | 'DamageToChampions'
    | 'Deaths'
    | 'Gold'
    | 'Kills'
    | 'TeamGold'
    | 'TeamKills'
    | 'VisionScore'

const STAT_FIELDS: StatField[] = [
    'Kills',
    'Deaths',
    'Assists',
    'Gold',
    'CS',
    'DamageToChampions',
    'VisionScore',
    'TeamKills',
    'TeamGold',
]

export function scoreboardValues(lines: ScoreboardLine[]) {
    const malformed = new Map<string, string[]>()
    const flag = (field: string, line: string) =>
        malformed.set(field, [...(malformed.get(field) ?? []), line])

    const values = lines
        .filter(r => r.PlayerId && r.UniqueLine)
        .flatMap(r => {
            const uniqueLine = String(r.UniqueLine)
            const stats = {} as Record<StatField, number>
            const badStats = STAT_FIELDS.filter(field => {
                const n = readNumber(r[field])
                stats[field] = n === 'malformed' ? 0 : (n ?? 0)
                return n === 'malformed'
            })
            const gameLength = readNumber(r.GameLength)
            if (gameLength === 'malformed') flag('GameLength', uniqueLine)
            for (const field of badStats) flag(field, uniqueLine)
            if (badStats.length > 0) return []
            return [
                toScoreboardValue(
                    r,
                    stats,
                    gameLength === 'malformed' ? null : gameLength
                ),
            ]
        })

    return { malformed, values }
}

function readNumber(value: CargoValue): 'malformed' | null | number {
    if (value == null || value === '') return null
    const n = Number(value)
    return Number.isFinite(n) ? n : 'malformed'
}

function toScoreboardValue(
    r: ScoreboardLine,
    stats: Record<StatField, number>,
    gameLengthMin: null | number
) {
    return {
        assists: stats.Assists,
        champion: String(r.Champion ?? ''),
        cs: stats.CS,
        damageToChampions: stats.DamageToChampions,
        deaths: stats.Deaths,
        gameLengthMin,
        gold: stats.Gold,
        kills: stats.Kills,
        overviewPage: String(r.OverviewPage ?? ''),
        playedAt: parsePlayedAt(r.PlayedAt),
        playerId: Number(r.PlayerId),
        playerLink: String(r.Link ?? ''),
        role: r.Role ? String(r.Role) : null,
        team: r.Team ? String(r.Team) : null,
        teamGold: stats.TeamGold,
        teamKills: stats.TeamKills,
        tournament: r.Tournament ? String(r.Tournament) : null,
        uniqueLine: String(r.UniqueLine),
        visionScore: stats.VisionScore,
        win: String(r.PlayerWin ?? '').toLowerCase() === 'yes',
    }
}

const SAMPLE_LINES = 3

export function computeSyncSince(
    newest: Date | null | string | undefined
): null | string {
    if (!newest) return null
    const newestMs = new Date(newest).getTime()
    if (!Number.isFinite(newestMs)) return null
    return toCargoTimestamp(new Date(newestMs - OVERLAP_MS))
}

export async function runStatsSync(
    sinceOverride?: string,
    untilOverride?: string,
    overrides: Partial<StatsSyncDeps> = {}
) {
    const { cargoExport, db } = { ...defaultDeps, ...overrides }
    const since = sinceOverride ?? (await resolveSince(db))
    let where = ''
    if (since) where = `SG.DateTime_UTC >= '${since}'`
    if (untilOverride)
        where += (where ? ' AND ' : '') + `SG.DateTime_UTC < '${untilOverride}'`
    log.info(`Fetching scoreboard rows ${where || '(all history)'}`)

    const query = {
        fields: FIELDS,
        joinOn: 'SP.GameId=SG.GameId,SP.Link=P.OverviewPage',
        orderBy: 'SG.DateTime_UTC',
        tables: 'ScoreboardPlayers=SP,ScoreboardGames=SG,Players=P',
        where,
    }
    let offset = 0
    let total = 0

    for (;;) {
        const batch = await cargoExport(query, PAGE_LIMIT, offset)
        if (batch.length === 0) break

        const { malformed, values } = scoreboardValues(
            parseCargoRows(query.tables, scoreboardRow, batch)
        )
        logMalformed(malformed, offset)

        if (values.length > 0) {
            await db
                .insert(scoreboardPlayers)
                .values(values)
                .onConflictDoNothing({ target: scoreboardPlayers.uniqueLine })
            total += values.length
        }

        log.debug(
            { offset, total },
            `Processed ${total} rows (offset ${offset})`
        )
        if (batch.length < PAGE_LIMIT) break
        offset += PAGE_LIMIT
    }

    log.info(
        { total },
        `Done. ${total} rows processed; rows already stored were skipped`
    )
}

export function startStatsSyncLoop() {
    return startGuardedLoop({
        intervalMs: 6 * 60 * 60 * 1000,
        name: 'stats-sync',
        run: () => runStatsSync(),
        startupDelayMs: 90_000,
    })
}

function logMalformed(malformed: Map<string, string[]>, offset: number) {
    if (malformed.size === 0) return
    const counts = Object.fromEntries(
        [...malformed].map(([field, lines]) => [field, lines.length])
    )
    const samples = Object.fromEntries(
        [...malformed].map(([field, lines]) => [
            field,
            lines.slice(0, SAMPLE_LINES),
        ])
    )
    log.warn(
        { malformed: counts, offset, samples },
        `Non-numeric stats at offset ${offset}, lines left out or length unknown: ${JSON.stringify(counts)}`
    )
}

function parsePlayedAt(value: CargoValue): Date | null {
    if (!value) return null
    const iso = String(value).replace(' ', 'T') + 'Z'
    const date = new Date(iso)
    return Number.isNaN(date.getTime()) ? null : date
}

async function resolveSince(db: Database): Promise<null | string> {
    const [row] = await db
        .select({ max: sql<null | string>`max(${scoreboardPlayers.playedAt})` })
        .from(scoreboardPlayers)
    return computeSyncSince(row?.max)
}

function toCargoTimestamp(date: Date): string {
    return date.toISOString().slice(0, 19).replace('T', ' ')
}

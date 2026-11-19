import { sql, eq, and } from 'drizzle-orm'
import { APEX_TIERS, RANK_TIERS, RANKS } from '@prosbase/types'
import { QueryBuilder } from 'drizzle-orm/pg-core'
import type { AnyColumn, SQL } from 'drizzle-orm'
import { db } from './connection.ts'
import type { Database } from './connection.ts'
import { summoners } from './schema/summoners.ts'
import { summonerArchives } from './schema/archives.ts'

export const ARCHIVE_TOP_POSITIONS = 100

type RankExpression = AnyColumn | SQL

// The only two places a rank is turned into a comparable number, both generated from
// RANKS in @prosbase/types. Tier names are compile-time constants, so inlining them is safe.
const quoted = (value: string) => `'${value}'`
const highestFirst = <T>(values: readonly T[]) => [...values].reverse()

// Each tier is worth 10000 more than the one below; the apex tiers all sit on Master's base.
const tierBase = (tier: string) => (RANK_TIERS.indexOf(APEX_TIERS.includes(tier) ? APEX_TIERS[0]! : tier) + 1) * 10000
const tierBases = sql.raw(
    highestFirst(RANK_TIERS)
        .map((tier) => `WHEN ${quoted(tier)} THEN ${tierBase(tier)}`)
        .join(' '),
)
const apexTierList = sql.raw(APEX_TIERS.map(quoted).join(', '))

// Master, Grandmaster and Challenger are one LP ladder whose cut-offs Riot moves, so among
// them only LP counts.
export function peakScore(rank: RankExpression, leaguePoints: RankExpression) {
    return sql<number>`(CASE WHEN ${rank} IS NULL THEN 0 ELSE
        CASE split_part(${rank}, ' ', 1) ${tierBases} ELSE 0 END
        + CASE WHEN split_part(${rank}, ' ', 1) IN (${apexTierList}) THEN 0 ELSE
            CASE split_part(${rank}, ' ', 2) WHEN 'I' THEN 3000 WHEN 'II' THEN 2000 WHEN 'III' THEN 1000 ELSE 0 END END
        + COALESCE(${leaguePoints}, 0) END)::int`
}

const LADDER_FLOOR = RANKS.indexOf('EMERALD IV')
const ladderSteps = highestFirst(RANKS.map((rank, score) => ({ rank, score })).slice(LADDER_FLOOR)).map(({ rank, score }) => {
    const tier = rank.split(' ')[0]!
    return { pattern: APEX_TIERS.includes(tier) ? `${tier}%` : rank, score }
})

// The leaderboard's order, deliberately unlike peakScore: Challenger, Grandmaster and Master
// rank as separate tiers, and everything below Emerald ties at 0 (the value of the
// hand-written CASE this replaced, kept so the leaderboard order does not move).
export function ladderScore(rank: RankExpression) {
    const steps = ladderSteps.map(({ pattern, score }) => sql`WHEN ${rank} LIKE ${sql.raw(quoted(pattern))} THEN ${sql.raw(String(score))}`)
    return sql<number>`CASE ${sql.join(steps, sql` `)} ELSE 0 END`
}

const incomingScore = peakScore(sql`excluded.rank`, sql`excluded.league_points`)
const storedScore = peakScore(summoners.peakedRank, summoners.peakedLp)

// ON CONFLICT set clause: the stored peak only moves when the incoming rank beats it.
export const keepHigherPeak = {
    peakedRank: sql`CASE WHEN ${incomingScore} >= ${storedScore} THEN excluded.rank ELSE ${summoners.peakedRank} END`,
    peakedLp: sql`CASE WHEN ${incomingScore} >= ${storedScore} THEN excluded.league_points ELSE ${summoners.peakedLp} END`,
}

// Built without a connection so importing this package never needs DATABASE_URL.
const queryBuilder = new QueryBuilder()

// Every split peak an account has: one row per archived split, plus the live peak of the
// split still running (splitId null).
export const peakHistory = queryBuilder
    .select({
        summonerId: summonerArchives.summonerId,
        playerId: sql<number | null>`${summoners.playerId}`.as('player_id'),
        splitId: sql<number | null>`${summonerArchives.splitId}`.as('split_id'),
        region: sql<string>`COALESCE(${summonerArchives.region}, ${summoners.region})`.as('region'),
        rank: sql<string | null>`${summonerArchives.rank}`.as('rank'),
        leaguePoints: sql<number>`${summonerArchives.peakedLp}`.as('league_points'),
        regionPosition: sql<number | null>`${summonerArchives.regionPosition}`.as('region_position'),
        score: peakScore(summonerArchives.rank, summonerArchives.peakedLp).as('score'),
    })
    .from(summonerArchives)
    .innerJoin(summoners, eq(summonerArchives.summonerId, summoners.id))
    .unionAll(
        queryBuilder
            .select({
                summonerId: summoners.id,
                playerId: sql<number | null>`${summoners.playerId}`.as('player_id'),
                splitId: sql<number | null>`NULL::int`.as('split_id'),
                region: sql<string>`${summoners.region}`.as('region'),
                rank: sql<string | null>`${summoners.peakedRank}`.as('rank'),
                leaguePoints: sql<number>`COALESCE(${summoners.peakedLp}, 0)`.as('league_points'),
                regionPosition: sql<number | null>`NULL::int`.as('region_position'),
                score: peakScore(summoners.peakedRank, summoners.peakedLp).as('score'),
            })
            .from(summoners),
    )
    .as('peak_history')

// Stores each player's best peak across all accounts and splits; players.peak_lp is its
// score so the pros list can sort on it.
export async function refreshPlayerPeaks() {
    await db.execute(sql`
        WITH best AS (
            SELECT DISTINCT ON (player_id) player_id, rank, league_points, region, split_id, score
            FROM ${peakHistory}
            WHERE player_id IS NOT NULL
            ORDER BY player_id, score DESC, split_id DESC NULLS LAST
        ), target AS (
            SELECT p.id, COALESCE(b.score, 0) AS score, b.rank, b.league_points, b.region, b.split_id
            FROM players p LEFT JOIN best b ON b.player_id = p.id
        )
        UPDATE players p SET
            peak_lp = t.score,
            peak_rank = t.rank,
            peak_league_points = t.league_points,
            peak_region = t.region,
            peak_split_id = t.split_id
        FROM target t
        WHERE t.id = p.id
          AND (p.peak_lp, p.peak_rank, p.peak_league_points, p.peak_region, p.peak_split_id)
              IS DISTINCT FROM (t.score, t.rank, t.league_points, t.region, t.split_id)
    `)
}

// Numbers the region's archived accounts, ghosts included, by split peak; only the top
// ARCHIVE_TOP_POSITIONS keep a position.
export async function rankArchivedRegion(splitId: number, region: string, executor: Pick<Database, 'execute'> = db) {
    await executor.execute(sql`
        UPDATE ${summonerArchives} a SET region_position = r.position
        FROM (
            SELECT id, ROW_NUMBER() OVER (ORDER BY ${peakScore(summonerArchives.rank, summonerArchives.peakedLp)} DESC, id) AS position
            FROM ${summonerArchives}
            WHERE ${and(eq(summonerArchives.splitId, splitId), eq(summonerArchives.region, region))}
        ) r
        WHERE a.id = r.id AND r.position <= ${ARCHIVE_TOP_POSITIONS}
    `)
}

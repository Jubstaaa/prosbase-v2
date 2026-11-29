import type { AnyColumn, SQL } from 'drizzle-orm'

import { APEX_TIERS, RANK_TIERS, RANKS } from '@prosbase/shared/constants'
import { and, eq, sql } from 'drizzle-orm'
import { QueryBuilder } from 'drizzle-orm/pg-core'

import type { Database } from './connection.ts'

import { db } from './connection.ts'
import { summonerArchives } from './schema/archives.ts'
import { summoners } from './schema/summoners.ts'

const ARCHIVE_TOP_POSITIONS = 100

type RankExpression = AnyColumn | SQL

const quoted = (value: string) => `'${value}'`
const highestFirst = <T>(values: readonly T[]) => [...values].reverse()

const tierBase = (tier: string) =>
    (RANK_TIERS.indexOf(
        APEX_TIERS.includes(tier) ? (APEX_TIERS[0] ?? tier) : tier
    ) +
        1) *
    10000
const tierBases = sql.raw(
    highestFirst(RANK_TIERS)
        .map(tier => `WHEN ${quoted(tier)} THEN ${tierBase(tier)}`)
        .join(' ')
)
const apexTierList = sql.raw(APEX_TIERS.map(quoted).join(', '))

export function peakScore(
    rank: RankExpression,
    leaguePoints: RankExpression
): SQL<number> {
    return sql<number>`(CASE WHEN ${rank} IS NULL THEN 0 ELSE
        CASE split_part(${rank}, ' ', 1) ${tierBases} ELSE 0 END
        + CASE WHEN split_part(${rank}, ' ', 1) IN (${apexTierList}) THEN 0 ELSE
            CASE split_part(${rank}, ' ', 2) WHEN 'I' THEN 3000 WHEN 'II' THEN 2000 WHEN 'III' THEN 1000 ELSE 0 END END
        + COALESCE(${leaguePoints}, 0) END)::int`
}

const LADDER_FLOOR = RANKS.indexOf('EMERALD IV')
const ladderSteps = highestFirst(
    RANKS.map((rank, score) => ({ rank, score })).slice(LADDER_FLOOR)
).map(({ rank, score }) => {
    const [tier = rank] = rank.split(' ')
    return { pattern: APEX_TIERS.includes(tier) ? `${tier}%` : rank, score }
})

export function ladderScore(rank: RankExpression): SQL<number> {
    const steps = ladderSteps.map(
        ({ pattern, score }) =>
            sql`WHEN ${rank} LIKE ${sql.raw(quoted(pattern))} THEN ${sql.raw(String(score))}`
    )
    return sql<number>`CASE ${sql.join(steps, sql` `)} ELSE 0 END`
}

const incomingScore = peakScore(sql`excluded.rank`, sql`excluded.league_points`)
const storedScore = peakScore(summoners.peakedRank, summoners.peakedLp)

export const keepHigherPeak = {
    peakedLp: sql`CASE WHEN ${incomingScore} >= ${storedScore} THEN excluded.league_points ELSE ${summoners.peakedLp} END`,
    peakedRank: sql`CASE WHEN ${incomingScore} >= ${storedScore} THEN excluded.rank ELSE ${summoners.peakedRank} END`,
}

const queryBuilder = new QueryBuilder()

export const peakHistory = queryBuilder
    .select({
        leaguePoints: sql<number>`${summonerArchives.peakedLp}`.as(
            'league_points'
        ),
        playerId: sql<null | number>`${summoners.playerId}`.as('player_id'),
        rank: sql<null | string>`${summonerArchives.rank}`.as('rank'),
        region: sql<string>`COALESCE(${summonerArchives.region}, ${summoners.region})`.as(
            'region'
        ),
        regionPosition: sql<
            null | number
        >`${summonerArchives.regionPosition}`.as('region_position'),
        score: peakScore(summonerArchives.rank, summonerArchives.peakedLp).as(
            'score'
        ),
        splitId: sql<null | number>`${summonerArchives.splitId}`.as('split_id'),
        summonerId: summonerArchives.summonerId,
    })
    .from(summonerArchives)
    .innerJoin(summoners, eq(summonerArchives.summonerId, summoners.id))
    .unionAll(
        queryBuilder
            .select({
                leaguePoints:
                    sql<number>`COALESCE(${summoners.peakedLp}, 0)`.as(
                        'league_points'
                    ),
                playerId: sql<null | number>`${summoners.playerId}`.as(
                    'player_id'
                ),
                rank: sql<null | string>`${summoners.peakedRank}`.as('rank'),
                region: sql<string>`${summoners.region}`.as('region'),
                regionPosition: sql<null | number>`NULL::int`.as(
                    'region_position'
                ),
                score: peakScore(summoners.peakedRank, summoners.peakedLp).as(
                    'score'
                ),
                splitId: sql<null | number>`NULL::int`.as('split_id'),
                summonerId: summoners.id,
            })
            .from(summoners)
    )
    .as('peak_history')

export async function rankArchivedRegion(
    splitId: number,
    region: string,
    executor: Pick<Database, 'execute'> = db
): Promise<void> {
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

export async function refreshPlayerPeaks(): Promise<void> {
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

import type { summoners } from '@prosbase/db'
import type { RiotLeagueEntry } from '@prosbase/shared/api'

import { uniqBy } from 'es-toolkit'

import { rankLabel } from './ranked.ts'

export const EMPTY_RESPONSES_BEFORE_UNRANKED = 3
export const IDENTITY_BATCH_SIZE = 60
export const IDENTITY_MIN_AGE_MS = 3 * 60 * 60 * 1000
const IDENTITY_MAX_AGE_MS = 6 * 60 * 60 * 1000

export type SummonerRow = typeof summoners.$inferInsert

export const emptyStreakKey = (puuid: string) =>
    `summoner-refresh:empty:${puuid}`
export const failureStreakKey = (puuid: string) =>
    `summoner-refresh:failures:${puuid}`

export interface RankState {
    leaguePoints: null | number
    losses: null | number
    rank: null | string
    wins: null | number
}

export interface RefreshPlan<T extends PlannedRow> {
    batch: T[]
    byId: Map<string, T>
    identityDue: Set<string>
}

export type RowOutcome = (
    | {
          emptyStreakSettled: boolean
          identityChecked: boolean
          row: SummonerRow
          status: 'refreshed'
      }
    | { stale: boolean; status: 'failed' }
) & { puuid: string }

interface PlannedRow {
    id: string
    identityCheckedAt: Date | null
}

type RiotId = Pick<SummonerRow, 'gameName' | 'tagLine'>

export function findNameChanges(
    saved: (RiotId & { id: string })[],
    before: Map<string, RiotId>
) {
    return saved.flatMap(row => {
        const stored = before.get(row.id)
        if (
            !stored ||
            (row.gameName === stored.gameName && row.tagLine === stored.tagLine)
        )
            return []

        return [
            {
                newGameName: row.gameName,
                newTagLine: row.tagLine,
                oldGameName: stored.gameName,
                oldTagLine: stored.tagLine,
                summonerId: row.id,
            },
        ]
    })
}

export function nextRankState(
    stored: RankState,
    soloQueue: RiotLeagueEntry | undefined,
    emptyStreak: number
): RankState {
    if (soloQueue) {
        return {
            leaguePoints: soloQueue.leaguePoints,
            losses: soloQueue.losses,
            rank: rankLabel(soloQueue),
            wins: soloQueue.wins,
        }
    }

    if (stored.rank && emptyStreak < EMPTY_RESPONSES_BEFORE_UNRANKED)
        return stored

    return { leaguePoints: 0, losses: 0, rank: null, wins: 0 }
}

export function planBatch<T extends PlannedRow>(
    { identityBatch, rankBatch }: { identityBatch: T[]; rankBatch: T[] },
    now: number
): RefreshPlan<T> {
    const byId = new Map(
        [...rankBatch, ...identityBatch].map(row => [row.id, row])
    )
    const isDue = (row: T) =>
        !row.identityCheckedAt ||
        now - row.identityCheckedAt.getTime() > identityMaxAge(row.id)

    const identityDue = uniqBy([...identityBatch, ...rankBatch], row => row.id)
        .filter(isDue)
        .slice(0, IDENTITY_BATCH_SIZE)
        .map(row => row.id)

    return {
        batch: [...byId.values()],
        byId,
        identityDue: new Set(identityDue),
    }
}

export function summarisePass(outcomes: RowOutcome[]) {
    const refreshed = outcomes.flatMap(outcome =>
        outcome.status === 'refreshed' ? [outcome] : []
    )
    const failed = outcomes.flatMap(outcome =>
        outcome.status === 'failed' ? [outcome] : []
    )
    const abandoned = failed.filter(outcome => outcome.stale)

    return {
        failures: failed.length,
        identityChecks: refreshed.filter(outcome => outcome.identityChecked)
            .length,
        rows: refreshed.map(outcome => outcome.row),
        settledKeys: [
            ...refreshed
                .filter(outcome => outcome.emptyStreakSettled)
                .map(outcome => emptyStreakKey(outcome.puuid)),
            ...[...refreshed, ...abandoned].map(outcome =>
                failureStreakKey(outcome.puuid)
            ),
        ],
        staleIds: abandoned.map(outcome => outcome.puuid),
    }
}

function identityMaxAge(puuid: string) {
    let hash = 0
    for (let index = 0; index < puuid.length; index++) {
        hash = (hash * 31 + puuid.charCodeAt(index)) % 1000003
    }

    return (
        IDENTITY_MIN_AGE_MS +
        (hash % (IDENTITY_MAX_AGE_MS - IDENTITY_MIN_AGE_MS))
    )
}

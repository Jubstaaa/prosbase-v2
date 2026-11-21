import type { summoners } from '@prosbase/db'
import type { RiotLeagueEntry } from '@prosbase/shared'
import { uniqBy } from 'es-toolkit'
import { rankLabel } from './ranked.ts'

export const EMPTY_RESPONSES_BEFORE_UNRANKED = 3
export const IDENTITY_BATCH_SIZE = 60
export const IDENTITY_MIN_AGE_MS = 3 * 60 * 60 * 1000
const IDENTITY_MAX_AGE_MS = 6 * 60 * 60 * 1000

export type SummonerRow = typeof summoners.$inferInsert

export const emptyStreakKey = (puuid: string) => `summoner-refresh:empty:${puuid}`
export const failureStreakKey = (puuid: string) => `summoner-refresh:failures:${puuid}`

export interface RankState {
    rank: string | null
    leaguePoints: number | null
    wins: number | null
    losses: number | null
}

// league-v4 sometimes answers with an empty list for an account that is still ranked.
// A stored rank therefore survives until the empty answer has repeated enough times in
// a row; one blip must not wipe it.
export function nextRankState(stored: RankState, soloQueue: RiotLeagueEntry | undefined, emptyStreak: number): RankState {
    if (soloQueue) {
        return {
            rank: rankLabel(soloQueue),
            leaguePoints: soloQueue.leaguePoints,
            wins: soloQueue.wins,
            losses: soloQueue.losses,
        }
    }

    if (stored.rank && emptyStreak < EMPTY_RESPONSES_BEFORE_UNRANKED) return stored

    return { rank: null, leaguePoints: 0, wins: 0, losses: 0 }
}

// Accounts that get checked in the same pass would otherwise come due together
// forever, and account-v1 is the tightest bucket on the key (1000:60 per regional
// group). A per-puuid offset gives every account its own phase inside the window,
// so the sweep stays spread out instead of arriving as one wave.
function identityMaxAge(puuid: string) {
    let hash = 0
    for (let index = 0; index < puuid.length; index++) {
        hash = (hash * 31 + puuid.charCodeAt(index)) % 1000003
    }

    return IDENTITY_MIN_AGE_MS + (hash % (IDENTITY_MAX_AGE_MS - IDENTITY_MIN_AGE_MS))
}

interface PlannedRow {
    id: string
    identityCheckedAt: Date | null
}

export interface RefreshPlan<T extends PlannedRow> {
    batch: T[]
    byId: Map<string, T>
    identityDue: Set<string>
}

export function planBatch<T extends PlannedRow>(
    { rankBatch, identityBatch }: { rankBatch: T[]; identityBatch: T[] },
    now: number,
): RefreshPlan<T> {
    const byId = new Map([...rankBatch, ...identityBatch].map((row) => [row.id, row]))
    const isDue = (row: T) => !row.identityCheckedAt || now - row.identityCheckedAt.getTime() > identityMaxAge(row.id)

    // The identity queue goes first so the rank batch cannot spend the budget that
    // exists for the rows waiting longest.
    const identityDue = uniqBy([...identityBatch, ...rankBatch], (row) => row.id)
        .filter(isDue)
        .slice(0, IDENTITY_BATCH_SIZE)
        .map((row) => row.id)

    return { batch: [...byId.values()], byId, identityDue: new Set(identityDue) }
}

type RiotId = Pick<SummonerRow, 'gameName' | 'tagLine'>

// Built from saved rows only: a change logged for a row that failed to save
// would be logged again when the next identity check sees the old name still stored.
export function findNameChanges(saved: (RiotId & { id: string })[], before: Map<string, RiotId>) {
    return saved.flatMap((row) => {
        const stored = before.get(row.id)
        if (!stored || (row.gameName === stored.gameName && row.tagLine === stored.tagLine)) return []

        return [
            {
                summonerId: row.id,
                oldGameName: stored.gameName,
                oldTagLine: stored.tagLine,
                newGameName: row.gameName,
                newTagLine: row.tagLine,
            },
        ]
    })
}

export type RowOutcome = { puuid: string } & (
    { status: 'refreshed'; row: SummonerRow; identityChecked: boolean; emptyStreakSettled: boolean } | { status: 'failed'; stale: boolean }
)

export function summarisePass(outcomes: RowOutcome[]) {
    const refreshed = outcomes.flatMap((outcome) => (outcome.status === 'refreshed' ? [outcome] : []))
    const failed = outcomes.flatMap((outcome) => (outcome.status === 'failed' ? [outcome] : []))
    const abandoned = failed.filter((outcome) => outcome.stale)

    return {
        rows: refreshed.map((outcome) => outcome.row),
        staleIds: abandoned.map((outcome) => outcome.puuid),
        settledKeys: [
            ...refreshed.filter((outcome) => outcome.emptyStreakSettled).map((outcome) => emptyStreakKey(outcome.puuid)),
            ...[...refreshed, ...abandoned].map((outcome) => failureStreakKey(outcome.puuid)),
        ],
        identityChecks: refreshed.filter((outcome) => outcome.identityChecked).length,
        failures: failed.length,
    }
}

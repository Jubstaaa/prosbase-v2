import { describe, expect, test } from 'bun:test'
import { summonerNameChangeLogs, summoners } from '@prosbase/db'
import type { Database } from '@prosbase/db'
import { PgDialect } from 'drizzle-orm/pg-core'
import type { RiotLeagueEntry } from '@prosbase/shared'
import { processSummonerRefresh } from './summoner-refresh.ts'
import type { SummonerRefreshDeps } from './summoner-refresh.ts'

type Row = Record<string, unknown>

const dialect = new PgDialect()

function storedSummoner(id: string): Row {
    return {
        id,
        gameName: id,
        tagLine: 'KR1',
        region: 'kr',
        rank: 'CHALLENGER I',
        leaguePoints: 800,
        wins: 100,
        losses: 80,
        profileIcon: 1,
        summonerLevel: 500,
        // Checked just now, so no row is due for an identity lookup.
        identityCheckedAt: new Date(),
    }
}

const soloQueue = {
    queueType: 'RANKED_SOLO_5x5',
    tier: 'CHALLENGER',
    rank: 'I',
    leaguePoints: 900,
    wins: 101,
    losses: 80,
} as RiotLeagueEntry

function riotError(status: number) {
    return Object.assign(new Error(`Request failed with status code ${status}`), { status })
}

interface SetupOptions {
    // Rows the database refuses to save, as a constraint violation would.
    unsaveable?: string[]
    // What INCR answers instead of the streak, or a rejection for the whole transaction.
    incrReply?: unknown
    redisDown?: boolean
}

function setup(leagueAnswers: Record<string, RiotLeagueEntry[] | Error>, failureStreak = 1, options: SetupOptions = {}) {
    const stored = Object.keys(leagueAnswers).map(storedSummoner)
    const state = {
        upserted: [] as Row[],
        staleIds: [] as unknown[],
        unlinked: [] as string[],
        bumped: [] as string[],
        transactions: [] as string[][],
    }

    const db = {
        select: () => ({
            from: () => ({
                orderBy: () => ({ limit: () => Promise.resolve(stored) }),
                where: () => ({ orderBy: () => ({ limit: () => Promise.resolve([]) }) }),
            }),
        }),
        insert: (table: unknown) => ({
            values: (rows: Row[]) => {
                if (table === summonerNameChangeLogs) return Promise.resolve()
                if (table !== summoners) throw new Error('unexpected insert')
                return {
                    onConflictDoUpdate: () => {
                        if (rows.some((row) => options.unsaveable?.includes(row.id as string)))
                            return Promise.reject(Object.assign(new Error('value too long'), { code: '22001' }))
                        state.upserted.push(...rows)
                        return Promise.resolve()
                    },
                }
            },
        }),
        update: () => ({
            set: () => ({
                where: (condition: Parameters<PgDialect['sqlToQuery']>[0]) => {
                    state.staleIds.push(...dialect.sqlToQuery(condition).params)
                    return Promise.resolve()
                },
            }),
        }),
    }

    const unexpected = () => Promise.reject(new Error('unexpected Riot call'))

    const deps: SummonerRefreshDeps = {
        db: db as unknown as Database,
        dataRedis: {
            multi: () => {
                const commands: string[] = []
                const transaction = {
                    incr: (key: string) => {
                        commands.push(`incr ${key}`)
                        return transaction
                    },
                    expire: (key: string, seconds: number) => {
                        commands.push(`expire ${key} ${seconds}`)
                        return transaction
                    },
                    exec: () => {
                        if (options.redisDown) return Promise.reject(new Error('Connection is closed.'))
                        state.transactions.push(commands)
                        const bumped = commands.flatMap((command) => (command.startsWith('incr ') ? [command.slice(5)] : []))
                        state.bumped.push(...bumped)
                        return Promise.resolve(
                            commands.map((command): [null, unknown] => [
                                null,
                                command.startsWith('incr ') ? ('incrReply' in options ? options.incrReply : failureStreak) : 1,
                            ]),
                        )
                    },
                }
                return transaction
            },
            unlink: (...keys: string[]) => {
                state.unlinked.push(...keys)
                return Promise.resolve(keys.length)
            },
        },
        getLeagueEntriesByPuuid: (puuid) => {
            const answer = leagueAnswers[puuid]!
            if (answer instanceof Error) return Promise.reject(answer)
            return Promise.resolve(answer)
        },
        getActiveRegion: unexpected,
        getAccountByPuuid: unexpected,
        getSummonerByPuuid: unexpected,
    }

    return { deps, state }
}

describe('processSummonerRefresh', () => {
    test('one rejected Riot call does not drop the rest of the chunk', async () => {
        const { deps, state } = setup({ faker: [soloQueue], broken: riotError(500), chovy: [soloQueue] })

        await processSummonerRefresh(deps)

        expect(state.upserted.map((row) => row.id)).toEqual(['faker', 'chovy'])
        expect(state.upserted[0]).toMatchObject({ rank: 'CHALLENGER I', leaguePoints: 900, wins: 101 })
    })

    test('a failure that has not repeated yet keeps the row in the queue', async () => {
        const { deps, state } = setup({ faker: [soloQueue], broken: riotError(500) }, 2)

        await processSummonerRefresh(deps)

        expect(state.bumped).toEqual(['summoner-refresh:failures:broken'])
        expect(state.staleIds).toEqual([])
    })

    test('a failure that keeps repeating is stamped stale so it stops blocking the queue head', async () => {
        const { deps, state } = setup({ faker: [soloQueue], broken: riotError(500) }, 3)

        await processSummonerRefresh(deps)

        expect(state.staleIds).toEqual(['broken'])
        expect(state.unlinked).toContain('summoner-refresh:failures:broken')
    })

    test('a puuid Riot no longer knows is stamped stale at once, without counting failures', async () => {
        const { deps, state } = setup({ faker: [soloQueue], gone: riotError(404) })

        await processSummonerRefresh(deps)

        expect(state.staleIds).toEqual(['gone'])
        expect(state.bumped).toEqual([])
        expect(state.upserted.map((row) => row.id)).toEqual(['faker'])
    })

    // A row that keeps failing to save stays at the head of the queue just like one Riot keeps
    // failing on, so it counts towards the same give-up streak and its streaks are not cleared.
    test('a row that refreshes but fails to save counts as a failure', async () => {
        const { deps, state } = setup({ faker: [soloQueue], toolong: [soloQueue] }, 1, { unsaveable: ['toolong'] })

        await processSummonerRefresh(deps)

        expect(state.upserted.map((row) => row.id)).toEqual(['faker'])
        expect(state.bumped).toEqual(['summoner-refresh:failures:toolong'])
        expect(state.unlinked).not.toContain('summoner-refresh:failures:toolong')
        expect(state.unlinked).not.toContain('summoner-refresh:empty:toolong')
        expect(state.staleIds).toEqual([])
    })

    test('a row that has failed to save again and again is stamped stale', async () => {
        const { deps, state } = setup({ faker: [soloQueue], toolong: [soloQueue] }, 3, { unsaveable: ['toolong'] })

        await processSummonerRefresh(deps)

        expect(state.staleIds).toEqual(['toolong'])
        expect(state.unlinked).toContain('summoner-refresh:failures:toolong')
    })

    // The rows Riot already answered for are worth saving even when the streak counter cannot be reached.
    test('a Redis error while counting a failure keeps the row in the queue and saves the rest', async () => {
        const { deps, state } = setup({ faker: [soloQueue], broken: riotError(500) }, 1, { redisDown: true })

        await processSummonerRefresh(deps)

        expect(state.upserted.map((row) => row.id)).toEqual(['faker'])
        expect(state.staleIds).toEqual([])
    })

    test('an INCR answer that is not a number is treated like an unreachable counter', async () => {
        const { deps, state } = setup({ faker: [soloQueue], broken: riotError(500) }, 1, { incrReply: 'QUEUED' })

        await processSummonerRefresh(deps)

        expect(state.upserted.map((row) => row.id)).toEqual(['faker'])
        expect(state.staleIds).toEqual([])
    })

    // A streak bump runs every tick for every failing row: one round trip, and the counter
    // never exists without its TTL even if the process dies between the two commands.
    test('a streak bump is one transaction that also sets the TTL', async () => {
        const { deps, state } = setup({ faker: [soloQueue], broken: riotError(500) })

        await processSummonerRefresh(deps)

        expect(state.transactions).toEqual([['incr summoner-refresh:failures:broken', 'expire summoner-refresh:failures:broken 86400']])
    })

    // The status decides, not the wording: a timeout message can contain "404".
    test('an error that only mentions 404 in its message is not treated as a vanished puuid', async () => {
        const { deps, state } = setup({ slow: new Error('API timeout after 404ms') })

        await processSummonerRefresh(deps)

        expect(state.staleIds).toEqual([])
        expect(state.bumped).toEqual(['summoner-refresh:failures:slow'])
    })
})

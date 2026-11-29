import type { Database } from '@prosbase/db'
import type { RiotLeagueEntry } from '@prosbase/shared/api'

import { summonerNameChangeLogs, summoners } from '@prosbase/db'
import { describe, expect, test } from 'bun:test'
import { PgDialect } from 'drizzle-orm/pg-core'

import type { SummonerRefreshDeps } from './summoner-refresh.ts'

import { processSummonerRefresh } from './summoner-refresh.ts'

type Row = Record<string, unknown>

const dialect = new PgDialect()

function storedSummoner(id: string): Row {
    return {
        gameName: id,
        id,

        identityCheckedAt: new Date(),
        leaguePoints: 800,
        losses: 80,
        profileIcon: 1,
        rank: 'CHALLENGER I',
        region: 'kr',
        summonerLevel: 500,
        tagLine: 'KR1',
        wins: 100,
    }
}

const soloQueue = {
    leaguePoints: 900,
    losses: 80,
    queueType: 'RANKED_SOLO_5x5',
    rank: 'I',
    tier: 'CHALLENGER',
    wins: 101,
} as RiotLeagueEntry

interface SetupOptions {
    incrReply?: unknown

    redisDown?: boolean
    unsaveable?: string[]
}

function riotError(status: number) {
    return Object.assign(
        new Error(`Request failed with status code ${status}`),
        { status }
    )
}

function setup(
    leagueAnswers: Record<string, Error | RiotLeagueEntry[]>,
    failureStreak = 1,
    options: SetupOptions = {}
) {
    const stored = Object.keys(leagueAnswers).map(storedSummoner)
    const state = {
        bumped: [] as string[],
        staleIds: [] as unknown[],
        transactions: [] as string[][],
        unlinked: [] as string[],
        upserted: [] as Row[],
    }

    const db = {
        insert: (table: unknown) => ({
            values: (rows: Row[]) => {
                if (table === summonerNameChangeLogs) return Promise.resolve()
                if (table !== summoners) throw new Error('unexpected insert')
                return {
                    onConflictDoUpdate: () => {
                        if (
                            rows.some(row =>
                                options.unsaveable?.includes(row.id as string)
                            )
                        )
                            return Promise.reject(
                                Object.assign(new Error('value too long'), {
                                    code: '22001',
                                })
                            )
                        state.upserted.push(...rows)
                        return Promise.resolve()
                    },
                }
            },
        }),
        select: () => ({
            from: () => ({
                orderBy: () => ({ limit: () => Promise.resolve(stored) }),
                where: () => ({
                    orderBy: () => ({ limit: () => Promise.resolve([]) }),
                }),
            }),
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
        dataRedis: {
            multi: () => {
                const commands: string[] = []
                const transaction = {
                    exec: () => {
                        if (options.redisDown)
                            return Promise.reject(
                                new Error('Connection is closed.')
                            )
                        state.transactions.push(commands)
                        const bumped = commands.flatMap(command =>
                            command.startsWith('incr ')
                                ? [command.slice(5)]
                                : []
                        )
                        state.bumped.push(...bumped)
                        return Promise.resolve(
                            commands.map((command): [null, unknown] => [
                                null,
                                command.startsWith('incr ')
                                    ? 'incrReply' in options
                                        ? options.incrReply
                                        : failureStreak
                                    : 1,
                            ])
                        )
                    },
                    expire: (key: string, seconds: number) => {
                        commands.push(`expire ${key} ${seconds}`)
                        return transaction
                    },
                    incr: (key: string) => {
                        commands.push(`incr ${key}`)
                        return transaction
                    },
                }
                return transaction
            },
            unlink: (...keys: string[]) => {
                state.unlinked.push(...keys)
                return Promise.resolve(keys.length)
            },
        },
        db: db as unknown as Database,
        getAccountByPuuid: unexpected,
        getActiveRegion: unexpected,
        getLeagueEntriesByPuuid: puuid => {
            const answer = leagueAnswers[puuid]!
            if (answer instanceof Error) return Promise.reject(answer)
            return Promise.resolve(answer)
        },
        getSummonerByPuuid: unexpected,
    }

    return { deps, state }
}

describe('processSummonerRefresh', () => {
    test('one rejected Riot call does not drop the rest of the chunk', async () => {
        const { deps, state } = setup({
            broken: riotError(500),
            chovy: [soloQueue],
            faker: [soloQueue],
        })

        await processSummonerRefresh(deps)

        expect(state.upserted.map(row => row.id)).toEqual(['chovy', 'faker'])
        expect(state.upserted[0]).toMatchObject({
            leaguePoints: 900,
            rank: 'CHALLENGER I',
            wins: 101,
        })
    })

    test('a failure that has not repeated yet keeps the row in the queue', async () => {
        const { deps, state } = setup(
            { broken: riotError(500), faker: [soloQueue] },
            2
        )

        await processSummonerRefresh(deps)

        expect(state.bumped).toEqual(['summoner-refresh:failures:broken'])
        expect(state.staleIds).toEqual([])
    })

    test('a failure that keeps repeating is stamped stale so it stops blocking the queue head', async () => {
        const { deps, state } = setup(
            { broken: riotError(500), faker: [soloQueue] },
            3
        )

        await processSummonerRefresh(deps)

        expect(state.staleIds).toEqual(['broken'])
        expect(state.unlinked).toContain('summoner-refresh:failures:broken')
    })

    test('a puuid Riot no longer knows is stamped stale at once, without counting failures', async () => {
        const { deps, state } = setup({
            faker: [soloQueue],
            gone: riotError(404),
        })

        await processSummonerRefresh(deps)

        expect(state.staleIds).toEqual(['gone'])
        expect(state.bumped).toEqual([])
        expect(state.upserted.map(row => row.id)).toEqual(['faker'])
    })

    test('a row that refreshes but fails to save counts as a failure', async () => {
        const { deps, state } = setup(
            { faker: [soloQueue], toolong: [soloQueue] },
            1,
            { unsaveable: ['toolong'] }
        )

        await processSummonerRefresh(deps)

        expect(state.upserted.map(row => row.id)).toEqual(['faker'])
        expect(state.bumped).toEqual(['summoner-refresh:failures:toolong'])
        expect(state.unlinked).not.toContain(
            'summoner-refresh:failures:toolong'
        )
        expect(state.unlinked).not.toContain('summoner-refresh:empty:toolong')
        expect(state.staleIds).toEqual([])
    })

    test('a row that has failed to save again and again is stamped stale', async () => {
        const { deps, state } = setup(
            { faker: [soloQueue], toolong: [soloQueue] },
            3,
            { unsaveable: ['toolong'] }
        )

        await processSummonerRefresh(deps)

        expect(state.staleIds).toEqual(['toolong'])
        expect(state.unlinked).toContain('summoner-refresh:failures:toolong')
    })

    test('a Redis error while counting a failure keeps the row in the queue and saves the rest', async () => {
        const { deps, state } = setup(
            { broken: riotError(500), faker: [soloQueue] },
            1,
            { redisDown: true }
        )

        await processSummonerRefresh(deps)

        expect(state.upserted.map(row => row.id)).toEqual(['faker'])
        expect(state.staleIds).toEqual([])
    })

    test('an INCR answer that is not a number is treated like an unreachable counter', async () => {
        const { deps, state } = setup(
            { broken: riotError(500), faker: [soloQueue] },
            1,
            { incrReply: 'QUEUED' }
        )

        await processSummonerRefresh(deps)

        expect(state.upserted.map(row => row.id)).toEqual(['faker'])
        expect(state.staleIds).toEqual([])
    })

    test('a streak bump is one transaction that also sets the TTL', async () => {
        const { deps, state } = setup({
            broken: riotError(500),
            faker: [soloQueue],
        })

        await processSummonerRefresh(deps)

        expect(state.transactions).toEqual([
            [
                'incr summoner-refresh:failures:broken',
                'expire summoner-refresh:failures:broken 86400',
            ],
        ])
    })

    test('an error that only mentions 404 in its message is not treated as a vanished puuid', async () => {
        const { deps, state } = setup({
            slow: new Error('API timeout after 404ms'),
        })

        await processSummonerRefresh(deps)

        expect(state.staleIds).toEqual([])
        expect(state.bumped).toEqual(['summoner-refresh:failures:slow'])
    })
})

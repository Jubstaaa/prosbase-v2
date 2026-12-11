import type { Database } from '@prosbase/db'

import { leagues, teamLeagues, teams } from '@prosbase/db'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { z } from 'zod'

import { createLogger } from '@/runtime/logger.ts'

import type { CargoQuery } from '../cargo.ts'
import type { EsportsSyncDeps } from './sync-deps.ts'

import { runTeamLeagueSync } from './team-leagues.ts'

type Row = Record<string, unknown>

const log = createLogger('esports-sync-team-leagues')

const ROSTERS = 'TournamentRosters,Tournaments'

afterEach(() => vi.restoreAllMocks())

interface Scenario {
    cargo?: Record<string, Error | Row[]>
    dbLeagues?: { id: number; name: string }[]
    dbTeams?: { id: number; name: string }[]
}

function setup({ cargo = {}, dbLeagues = [], dbTeams = [] }: Scenario) {
    const linked: Row[] = []
    const stored = new Map<unknown, Row[]>([
        [leagues, dbLeagues],
        [teams, dbTeams],
    ])

    const db = {
        insert: (table: unknown) => ({
            values: (rows: Row[]) => ({
                onConflictDoNothing: () => {
                    if (table !== teamLeagues)
                        return Promise.reject(new Error('unexpected insert'))
                    linked.push(...rows)
                    return Promise.resolve()
                },
            }),
        }),
        select: () => ({
            from: (table: unknown) => Promise.resolve(stored.get(table) ?? []),
        }),
    }

    const cargoExportAll = <T>(query: CargoQuery, row: z.ZodType<T>) => {
        const rows = cargo[query.tables] ?? []
        return rows instanceof Error
            ? Promise.reject(rows)
            : Promise.resolve(z.array(row).parse(rows))
    }

    const deps: Partial<EsportsSyncDeps> = {
        cargoExportAll,
        db: db as unknown as Database,
    }
    return { linked, run: () => runTeamLeagueSync(deps) }
}

const lck = { id: 100, name: 'LCK' }
const msi = { id: 200, name: 'Mid-Season Invitational' }

describe('runTeamLeagueSync', () => {
    test('links each team to each league it played once, however many tournaments it entered', async () => {
        const infoLog = vi.spyOn(log, 'info')
        const { linked, run } = setup({
            cargo: {
                [ROSTERS]: [
                    { League: 'LCK', Team: 'T1' },
                    { League: 'LCK', Team: 'T1' },
                    { League: 'Mid-Season Invitational', Team: 'T1' },
                    { League: 'LCK', Team: 'T1' },
                ],
            },
            dbLeagues: [lck, msi],
            dbTeams: [{ id: 1, name: 'T1' }],
        })

        await run()

        expect(linked).toEqual([
            { leagueId: 100, teamId: 1 },
            { leagueId: 200, teamId: 1 },
        ])
        expect(infoLog.mock.calls.map(([fields]) => fields)).toContainEqual({
            synced: 2,
        })
    })

    test('resolves roster teams by wiki page name and by display name', async () => {
        const { linked, run } = setup({
            cargo: {
                [ROSTERS]: [
                    { League: 'LCK', Team: 'LYON_(2024_American_Team)' },
                    { League: 'LCK', Team: 'Gen.G' },
                ],
                Teams: [
                    { _pageID: 1, OverviewPage: 'LYON (2024 American Team)' },
                ],
            },
            dbLeagues: [lck],
            dbTeams: [
                { id: 1, name: 'LYON' },
                { id: 2, name: 'Gen.G' },
            ],
        })

        await run()

        expect(linked).toEqual([
            { leagueId: 100, teamId: 1 },
            { leagueId: 100, teamId: 2 },
        ])
    })

    test('skips roster rows with no team, no league, an unknown team or an unknown league', async () => {
        const { linked, run } = setup({
            cargo: {
                [ROSTERS]: [
                    { League: 'LCK', Team: 'T1' },
                    { League: 'LCK', Team: '' },
                    { League: 'LCK', Team: null },
                    { League: '', Team: 'T1' },
                    { League: 'Unknown Cup', Team: 'T1' },
                    { League: 'LCK', Team: 'Ghost Team' },
                ],
            },
            dbLeagues: [lck],
            dbTeams: [{ id: 1, name: 'T1' }],
        })

        await run()

        expect(linked).toEqual([{ leagueId: 100, teamId: 1 }])
    })

    test('reports each team name that did not resolve with how often it appeared', async () => {
        const warnLog = vi.spyOn(log, 'warn')
        const { run } = setup({
            cargo: {
                [ROSTERS]: [
                    { League: 'LCK', Team: 'Ghost Team' },
                    { League: 'Unknown Cup', Team: 'Ghost_Team' },
                    { League: 'LCK', Team: 'Other Ghost' },
                    { League: 'Unknown Cup', Team: 'T1' },
                    { League: 'LCK', Team: '' },
                    { League: 'LCK', Team: null },
                ],
            },
            dbLeagues: [lck],
            dbTeams: [{ id: 1, name: 'T1' }],
        })

        await run()

        expect(warnLog).toHaveBeenCalledTimes(1)
        const [fields, message] = warnLog.mock.calls[0] as [Row, string]
        expect(fields).toEqual({ unresolved: 2 })
        expect(message).toContain('Ghost Team (2)')
        expect(message).toContain('Other Ghost (1)')
        expect(message).not.toContain('T1')
    })

    test('reports nothing unresolved when every team is known', async () => {
        const warnLog = vi.spyOn(log, 'warn')
        const { run } = setup({
            cargo: { [ROSTERS]: [{ League: 'Unknown Cup', Team: 'T1' }] },
            dbLeagues: [lck],
            dbTeams: [{ id: 1, name: 'T1' }],
        })

        await run()

        expect(warnLog).not.toHaveBeenCalled()
    })

    test('still links by display name when the wiki page names cannot be fetched', async () => {
        const { linked, run } = setup({
            cargo: {
                [ROSTERS]: [{ League: 'LCK', Team: 'T1' }],
                Teams: new Error('Cargo timed out'),
            },
            dbLeagues: [lck],
            dbTeams: [{ id: 1, name: 'T1' }],
        })

        await run()

        expect(linked).toEqual([{ leagueId: 100, teamId: 1 }])
    })
})

import { afterEach, describe, expect, mock, spyOn, test } from 'bun:test'
import { leagues, teamLeagues, teams } from '@prosbase/db'
import type { Database } from '@prosbase/db'
import { z } from 'zod'
import type { CargoQuery } from '../cargo.ts'
import { createLogger } from '../../runtime/logger.ts'
import type { EsportsSyncDeps } from './sync-deps.ts'
import { runTeamLeagueSync } from './team-leagues.ts'

type Row = Record<string, unknown>

const log = createLogger('esports-sync-team-leagues')

const ROSTERS = 'TournamentRosters,Tournaments'

afterEach(() => mock.restore())

interface Scenario {
    dbTeams?: { id: number; name: string }[]
    dbLeagues?: { id: number; name: string }[]
    cargo?: Record<string, Row[] | Error>
}

function setup({ dbTeams = [], dbLeagues = [], cargo = {} }: Scenario) {
    const linked: Row[] = []
    const stored = new Map<unknown, Row[]>([
        [teams, dbTeams],
        [leagues, dbLeagues],
    ])

    const db = {
        select: () => ({ from: (table: unknown) => Promise.resolve(stored.get(table) ?? []) }),
        insert: (table: unknown) => ({
            values: (rows: Row[]) => ({
                onConflictDoNothing: () => {
                    if (table !== teamLeagues) return Promise.reject(new Error('unexpected insert'))
                    linked.push(...rows)
                    return Promise.resolve()
                },
            }),
        }),
    }

    const cargoExportAll = <T>(query: CargoQuery, row: z.ZodType<T>) => {
        const rows = cargo[query.tables] ?? []
        return rows instanceof Error ? Promise.reject(rows) : Promise.resolve(z.array(row).parse(rows))
    }

    const deps: Partial<EsportsSyncDeps> = { db: db as unknown as Database, cargoExportAll }
    return { linked, run: () => runTeamLeagueSync(deps) }
}

const lck = { id: 100, name: 'LCK' }
const msi = { id: 200, name: 'Mid-Season Invitational' }

describe('runTeamLeagueSync', () => {
    // A team plays many splits of the same league; one statement cannot carry a pair twice
    // without the conflict clause doing all the work, and the count would overstate the links.
    test('links each team to each league it played once, however many tournaments it entered', async () => {
        const infoLog = spyOn(log, 'info')
        const { linked, run } = setup({
            dbTeams: [{ id: 1, name: 'T1' }],
            dbLeagues: [lck, msi],
            cargo: {
                [ROSTERS]: [
                    { Team: 'T1', League: 'LCK' },
                    { Team: 'T1', League: 'LCK' },
                    { Team: 'T1', League: 'Mid-Season Invitational' },
                    { Team: 'T1', League: 'LCK' },
                ],
            },
        })

        await run()

        expect(linked).toEqual([
            { teamId: 1, leagueId: 100 },
            { teamId: 1, leagueId: 200 },
        ])
        expect(infoLog.mock.calls.map(([fields]) => fields)).toContainEqual({ synced: 2 })
    })

    // Rosters name the team's wiki page, which differs from its display name when the wiki
    // disambiguates, so a display-name-only match would leave such teams unlinked.
    test('resolves roster teams by wiki page name and by display name', async () => {
        const { linked, run } = setup({
            dbTeams: [
                { id: 1, name: 'LYON' },
                { id: 2, name: 'Gen.G' },
            ],
            dbLeagues: [lck],
            cargo: {
                Teams: [{ _pageID: 1, OverviewPage: 'LYON (2024 American Team)' }],
                [ROSTERS]: [
                    { Team: 'LYON_(2024_American_Team)', League: 'LCK' },
                    { Team: 'Gen.G', League: 'LCK' },
                ],
            },
        })

        await run()

        expect(linked).toEqual([
            { teamId: 1, leagueId: 100 },
            { teamId: 2, leagueId: 100 },
        ])
    })

    test('skips roster rows with no team, no league, an unknown team or an unknown league', async () => {
        const { linked, run } = setup({
            dbTeams: [{ id: 1, name: 'T1' }],
            dbLeagues: [lck],
            cargo: {
                [ROSTERS]: [
                    { Team: 'T1', League: 'LCK' },
                    { Team: '', League: 'LCK' },
                    { Team: null, League: 'LCK' },
                    { Team: 'T1', League: '' },
                    { Team: 'T1', League: 'Unknown Cup' },
                    { Team: 'Ghost Team', League: 'LCK' },
                ],
            },
        })

        await run()

        expect(linked).toEqual([{ teamId: 1, leagueId: 100 }])
    })

    // The count per name points at the wiki pages worth fixing first; a row with no team
    // names no page to fix, so it is not one of them.
    test('reports each team name that did not resolve with how often it appeared', async () => {
        const warnLog = spyOn(log, 'warn')
        const { run } = setup({
            dbTeams: [{ id: 1, name: 'T1' }],
            dbLeagues: [lck],
            cargo: {
                [ROSTERS]: [
                    { Team: 'Ghost Team', League: 'LCK' },
                    { Team: 'Ghost_Team', League: 'Unknown Cup' },
                    { Team: 'Other Ghost', League: 'LCK' },
                    { Team: 'T1', League: 'Unknown Cup' },
                    { Team: '', League: 'LCK' },
                    { Team: null, League: 'LCK' },
                ],
            },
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
        const warnLog = spyOn(log, 'warn')
        const { run } = setup({
            dbTeams: [{ id: 1, name: 'T1' }],
            dbLeagues: [lck],
            cargo: { [ROSTERS]: [{ Team: 'T1', League: 'Unknown Cup' }] },
        })

        await run()

        expect(warnLog).not.toHaveBeenCalled()
    })

    test('still links by display name when the wiki page names cannot be fetched', async () => {
        const { linked, run } = setup({
            dbTeams: [{ id: 1, name: 'T1' }],
            dbLeagues: [lck],
            cargo: { Teams: new Error('Cargo timed out'), [ROSTERS]: [{ Team: 'T1', League: 'LCK' }] },
        })

        await run()

        expect(linked).toEqual([{ teamId: 1, leagueId: 100 }])
    })
})

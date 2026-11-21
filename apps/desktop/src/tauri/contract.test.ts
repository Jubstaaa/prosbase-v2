import { describe, expect, expectTypeOf, test } from 'bun:test'

import type { OverlayActiveGame, OverlayState } from '@prosbase/shared'

import { activeGamesSchema, commandErrorSchema, gameStatusSchema, liveGameSchema, loadedConfigSchema } from './commands.ts'

import type { ActiveGame, DesktopOverlayState, Settings } from './commands.ts'

// The other half of src-tauri/src/contract_tests.rs: the Rust tests write the command results
// to these fixtures and read the arguments back; this side parses the results and writes the
// arguments. After a deliberate change, rerun the side that changed with
// UPDATE_CONTRACT_FIXTURES=1, then the other side's tests.

const FIXTURES = new URL('./fixtures/', import.meta.url)

async function readFixture(name: string): Promise<unknown> {
    return Bun.file(new URL(name, FIXTURES)).json()
}

async function expectFixture(name: string, samples: unknown) {
    if (process.env.UPDATE_CONTRACT_FIXTURES) {
        await Bun.write(new URL(name, FIXTURES), `${JSON.stringify(samples, null, 4)}\n`)
        return
    }
    expect(await readFixture(name)).toEqual(samples)
}

const GAME: ActiveGame = {
    gameId: 7412345678,
    platformId: 'KR',
    gameLength: 612,
    gameStartTime: 1763700000000,
    region: 'kr',
    proPlayers: [
        {
            rosterName: 'Faker',
            slug: 'faker',
            role: 'mid',
            photo: null,
            nationalities: ['KR'],
            championId: 103,
            teamId: 100,
            gameName: 'FakerRiot',
            tagLine: 'KR1',
            rank: 'CHALLENGER',
            leaguePoints: 1432,
        },
    ],
}

describe('command results written by the Rust side', () => {
    test('get_config', async () => {
        const loaded = loadedConfigSchema.parse(await readFixture('get-config.json'))
        expect(loaded.authenticated).toBe(true)
    })

    test('check_game_status', async () => {
        gameStatusSchema.array().parse(await readFixture('check-game-status.json'))
    })

    test('fetch_live_game, including no game at all', async () => {
        const games = liveGameSchema.array().parse(await readFixture('fetch-live-game.json'))
        expect(games.at(-1)).toBeNull()
    })

    test('fetch_active_games', async () => {
        activeGamesSchema.parse(await readFixture('fetch-active-games.json'))
    })

    test('every kind of command error', async () => {
        const errors = commandErrorSchema.array().parse(await readFixture('command-errors.json'))
        expect(errors.map((error) => error.kind)).toEqual(['unauthorized', 'http', 'network', 'invalid', 'platform'])
    })

    test('a field the front end does not know fails the parse instead of being dropped', () => {
        expect(() => gameStatusSchema.parse({ active: true, gameLength: 1, extra: 1 })).toThrow()
    })

    test('the active games are what the shared overlay types expect', () => {
        expectTypeOf<ActiveGame>().toExtend<OverlayActiveGame>()
        expectTypeOf<DesktopOverlayState>().toExtend<OverlayState>()
    })
})

describe('command arguments read by the Rust side', () => {
    test('save_config', async () => {
        const settings: Settings = { twitch_channel: 'jubstaaa', twitch_oauth: 'oauth:abc', twitch_client_id: 'client' }
        await expectFixture('save-config-settings.json', settings)
    })

    test('set_overlay_state, in every mode', async () => {
        const states: DesktopOverlayState[] = [
            { mode: 'idle' },
            {
                mode: 'poll',
                poll: {
                    status: 'ended',
                    options: [
                        {
                            index: 1,
                            label: 'KR — Faker',
                            players: ['Faker', null],
                            playerSlugs: ['faker'],
                            region: 'kr',
                            gameName: 'FakerRiot',
                            tagLine: 'KR1',
                            votes: 3,
                        },
                    ],
                    winner: 1,
                    timeLeft: 0,
                    totalVotes: 3,
                    startedAt: 1763700000000,
                    duration: 45,
                },
                activeGames: [GAME],
            },
            {
                mode: 'poll',
                poll: { status: 'idle', options: [{ index: 1, label: 'EUW — Caps', players: ['Caps'], votes: 0 }], totalVotes: 0 },
            },
            { mode: 'spectating', region: 'kr', gameName: 'FakerRiot', tagLine: 'KR1' },
        ]
        await expectFixture('set-overlay-state.json', states)
    })
})

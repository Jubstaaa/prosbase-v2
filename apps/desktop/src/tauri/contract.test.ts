import type { OverlayActiveGame, OverlayState } from '@prosbase/shared/esports'

import { describe, expect, expectTypeOf, mock, test } from 'bun:test'

const sent: Record<string, unknown> = {}
await mock.module('@tauri-apps/api/core', () => ({
    invoke: (command: string, args: unknown) => {
        sent[command] = args
        return Promise.resolve(
            command === 'admin_login' || command === 'save_config' ? [] : null
        )
    },
}))

await mock.module('@tauri-apps/api/event', () => ({
    listen: () => Promise.resolve(() => {}),
}))

const {
    activeGamesSchema,
    commandErrorSchema,
    commands,
    gameStatusSchema,
    liveGameSchema,
    loadedConfigSchema,
    warningsSchema,
} = await import('./commands.ts')

import type { ActiveGame, DesktopOverlayState, Settings } from './commands.ts'

const FIXTURES = new URL('./fixtures/', import.meta.url)

async function expectFixture(name: string, samples: unknown) {
    if (process.env.UPDATE_CONTRACT_FIXTURES) {
        await Bun.write(
            new URL(name, FIXTURES),
            `${JSON.stringify(samples, null, 4)}\n`
        )
        return
    }
    expect(await readFixture(name)).toEqual(samples)
}

async function readFixture(name: string): Promise<unknown> {
    return Bun.file(new URL(name, FIXTURES)).json()
}

const GAME: ActiveGame = {
    gameId: 7412345678,
    gameLength: 612,
    gameStartTime: 1763700000000,
    platformId: 'KR',
    proPlayers: [
        {
            championId: 103,
            gameName: 'FakerRiot',
            leaguePoints: 1432,
            nationalities: ['KR'],
            photo: null,
            rank: 'CHALLENGER',
            role: 'mid',
            rosterName: 'Faker',
            slug: 'faker',
            tagLine: 'KR1',
            teamId: 100,
        },
    ],
    region: 'kr',
}

describe('command results written by the Rust side', () => {
    test('get_config', async () => {
        const loaded = loadedConfigSchema.parse(
            await readFixture('get-config.json')
        )
        expect(loaded.authenticated).toBe(true)
    })

    test('check_game_status', async () => {
        gameStatusSchema
            .array()
            .parse(await readFixture('check-game-status.json'))
    })

    test('fetch_live_game, including no game at all', async () => {
        const games = liveGameSchema
            .array()
            .parse(await readFixture('fetch-live-game.json'))
        expect(games.at(-1)).toBeNull()
    })

    test('fetch_active_games', async () => {
        activeGamesSchema.parse(await readFixture('fetch-active-games.json'))
    })

    test('the warnings of admin_login, save_config and logout', async () => {
        warningsSchema.parse(await readFixture('warnings.json'))
    })

    test('every kind of command error', async () => {
        const errors = commandErrorSchema
            .array()
            .parse(await readFixture('command-errors.json'))
        expect(errors.map(error => error.kind)).toEqual([
            'unauthorized',
            'http',
            'network',
            'invalid',
            'platform',
        ])
    })

    test('a field the front end does not know fails the parse instead of being dropped', () => {
        expect(() =>
            gameStatusSchema.parse({ active: true, extra: 1, gameLength: 1 })
        ).toThrow()
    })

    test('the active games are what the shared overlay types expect', () => {
        expectTypeOf<ActiveGame>().toExtend<OverlayActiveGame>()
        expectTypeOf<DesktopOverlayState>().toExtend<OverlayState>()
    })
})

describe('command arguments read by the Rust side', () => {
    test('every command that takes arguments, with the names Tauri matches them by', async () => {
        const settings: Settings = {
            twitch_channel: 'jubstaaa',
            twitch_client_id: 'client',
            twitch_oauth: 'oauth:abc',
        }
        const target = {
            gameName: 'Hide on bush',
            region: 'kr',
            tagLine: 'KR1',
        }

        await commands.saveConfig(settings)
        await commands.setOverlayState({ mode: 'spectating', ...target })
        await commands.adminLogin('secret', '123456')
        await commands.fetchLiveGame(target).catch(() => {})
        await commands.checkGameStatus(target).catch(() => {})
        await commands.launchSpectator('KR', 'c2VjcmV0', 7412345678)
        await commands.updateTwitchTitle({
            channel: '#prosbase',
            clientId: 'client',
            title: 'SoloQ: Faker',
        })

        await expectFixture('command-arguments.json', sent)
    })

    test('set_overlay_state, in every mode', async () => {
        const states: DesktopOverlayState[] = [
            { mode: 'idle' },
            {
                activeGames: [GAME],
                mode: 'poll',
                poll: {
                    duration: 45,
                    options: [
                        {
                            gameName: 'FakerRiot',
                            index: 1,
                            label: 'KR — Faker',
                            players: ['Faker', null],
                            playerSlugs: ['faker'],
                            region: 'kr',
                            tagLine: 'KR1',
                            votes: 3,
                        },
                    ],
                    startedAt: 1763700000000,
                    status: 'ended',
                    timeLeft: 0,
                    totalVotes: 3,
                    winner: 1,
                },
            },
            {
                mode: 'poll',
                poll: {
                    options: [
                        {
                            index: 1,
                            label: 'EUW — Caps',
                            players: ['Caps'],
                            votes: 0,
                        },
                    ],
                    status: 'idle',
                    totalVotes: 0,
                },
            },
            {
                gameName: 'FakerRiot',
                mode: 'spectating',
                region: 'kr',
                tagLine: 'KR1',
            },
        ]
        await expectFixture('set-overlay-state.json', states)
    })
})

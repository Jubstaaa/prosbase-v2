import { describe, expect, test } from 'bun:test'
import { parseEnv } from 'node:util'

import {
    esportsWorkerEnvSchema,
    mainWorkerEnvSchema,
    matchWorkerEnvSchema,
    parseWorkerEnv,
} from './env.ts'

const database = { DATABASE_URL: 'postgres://localhost/test' }

describe('parseWorkerEnv', () => {
    test.each(['DATABASE_URL', 'RIOT_API_KEY'])(
        'the main worker names %s when it is missing',
        key => {
            const source: Record<string, string | undefined> = {
                ...database,
                RIOT_API_KEY: 'RGAPI-test',
            }
            Reflect.deleteProperty(source, key)
            expect(() => parseWorkerEnv(mainWorkerEnvSchema, source)).toThrow(
                key
            )
        }
    )

    test('the match worker also needs Mongo', () => {
        expect(() =>
            parseWorkerEnv(matchWorkerEnvSchema, {
                ...database,
                RIOT_API_KEY: 'RGAPI-test',
            })
        ).toThrow('MONGODB_URL')
    })

    test('treats an empty value as missing, as compose passes an unset variable', () => {
        expect(() =>
            parseWorkerEnv(mainWorkerEnvSchema, {
                ...database,
                RIOT_API_KEY: '',
            })
        ).toThrow('RIOT_API_KEY')
    })

    test('the esports worker needs Postgres only while it records', () => {
        expect(() => parseWorkerEnv(esportsWorkerEnvSchema, {})).toThrow(
            'DATABASE_URL'
        )
        expect(
            parseWorkerEnv(esportsWorkerEnvSchema, { ESPORTS_RECORD: 'false' })
                .ESPORTS_RECORD
        ).toBe(false)
        expect(
            parseWorkerEnv(esportsWorkerEnvSchema, database).ESPORTS_RECORD
        ).toBe(true)
    })

    test.each(['false', 'False', 'FALSE', '0', 'no', 'off'])(
        'ESPORTS_RECORD=%s turns recording off',
        value => {
            expect(
                parseWorkerEnv(esportsWorkerEnvSchema, {
                    ESPORTS_RECORD: value,
                }).ESPORTS_RECORD
            ).toBe(false)
        }
    )

    test.each(['true', 'True', '1', 'yes', 'on'])(
        'ESPORTS_RECORD=%s turns recording on',
        value => {
            expect(
                parseWorkerEnv(esportsWorkerEnvSchema, {
                    ...database,
                    ESPORTS_RECORD: value,
                }).ESPORTS_RECORD
            ).toBe(true)
        }
    )

    test.each(['disable', 'nope', 'flase'])(
        'ESPORTS_RECORD=%s fails at startup',
        value => {
            expect(() =>
                parseWorkerEnv(esportsWorkerEnvSchema, {
                    ...database,
                    ESPORTS_RECORD: value,
                })
            ).toThrow('ESPORTS_RECORD')
        }
    )

    test('reads LOLESPORTS_API_KEY as an optional override', () => {
        expect(
            parseWorkerEnv(esportsWorkerEnvSchema, {
                ...database,
                LOLESPORTS_API_KEY: 'rotated',
            }).LOLESPORTS_API_KEY
        ).toBe('rotated')
        expect(
            parseWorkerEnv(esportsWorkerEnvSchema, {
                ...database,
                LOLESPORTS_API_KEY: '',
            }).LOLESPORTS_API_KEY
        ).toBeUndefined()
    })

    test('applies defaults and leaves optional features off', () => {
        const env = parseWorkerEnv(mainWorkerEnvSchema, {
            ...database,
            ESPORTS_DISCORD_WEBHOOK_URL: '',
            RIOT_API_KEY: 'RGAPI-test',
            SITE_URL: 'https://preview.example/',
            TWITCH_CLIENT_ID: '',
        })
        expect(env.REDIS_URL).toBe('redis://localhost:56379')
        expect(env.CACHE_REDIS_URL).toBeUndefined()
        expect(env.TWITCH_CLIENT_ID).toBeUndefined()
        expect(env.TWITCH_OAUTH_TOKEN).toBeUndefined()
        expect(env.ESPORTS_DISCORD_WEBHOOK_URL).toBeUndefined()
        expect(env.SITE_URL).toBe('https://preview.example')
        expect(env.LOG_LEVEL).toBe('info')
    })

    test('accepts a pino level for LOG_LEVEL and names anything else', () => {
        const source = { ...database, RIOT_API_KEY: 'RGAPI-test' }
        expect(
            parseWorkerEnv(mainWorkerEnvSchema, {
                ...source,
                LOG_LEVEL: 'debug',
            }).LOG_LEVEL
        ).toBe('debug')
        expect(() =>
            parseWorkerEnv(mainWorkerEnvSchema, {
                ...source,
                LOG_LEVEL: 'verbose',
            })
        ).toThrow('LOG_LEVEL')
    })
})

const example = parseEnv(
    await Bun.file(new URL('../../../../.env.example', import.meta.url)).text()
)

describe('.env.example', () => {
    test.each([
        ['main', mainWorkerEnvSchema],
        ['match', matchWorkerEnvSchema],
        ['esports', esportsWorkerEnvSchema],
    ] as const)('starts the %s worker as it is copied', (_name, schema) => {
        expect(() => parseWorkerEnv(schema, example)).not.toThrow()
    })
})

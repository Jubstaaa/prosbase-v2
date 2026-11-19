import { describe, expect, test } from 'bun:test'
import { parseApiEnv } from './env.ts'

const required = {
    ADMIN_PASSWORD: 'password',
    JWT_SECRET: 'a-test-secret-of-at-least-32-characters',
    DATABASE_URL: 'postgres://localhost/test',
    MONGODB_URL: 'mongodb://localhost/test',
}

describe('parseApiEnv', () => {
    test.each(Object.keys(required))('names %s when it is missing', (key) => {
        const source: Record<string, string | undefined> = { ...required }
        delete source[key]
        expect(() => parseApiEnv(source)).toThrow(key)
    })

    test('treats an empty value as missing, as compose passes an unset variable', () => {
        expect(() => parseApiEnv({ ...required, JWT_SECRET: '' })).toThrow('JWT_SECRET')
        expect(() => parseApiEnv({ ...required, JWT_SECRET: 'your-jwt-secret-key' })).toThrow('JWT_SECRET')
    })

    test('lists every missing key at once', () => {
        let message = ''
        try {
            parseApiEnv({})
        } catch (error) {
            message = (error as Error).message
        }
        for (const key of Object.keys(required)) expect(message).toContain(key)
    })

    test('does not echo a rejected value', () => {
        expect(() => parseApiEnv({ ...required, PORT: 'hunter2' })).toThrow(/PORT/)
        expect(() => parseApiEnv({ ...required, PORT: 'hunter2' })).not.toThrow(/hunter2/)
    })

    test('applies defaults and leaves optional features off', () => {
        const env = parseApiEnv({ ...required, OVERLAY_KEY: '', DO_SPACES_KEY: '' })
        expect(env.REDIS_URL).toBe('redis://localhost:6379')
        expect(env.CACHE_REDIS_URL).toBeUndefined()
        expect(env.PORT).toBe(3001)
        expect(env.CORS_ORIGIN).toEqual(['http://localhost:3000'])
        expect(env.SITE_URL).toBe('https://prosbase.com')
        expect(env.OVERLAY_KEY).toBeUndefined()
        expect(env.RIOT_API_KEY).toBeUndefined()
        expect(env.DO_SPACES_KEY).toBeUndefined()
        expect(env.PROFILE_DISCORD_WEBHOOK_URL).toBeUndefined()
        expect(env.LOG_LEVEL).toBe('info')
    })

    test('reads RIOT_API_KEY when it is set and treats an empty one as unset', () => {
        expect(parseApiEnv({ ...required, RIOT_API_KEY: 'RGAPI-key' }).RIOT_API_KEY).toBe('RGAPI-key')
        expect(parseApiEnv({ ...required, RIOT_API_KEY: '' }).RIOT_API_KEY).toBeUndefined()
    })

    test('accepts a pino level for LOG_LEVEL and names anything else', () => {
        expect(parseApiEnv({ ...required, LOG_LEVEL: 'warn' }).LOG_LEVEL).toBe('warn')
        expect(() => parseApiEnv({ ...required, LOG_LEVEL: 'verbose' })).toThrow('LOG_LEVEL')
    })

    test('normalises the values the app reads', () => {
        const env = parseApiEnv({
            ...required,
            PORT: '8080',
            CORS_ORIGIN: 'https://a.example, https://b.example',
            SITE_URL: 'https://preview.example//',
        })
        expect(env.PORT).toBe(8080)
        expect(env.CORS_ORIGIN).toEqual(['https://a.example', 'https://b.example'])
        expect(env.SITE_URL).toBe('https://preview.example')
    })
})

import { describe, expect, test } from 'bun:test'

import { parseWebServerEnv } from './web-env.server.ts'

describe('parseWebServerEnv', () => {
    test('defaults to the compose api service, port 80 and the production site', () => {
        expect(parseWebServerEnv({})).toEqual({
            API_ORIGIN: 'http://api:3001',
            PORT: 80,
            SITE_URL: 'https://prosbase.com',
        })
    })

    test('treats empty values as unset, as compose passes a variable missing from the env file', () => {
        expect(
            parseWebServerEnv({ API_ORIGIN: '', PORT: '', SITE_URL: '' })
        ).toEqual(parseWebServerEnv({}))
    })

    test('drops trailing slashes from the api origin so proxied paths join cleanly', () => {
        expect(
            parseWebServerEnv({ API_ORIGIN: 'http://localhost:3001//' })
                .API_ORIGIN
        ).toBe('http://localhost:3001')
    })

    test('reads the port as a number', () => {
        expect(parseWebServerEnv({ PORT: '8080' }).PORT).toBe(8080)
    })

    test.each([
        ['API_ORIGIN', 'api:3001'],
        ['PORT', 'eighty'],
        ['PORT', '0'],
    ])('names %s when it is malformed', (key, value) => {
        expect(() => parseWebServerEnv({ [key]: value })).toThrow(key)
    })
})

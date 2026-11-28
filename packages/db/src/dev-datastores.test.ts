import { describe, expect, test } from 'bun:test'
import { parseEnv } from 'node:util'

import { DEFAULT_REDIS_URL } from './redis.ts'

const root = new URL('../../../', import.meta.url)
const example = parseEnv(await Bun.file(new URL('.env.example', root)).text())

const compose = Bun.YAML.parse(
    await Bun.file(new URL('docker-compose.dev.yml', root)).text()
) as {
    services?: Record<string, undefined | { ports?: string[] }>
}

function defaultHostPort(service: string): number {
    const published = compose.services?.[service]?.ports?.[0]
    if (!published)
        throw new Error(
            `${service} publishes no port in docker-compose.dev.yml`
        )
    const match = /\$\{\w+:-(\d+)\}/.exec(published)
    if (!match) throw new Error(`${service} publishes no overridable host port`)
    return Number(match[1])
}

describe('dev datastores', () => {
    test.each([
        ['postgres', 'DATABASE_URL'],
        ['mongo', 'MONGODB_URL'],
        ['redis', 'REDIS_URL'],
    ])(
        '%s: the .env.example URL uses the port docker-compose.dev.yml publishes',
        (service, variable) => {
            expect(Number(new URL(example[variable]!).port)).toBe(
                defaultHostPort(service)
            )
        }
    )

    test('the code-level Redis fallback points at the dev Redis too', () => {
        expect(Number(new URL(DEFAULT_REDIS_URL).port)).toBe(
            defaultHostPort('redis')
        )
    })
})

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

describe('dev datastores', () => {
    test.each([
        ['postgres', 'DATABASE_URL'],
        ['mongo', 'MONGODB_URL'],
        ['redis', 'REDIS_URL'],
    ])(
        '%s: the .env.example URL reaches the docker-compose.dev.yml service',
        (service, variable) => {
            expect(compose.services).toHaveProperty(service)
            expect(new URL(example[variable]!).hostname).toBe(service)
        }
    )

    test.each(['postgres', 'mongo', 'redis'])(
        '%s publishes no port to the host',
        service => {
            expect(compose.services?.[service]?.ports).toBeUndefined()
        }
    )

    test('the code-level Redis fallback is the dev Redis too', () => {
        expect(DEFAULT_REDIS_URL).toBe(example.REDIS_URL!)
    })
})

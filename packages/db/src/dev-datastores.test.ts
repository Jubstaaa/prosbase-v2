import { parseEnv } from 'node:util'
import { describe, expect, test } from 'bun:test'
import { DEFAULT_REDIS_URL } from './redis.ts'

const root = new URL('../../../', import.meta.url)
const example = parseEnv(await Bun.file(new URL('.env.example', root)).text())

// Checked where it is read: a missing service or port fails the test with its name.
const compose = Bun.YAML.parse(await Bun.file(new URL('docker-compose.dev.yml', root)).text()) as {
    services?: Record<string, { ports?: string[] } | undefined>
}

// '127.0.0.1:${POSTGRES_PORT:-55432}:5432' publishes on 55432 unless .env overrides it.
function defaultHostPort(service: string): number {
    const published = compose.services?.[service]?.ports?.[0]
    if (!published) throw new Error(`${service} publishes no port in docker-compose.dev.yml`)
    const match = /\$\{\w+:-(\d+)\}/.exec(published)
    if (!match) throw new Error(`${service} publishes no overridable host port`)
    return Number(match[1])
}

// A newcomer copies .env.example unedited; if its URLs and the compose defaults disagree, the
// apps reach whatever else listens on the old port, the silent clash the off-standard ports avoid.
describe('dev datastores', () => {
    test.each([
        ['postgres', 'DATABASE_URL'],
        ['mongo', 'MONGODB_URL'],
        ['redis', 'REDIS_URL'],
    ])('%s: the .env.example URL uses the port docker-compose.dev.yml publishes', (service, variable) => {
        expect(Number(new URL(example[variable]!).port)).toBe(defaultHostPort(service))
    })

    test('the code-level Redis fallback points at the dev Redis too', () => {
        expect(Number(new URL(DEFAULT_REDIS_URL).port)).toBe(defaultHostPort('redis'))
    })
})

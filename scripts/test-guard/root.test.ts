import { test } from 'bun:test'

test('tests run per workspace', () => {
    throw new Error(
        'Run `bun run test` from the repo root (Turborepo runs each workspace with its own setup), or `bun test` inside a workspace.',
    )
})

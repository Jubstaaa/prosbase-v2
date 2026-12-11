import { test } from 'bun:test'

test('tests run with vitest', () => {
    throw new Error(
        'Run `bun run test` (vitest, each workspace with its own setup) instead of `bun test`, which would run the tests without their setup.'
    )
})

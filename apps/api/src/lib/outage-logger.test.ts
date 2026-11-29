import { describe, expect, test } from 'bun:test'

import { createOutageLogger } from './outage-logger.ts'

function recordingLog() {
    const lines: unknown[][] = []
    return {
        error: (...args: unknown[]) => lines.push(['error', ...args]),
        info: (...args: unknown[]) => lines.push(['info', ...args]),
        lines,
    }
}

describe('createOutageLogger', () => {
    test('logs the first failure once and stays quiet while the outage lasts', () => {
        const log = recordingLog()
        const outage = createOutageLogger(log)

        outage.failed({ key: 'a' }, 'lost')
        outage.failed({ key: 'b' }, 'lost again')

        expect(log.lines).toEqual([['error', { key: 'a' }, 'lost']])
    })

    test('logs recovery once, only after a failure', () => {
        const log = recordingLog()
        const outage = createOutageLogger(log)

        outage.worked('back')
        outage.failed({}, 'lost')
        outage.worked('back')
        outage.worked('back')

        expect(log.lines).toEqual([
            ['error', {}, 'lost'],
            ['info', 'back'],
        ])
    })

    test('passes recovery fields through and reports a second outage', () => {
        const log = recordingLog()
        const outage = createOutageLogger(log)

        outage.failed({}, 'lost')
        outage.worked('back', { connection: 'x' })
        outage.failed({}, 'lost')

        expect(log.lines).toEqual([
            ['error', {}, 'lost'],
            ['info', { connection: 'x' }, 'back'],
            ['error', {}, 'lost'],
        ])
    })
})

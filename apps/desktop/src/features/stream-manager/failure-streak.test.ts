import { describe, expect, test } from 'bun:test'

import { createFailureStreak } from './failure-streak.ts'

function setup() {
    const logs: string[] = []
    const streak = createFailureStreak(
        message => logs.push(message),
        'Overlay update failed'
    )
    return { logs, streak }
}

describe('createFailureStreak', () => {
    test('logs the first failure with its label', () => {
        const { logs, streak } = setup()

        streak.failed('Overlay state update failed: 502')

        expect(logs).toEqual([
            'Overlay update failed: Overlay state update failed: 502',
        ])
    })

    test('logs a repeated failure only once', () => {
        const { logs, streak } = setup()

        streak.failed('timeout')
        streak.failed('timeout')
        streak.failed('timeout')

        expect(logs).toHaveLength(1)
    })

    test('logs again when the failure changes', () => {
        const { logs, streak } = setup()

        streak.failed('timeout')
        streak.failed('401 Unauthorized')

        expect(logs).toEqual([
            'Overlay update failed: timeout',
            'Overlay update failed: 401 Unauthorized',
        ])
    })

    test('logs the same failure again once a success ended the streak', () => {
        const { logs, streak } = setup()

        streak.failed('timeout')
        streak.succeeded()
        streak.failed('timeout')

        expect(logs).toHaveLength(2)
    })

    test('logs the message of a tagged command error and groups repeats by it', () => {
        const { logs, streak } = setup()

        streak.failed({ kind: 'platform', message: 'League window not found' })
        streak.failed({ kind: 'platform', message: 'League window not found' })

        expect(logs).toEqual(['Overlay update failed: League window not found'])
    })
})

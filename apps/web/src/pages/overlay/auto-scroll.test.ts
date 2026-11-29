import { describe, expect, test } from 'bun:test'

import { CYCLE_MS, HOLD_MS, SCROLL_MS, scrollKeyframes } from './auto-scroll.ts'

describe('scrollKeyframes', () => {
    test('does not scroll when the content fits', () => {
        expect(scrollKeyframes(0)).toBeNull()
        expect(scrollKeyframes(-12)).toBeNull()
    })

    test('scrolls down for 5s, holds 2s, scrolls up for 5s and holds 2s', () => {
        const frames = scrollKeyframes(120)

        expect(CYCLE_MS).toBe(2 * (SCROLL_MS + HOLD_MS))
        expect(
            frames?.map(frame => [
                Math.round((frame.offset ?? 0) * CYCLE_MS),
                frame.transform,
            ])
        ).toEqual([
            [0, 'translateY(0)'],
            [SCROLL_MS, 'translateY(-120px)'],
            [SCROLL_MS + HOLD_MS, 'translateY(-120px)'],
            [2 * SCROLL_MS + HOLD_MS, 'translateY(0)'],
            [CYCLE_MS, 'translateY(0)'],
        ])
    })

    test('eases the two moves and leaves the holds flat', () => {
        const eased = scrollKeyframes(50)?.map(
            frame => frame.easing !== undefined
        )

        expect(eased).toEqual([true, false, true, false, false])
    })
})

export const SCROLL_MS = 5000
export const HOLD_MS = 2000
export const CYCLE_MS = 2 * (SCROLL_MS + HOLD_MS)
const SCROLL_EASING = 'cubic-bezier(0.455, 0.03, 0.515, 0.955)'

export function scrollKeyframes(distance: number): Keyframe[] | null {
    if (distance <= 0) return null
    const bottom = `translateY(${-distance}px)`
    const down = SCROLL_MS / CYCLE_MS
    const holdBottom = (SCROLL_MS + HOLD_MS) / CYCLE_MS
    const up = (2 * SCROLL_MS + HOLD_MS) / CYCLE_MS
    return [
        { easing: SCROLL_EASING, offset: 0, transform: 'translateY(0)' },
        { offset: down, transform: bottom },
        { easing: SCROLL_EASING, offset: holdBottom, transform: bottom },
        { offset: up, transform: 'translateY(0)' },
        { offset: 1, transform: 'translateY(0)' },
    ]
}

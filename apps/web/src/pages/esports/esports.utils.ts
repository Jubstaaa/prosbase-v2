import type { EsportsEvent, EsportsMatch } from '@prosbase/types'
import { FEED_SETTLED_MS, LIVE_MATCH_REFETCH_MS, PENDING_MATCH_REFETCH_MS } from './esports.constants.ts'
import type { EsportsDayGroup } from './esports.types.ts'

const DAY_MS = 24 * 60 * 60 * 1000

function localDayKey(date: Date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function dayLabel(date: Date, now: Date) {
    const key = localDayKey(date)
    if (key === localDayKey(now)) return 'Today'
    if (key === localDayKey(new Date(now.getTime() + DAY_MS))) return 'Tomorrow'
    if (key === localDayKey(new Date(now.getTime() - DAY_MS))) return 'Yesterday'
    return date.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
}

export function groupByDay(events: EsportsEvent[], now = new Date()): EsportsDayGroup[] {
    const groups = new Map<string, EsportsDayGroup>()
    for (const event of events) {
        const date = new Date(event.startTime)
        const key = localDayKey(date)
        const group = groups.get(key) ?? { key, label: dayLabel(date, now), events: [] }
        group.events.push(event)
        groups.set(key, group)
    }
    return [...groups.values()]
}

export function percent(value: number | null) {
    if (value === null) return null
    return `${Math.round(value <= 1 ? value * 100 : value)}%`
}

// A live match refreshes fast. An upcoming one, or a finished one still waiting for its
// final frames, refreshes slowly so the page moves on without a reload.
export function matchRefetchInterval(match: EsportsMatch | undefined) {
    if (!match) return false
    if (match.state === 'inProgress') return LIVE_MATCH_REFETCH_MS
    if (match.state === 'unstarted') return PENDING_MATCH_REFETCH_MS
    const awaitingFinal = match.games.some((game) => {
        if (game.state !== 'completed' || game.snapshot?.hasStats === false) return false
        if (!game.snapshot?.frameTime || game.snapshot.frameState === 'finished') return !game.snapshot
        return Date.now() - new Date(game.snapshot.frameTime).getTime() < FEED_SETTLED_MS
    })
    return awaitingFinal ? PENDING_MATCH_REFETCH_MS : false
}

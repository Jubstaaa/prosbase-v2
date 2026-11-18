import type { EsportsEvent, EsportsGameEvent, EsportsMatch } from '@prosbase/types'
import {
    DRAGON_ALIASES,
    DRAGON_LABELS,
    FEED_SETTLED_MS,
    LIVE_MATCH_REFETCH_MS,
    PENDING_MATCH_REFETCH_MS,
    MULTIKILL_LABELS,
} from './esports.constants.ts'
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

export function gameClock(seconds: number) {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

// Which of several events from one refresh is worth announcing.
export function eventWeight(event: EsportsGameEvent) {
    if (event.type === 'multikill') return [0, 0, 50, 70, 85, 100][event.multikill ?? 0] ?? 0
    return { ace: 90, baron: 80, dragon: 60, inhibitor: 55, tower: 40, kill: event.isFirstBlood ? 30 : 10 }[event.type]
}

export function eventSound(event: EsportsGameEvent) {
    if (event.type === 'kill') return event.isFirstBlood ? 'first-blood' : 'kill'
    if (event.type === 'multikill') return `${['', '', 'double', 'triple', 'quadra', 'penta'][event.multikill ?? 2]}-${event.side}`
    return `${event.type}-${event.side}`
}

function dragonName(dragon: string | undefined) {
    const type = DRAGON_ALIASES[dragon?.toLowerCase() ?? ''] ?? dragon?.toLowerCase() ?? ''
    return DRAGON_LABELS[type] ? `${DRAGON_LABELS[type]} Dragon` : 'Dragon'
}

export function eventHeadline(event: EsportsGameEvent, teamCode: string) {
    const names = (players: EsportsGameEvent['killers']) => (players ?? []).map((player) => player.name).join(', ')
    switch (event.type) {
        case 'kill': {
            const line = event.victims?.length
                ? `${names(event.killers)} ⚔️ ${names(event.victims)}`
                : `${names(event.killers)} takes a kill`
            return event.isFirstBlood ? `First blood · ${line}` : line
        }
        case 'multikill':
            return `${names(event.killers)} · ${MULTIKILL_LABELS[event.multikill ?? 2]}!`
        case 'ace':
            return `${teamCode} · Ace!`
        case 'tower':
            return `${teamCode} destroys a turret`
        case 'inhibitor':
            return `${teamCode} destroys an inhibitor`
        case 'dragon':
            return `${teamCode} slays the ${dragonName(event.dragon)}`
        case 'baron':
            return `${teamCode} slays Baron Nashor`
    }
}

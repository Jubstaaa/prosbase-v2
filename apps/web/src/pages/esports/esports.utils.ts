import {
    type CalendarDate,
    fromDate,
    getLocalTimeZone,
    toCalendarDate,
} from '@internationalized/date'
import {
    type EsportsEvent,
    type EsportsGameEvent,
    type EsportsMatch,
    FEED_SETTLED_MS,
} from '@prosbase/shared/esports'

import { formatPercent } from '@/lib/format.ts'

const LIVE_MATCH_REFETCH_MS = 10_000
const PENDING_MATCH_REFETCH_MS = 60_000

export const ALL_LEAGUES = 'all'
export const FOLLOWING = 'following'

export const DRAGON_LABELS: Record<string, string> = {
    chemtech: 'Chemtech',
    cloud: 'Cloud',
    elder: 'Elder',
    hextech: 'Hextech',
    infernal: 'Infernal',
    mountain: 'Mountain',
    ocean: 'Ocean',
}

export const DRAGON_ALIASES: Record<string, string> = {
    air: 'cloud',
    earth: 'mountain',
    fire: 'infernal',
    water: 'ocean',
}

const MULTIKILL_LABELS: Record<number, string> = {
    2: 'Double kill',
    3: 'Triple kill',
    4: 'Quadra kill',
    5: 'Pentakill',
}

interface EsportsDayGroup {
    events: EsportsEvent[]
    key: string
    label: string
}

const relativeDay = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

export function eventHeadline(event: EsportsGameEvent, teamCode: string) {
    const names = (players: EsportsGameEvent['killers']) =>
        (players ?? []).map(player => player.name).join(', ')
    switch (event.type) {
        case 'ace':
            return `${teamCode} · Ace!`
        case 'baron':
            return `${teamCode} slays Baron Nashor`
        case 'dragon':
            return `${teamCode} slays the ${dragonName(event.dragon)}`
        case 'inhibitor':
            return `${teamCode} destroys an inhibitor`
        case 'kill': {
            const line = event.victims?.length
                ? `${names(event.killers)} ⚔️ ${names(event.victims)}`
                : `${names(event.killers)} takes a kill`
            return event.isFirstBlood ? `First blood · ${line}` : line
        }
        case 'multikill':
            return `${names(event.killers)} · ${MULTIKILL_LABELS[event.multikill ?? 2]}!`
        case 'tower':
            return `${teamCode} destroys a turret`
    }
}

export function eventSound(event: EsportsGameEvent) {
    if (event.type === 'kill')
        return event.isFirstBlood ? 'first-blood' : 'kill'
    if (event.type === 'multikill')
        return `${['', '', 'double', 'triple', 'quadra', 'penta'][event.multikill ?? 2]}-${event.side}`
    return `${event.type}-${event.side}`
}

export function eventWeight(event: EsportsGameEvent) {
    if (event.type === 'multikill')
        return [0, 0, 50, 70, 85, 100][event.multikill ?? 0] ?? 0
    return {
        ace: 90,
        baron: 80,
        dragon: 60,
        inhibitor: 55,
        kill: event.isFirstBlood ? 30 : 10,
        tower: 40,
    }[event.type]
}

export function groupByDay(
    events: EsportsEvent[],
    now = new Date(),
    timeZone = getLocalTimeZone()
): EsportsDayGroup[] {
    const today = toCalendarDate(fromDate(now, timeZone))
    const groups = new Map<string, EsportsDayGroup>()
    for (const event of events) {
        const date = new Date(event.startTime)
        const day = toCalendarDate(fromDate(date, timeZone))
        const key = day.toString()
        const group = groups.get(key) ?? {
            events: [],
            key,
            label: dayLabel(date, day, today, timeZone),
        }
        group.events.push(event)
        groups.set(key, group)
    }
    return [...groups.values()]
}

export function matchRefetchInterval(match: EsportsMatch | undefined) {
    if (!match) return false
    if (match.state === 'inProgress') return LIVE_MATCH_REFETCH_MS
    if (match.state === 'unstarted') return PENDING_MATCH_REFETCH_MS
    const awaitingFinal = match.games.some(game => {
        if (game.state !== 'completed' || game.snapshot?.hasStats === false)
            return false
        if (
            !game.snapshot?.frameTime ||
            game.snapshot.frameState === 'finished'
        )
            return !game.snapshot
        return (
            Date.now() - new Date(game.snapshot.frameTime).getTime() <
            FEED_SETTLED_MS
        )
    })
    return awaitingFinal ? PENDING_MATCH_REFETCH_MS : false
}

export function percent(value: null | number) {
    if (value === null) return null
    return formatPercent(value <= 1 ? value : value / 100)
}

function dayLabel(
    date: Date,
    day: CalendarDate,
    today: CalendarDate,
    timeZone: string
) {
    const offset = day.compare(today)
    if (Math.abs(offset) > 1)
        return date.toLocaleDateString(undefined, {
            day: 'numeric',
            month: 'short',
            timeZone,
            weekday: 'long',
        })
    const label = relativeDay.format(offset, 'day')
    return label.charAt(0).toUpperCase() + label.slice(1)
}

function dragonName(dragon: string | undefined) {
    const type =
        DRAGON_ALIASES[dragon?.toLowerCase() ?? ''] ??
        dragon?.toLowerCase() ??
        ''
    return DRAGON_LABELS[type] ? `${DRAGON_LABELS[type]} Dragon` : 'Dragon'
}

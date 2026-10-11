import type { EsportsEvent, EsportsEventTeam } from '@prosbase/types'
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

export function kickoffTime(iso: string) {
    return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

export function kickoffDateTime(iso: string) {
    return new Date(iso).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export function countdown(iso: string, now = Date.now()) {
    const minutes = Math.floor((new Date(iso).getTime() - now) / 60_000)
    if (minutes <= 0) return 'Starting soon'
    const days = Math.floor(minutes / 1440)
    const hours = Math.floor((minutes % 1440) / 60)
    if (days > 0) return `in ${days}d ${hours}h`
    if (hours > 0) return `in ${hours}h ${minutes % 60}m`
    return `in ${minutes}m`
}

export function isPlaceholderTeam(team: EsportsEventTeam) {
    return team.code === 'TBD' || team.name === 'TBD'
}

export function compactGold(gold: number) {
    return gold >= 1000 ? `${(gold / 1000).toFixed(1)}k` : String(gold)
}

export function percent(value: number | null) {
    if (value === null) return null
    return `${Math.round(value <= 1 ? value * 100 : value)}%`
}

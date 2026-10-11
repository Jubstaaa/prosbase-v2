import type { EsportsTeamRef } from '@prosbase/types'

export function isPlaceholderTeam(team: EsportsTeamRef) {
    return team.code === 'TBD' || team.name === 'TBD'
}

export function kickoffTime(iso: string) {
    return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

export function kickoffDay(iso: string) {
    return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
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

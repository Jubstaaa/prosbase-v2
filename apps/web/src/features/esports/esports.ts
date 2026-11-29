import type { EsportsTeamRef } from '@prosbase/shared/esports'

export function countdown(iso: string, now = Date.now()) {
    const minutes = Math.floor((new Date(iso).getTime() - now) / 60_000)
    if (minutes <= 0) return 'Starting soon'
    const days = Math.floor(minutes / 1440)
    const hours = Math.floor((minutes % 1440) / 60)
    if (days > 0) return `in ${days}d ${hours}h`
    if (hours > 0) return `in ${hours}h ${minutes % 60}m`
    return `in ${minutes}m`
}

export function involvesTeam(teams: EsportsTeamRef[], keys: string[]) {
    return teams.some(team => keys.includes(teamKey(team)))
}

export function isPlaceholderTeam(team: EsportsTeamRef) {
    return team.code === 'TBD' || team.name === 'TBD'
}

export function kickoffDateTime(iso: string) {
    return new Date(iso).toLocaleString(undefined, {
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        month: 'short',
        weekday: 'short',
    })
}

export function kickoffDay(iso: string) {
    return new Date(iso).toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
    })
}

export function kickoffTime(iso: string) {
    return new Date(iso).toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit',
    })
}

export function teamKey(team: EsportsTeamRef) {
    return team.prosbaseSlug ?? `code:${team.code}`
}

const SILENCE =
    'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='
let player: HTMLAudioElement | null = null

export function playSound(url: string) {
    if (!player) return
    player.src = url
    player.play().catch((error: unknown) => {
        console.warn(`[Esports] Could not play sound ${url}:`, error)
    })
}

export function unlockAudio() {
    if (player) return
    player = new Audio(SILENCE)
    player.play().catch(() => {
        player = null
    })
}

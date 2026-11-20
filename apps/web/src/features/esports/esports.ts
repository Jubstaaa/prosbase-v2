import type { EsportsTeamRef } from '@prosbase/shared'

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

// Teams without a prosbase page are followed by their esports code.
export function teamKey(team: EsportsTeamRef) {
    return team.prosbaseSlug ?? `code:${team.code}`
}

export function involvesTeam(teams: EsportsTeamRef[], keys: string[]) {
    return teams.some((team) => keys.includes(teamKey(team)))
}

// An empty, silent WAV clip, played once inside the gesture that switches sound on.
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='
let player: HTMLAudioElement | null = null

// Browsers only let audio start from a user gesture, and Safari only for an element that has
// already played inside one, so a single element is primed then and reused for every sound.
// A plain element also plays files from the storage CDN without needing CORS.
export function unlockAudio() {
    if (player) return
    player = new Audio(SILENCE)
    player.play().catch(() => {
        player = null
    })
}

export function playSound(url: string) {
    if (!player) return
    player.src = url
    player.play().catch((error: unknown) => {
        console.warn(`[Esports] Could not play sound ${url}:`, error)
    })
}

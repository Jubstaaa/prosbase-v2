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

// Teams without a prosbase page are followed by their esports code.
export function teamKey(team: EsportsTeamRef) {
    return team.prosbaseSlug ?? `code:${team.code}`
}

export function involvesTeam(teams: EsportsTeamRef[], keys: string[]) {
    return teams.some((team) => keys.includes(teamKey(team)))
}

let audio: AudioContext | null = null

// Browsers only start audio from a user gesture, so the context is created when sound is
// switched on and reused for every chime after that.
export function unlockAudio() {
    audio ??= new AudioContext()
    void audio.resume()
}

export function playChime(frequency: number) {
    if (!audio || audio.state !== 'running') return
    const oscillator = audio.createOscillator()
    const gain = audio.createGain()
    oscillator.type = 'triangle'
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0.05, audio.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.25)
    oscillator.connect(gain).connect(audio.destination)
    oscillator.start()
    oscillator.stop(audio.currentTime + 0.26)
}

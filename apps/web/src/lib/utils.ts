import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs))
}

export { getPlayerImage, getTeamLogo } from './images.ts'

export function getRankImage(rank: string | null): string {
    const tier = rank?.split(' ')[0]?.toLowerCase() || 'unranked'
    return `https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-shared-components/global/default/images/${tier}.png`
}

export function formatNumber(n: number): string {
    if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
    return n.toString()
}

const relativeTime = new Intl.RelativeTimeFormat('en', { style: 'narrow' })

export function timeAgo(date: string | Date, now: Date = new Date()): string {
    const diff = Math.floor((now.getTime() - new Date(date).getTime()) / 1000)

    if (diff < 60) return 'just now'
    if (diff < 3600) return relativeTime.format(-Math.floor(diff / 60), 'minute')
    if (diff < 86400) return relativeTime.format(-Math.floor(diff / 3600), 'hour')
    if (diff < 604800) return relativeTime.format(-Math.floor(diff / 86400), 'day')
    return new Date(date).toLocaleDateString()
}

const dateTime = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

export function formatDateTime(value: string | number | Date): string {
    return dateTime.format(new Date(value))
}

// Matches are timestamped by kickoff, but a game runs 15-35 minutes, so measuring age
// from the start makes freshly collected builds read as half an hour old. Measured
// pipeline lag from final whistle to stored row is ~4 minutes.
export function matchEndedAt(gameStartTime: string | Date | null, durationMinutes?: number | null, durationSeconds?: number | null): Date {
    const started = new Date(gameStartTime ?? 0).getTime()
    return new Date(started + ((durationMinutes ?? 0) * 60 + (durationSeconds ?? 0)) * 1000)
}

export function formatDuration(seconds: number): string {
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return `${m}:${s.toString().padStart(2, '0')}`
}

export function kdaString(k: number, d: number, a: number): string {
    return `${k}/${d}/${a}`
}

export function kdaRatio(k: number, d: number, a: number): string {
    if (d === 0) return 'Perfect'
    return ((k + a) / d).toFixed(2)
}

export function csPerMin(cs: number, durationSeconds: number): string {
    if (durationSeconds === 0) return '0.0'
    return (cs / (durationSeconds / 60)).toFixed(1)
}

export function winRate(wins: number, losses: number): string {
    const total = wins + losses
    if (total === 0) return '0%'
    return `${Math.round((wins / total) * 100)}%`
}

const RANK_TIERS: Record<string, string> = {
    CHALLENGER: 'Challenger',
    GRANDMASTER: 'Grandmaster',
    MASTER: 'Master',
    DIAMOND: 'Diamond',
    EMERALD: 'Emerald',
    PLATINUM: 'Platinum',
    GOLD: 'Gold',
    SILVER: 'Silver',
    BRONZE: 'Bronze',
    IRON: 'Iron',
}

const APEX_TIERS = new Set(['MASTER', 'GRANDMASTER', 'CHALLENGER'])

// Riot reports apex tiers with a placeholder division ("CHALLENGER I"); they have none.
export function formatRank(rank: string | null): string {
    if (!rank) return 'Unranked'
    const [rawTier = '', division] = rank.split(' ')
    const tier = RANK_TIERS[rawTier.toUpperCase()] ?? rawTier
    return division && !APEX_TIERS.has(rawTier.toUpperCase()) ? `${tier} ${division}` : tier
}

export function roleLabel(role: string): string {
    const labels: Record<string, string> = {
        TOP: 'Top',
        JUNGLE: 'Jungle',
        MIDDLE: 'Mid',
        BOTTOM: 'ADC',
        UTILITY: 'Support',
    }
    return labels[role?.toUpperCase()] ?? role
}

export function extractYoutubeId(url: string): string | null {
    try {
        const parsed = new URL(url)
        if (parsed.hostname.includes('youtu.be')) return parsed.pathname.slice(1) || null
        if (parsed.pathname.startsWith('/shorts/')) return parsed.pathname.split('/')[2] || null
        return parsed.searchParams.get('v')
    } catch {
        // Video links are entered by hand in the dashboard; one that is not a URL has no video id.
        return null
    }
}

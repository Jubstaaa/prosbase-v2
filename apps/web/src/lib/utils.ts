import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs))
}

const GHOST_PLAYER_IMAGE_URL = 'https://prosbasev2.fra1.digitaloceanspaces.com/system/ghost-player.webp'

export function getPlayerImage(photo: string | null): string {
    if (!photo) return GHOST_PLAYER_IMAGE_URL
    return photo // Now comes as a full URL from DB
}

export function getTeamLogo(logo: string | null): string {
    if (!logo) return ''
    return logo // Now comes as a full URL from DB
}

export function getRankImage(rank: string): string {
    const tier = rank?.split(' ')[0]?.toLowerCase() || 'unranked'
    return `https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-shared-components/global/default/images/${tier}.png`
}

export function formatNumber(n: number): string {
    if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
    return n.toString()
}

export function timeAgo(date: string | Date): string {
    const now = Date.now()
    const then = new Date(date).getTime()
    const diff = Math.floor((now - then) / 1000)

    if (diff < 60) return 'just now'
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
    if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`
    return new Date(date).toLocaleDateString()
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

export function formatRank(rank: string | null): string {
    if (!rank) return 'Unranked'
    const parts = rank.split(' ')
    const tier = RANK_TIERS[parts[0]?.toUpperCase() ?? ''] ?? parts[0]
    return parts.length > 1 ? `${tier} ${parts[1]}` : tier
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

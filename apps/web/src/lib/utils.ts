import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs))
}

const GHOST_PLAYER_IMAGE_URL = 'https://prosbasev2.fra1.digitaloceanspaces.com/system/ghost-player.webp'

const FANDOM_IMAGE_HOST = 'static.wikia.nocookie.net'
const DEFAULT_IMAGE_WIDTH = 256

// Photos and logos are Leaguepedia uploads on Fandom's CDN, often 500 KB+ originals shown
// at 36px. Fandom serves a resized copy through its own URL scheme, which cuts that ~100x.
function fandomThumbnail(url: string, width: number): string {
    if (!URL.canParse(url)) return url
    const parsed = new URL(url)
    if (parsed.hostname !== FANDOM_IMAGE_HOST || parsed.pathname.includes('/scale-to-width')) return url

    const revision = parsed.pathname.endsWith('/revision/latest') ? '' : '/revision/latest'
    parsed.pathname = `${parsed.pathname}${revision}/scale-to-width-down/${width}`
    return parsed.toString()
}

export function getPlayerImage(photo: string | null, width = DEFAULT_IMAGE_WIDTH): string {
    if (!photo) return GHOST_PLAYER_IMAGE_URL
    return fandomThumbnail(photo, width)
}

export function getTeamLogo(logo: string | null, width = DEFAULT_IMAGE_WIDTH): string {
    if (!logo) return ''
    return fandomThumbnail(logo, width)
}

export function getRankImage(rank: string | null): string {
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
        return null
    }
}

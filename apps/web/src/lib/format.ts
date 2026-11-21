export function formatNumber(n: number): string {
    if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
    return n.toString()
}

const percentFormats = new Map<number, Intl.NumberFormat>()

/** A 0-1 ratio as a percentage, with at most `maximumFractionDigits` decimals. */
export function formatPercent(ratio: number, maximumFractionDigits = 0): string {
    let format = percentFormats.get(maximumFractionDigits)
    if (!format) {
        format = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits })
        percentFormats.set(maximumFractionDigits, format)
    }
    return format.format(ratio)
}

export function winRate(wins: number, losses: number, maximumFractionDigits = 0): string {
    const total = wins + losses
    return formatPercent(total === 0 ? 0 : wins / total, maximumFractionDigits)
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

export function formatDuration(seconds: number): string {
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return `${m}:${s.toString().padStart(2, '0')}`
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

const ROLE_LABELS: Record<string, string> = {
    TOP: 'Top',
    JUNGLE: 'Jungle',
    MIDDLE: 'Mid',
    BOTTOM: 'ADC',
    UTILITY: 'Support',
}

export function roleLabel(role: string): string {
    return ROLE_LABELS[role?.toUpperCase()] ?? role
}

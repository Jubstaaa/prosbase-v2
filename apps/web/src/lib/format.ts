const compactNumber = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 1,
    notation: 'compact',
})

export function formatNumber(n: number): string {
    return compactNumber.format(n)
}

const percentFormats = new Map<number, Intl.NumberFormat>()

export function formatPercent(
    ratio: number,
    maximumFractionDigits = 0
): string {
    let format = percentFormats.get(maximumFractionDigits)
    if (!format) {
        format = new Intl.NumberFormat('en-US', {
            maximumFractionDigits,
            style: 'percent',
        })
        percentFormats.set(maximumFractionDigits, format)
    }
    return format.format(ratio)
}

export function winRate(
    wins: number,
    losses: number,
    maximumFractionDigits = 0
): string {
    const total = wins + losses
    return formatPercent(total === 0 ? 0 : wins / total, maximumFractionDigits)
}

const relativeTime = new Intl.RelativeTimeFormat('en', { style: 'narrow' })

export function timeAgo(date: Date | string, now: Date = new Date()): string {
    const diff = Math.floor((now.getTime() - new Date(date).getTime()) / 1000)

    if (diff < 60) return 'just now'
    if (diff < 3600)
        return relativeTime.format(-Math.floor(diff / 60), 'minute')
    if (diff < 86400)
        return relativeTime.format(-Math.floor(diff / 3600), 'hour')
    if (diff < 604800)
        return relativeTime.format(-Math.floor(diff / 86400), 'day')
    return new Date(date).toLocaleDateString()
}

const dateTime = new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    month: 'short',
    year: 'numeric',
})

export function formatDateTime(value: Date | number | string): string {
    return dateTime.format(new Date(value))
}

export function formatDuration(seconds: number): string {
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return `${m}:${s.toString().padStart(2, '0')}`
}

const RANK_TIER_LABELS = {
    BRONZE: 'Bronze',
    CHALLENGER: 'Challenger',
    DIAMOND: 'Diamond',
    EMERALD: 'Emerald',
    GOLD: 'Gold',
    GRANDMASTER: 'Grandmaster',
    IRON: 'Iron',
    MASTER: 'Master',
    PLATINUM: 'Platinum',
    SILVER: 'Silver',
} as const

function labelOf<T extends object>(
    labels: T,
    key: string
): T[keyof T] | undefined {
    return Object.hasOwn(labels, key) ? labels[key as keyof T] : undefined
}

const APEX_TIERS = new Set(['CHALLENGER', 'GRANDMASTER', 'MASTER'])

export function formatRank(rank: null | string): string {
    if (!rank) return 'Unranked'
    const [rawTier = '', division] = rank.split(' ')
    const tier = labelOf(RANK_TIER_LABELS, rawTier.toUpperCase()) ?? rawTier
    return division && !APEX_TIERS.has(rawTier.toUpperCase())
        ? `${tier} ${division}`
        : tier
}

const ROLE_LABELS = {
    BOTTOM: 'ADC',
    JUNGLE: 'Jungle',
    MIDDLE: 'Mid',
    TOP: 'Top',
    UTILITY: 'Support',
} as const

export function roleLabel(role: string): string {
    return labelOf(ROLE_LABELS, role.toUpperCase()) ?? role
}

import type { DataFreshness as Freshness } from '@prosbase/types'
import { timeAgo } from '@/lib/utils.ts'

interface DataFreshnessProps {
    freshness?: Freshness | null
}

export function DataFreshness({ freshness }: DataFreshnessProps) {
    if (!freshness) return null

    const parts = [
        freshness.updatedAt ? `Updated ${timeAgo(freshness.updatedAt)}` : null,
        freshness.patch ? `Patch ${freshness.patch}` : null,
        freshness.scope,
        freshness.count != null
            ? `${freshness.count.toLocaleString('en-US')}${freshness.countLabel ? ` ${freshness.countLabel}` : ''}`
            : null,
    ].filter(Boolean)

    if (parts.length === 0) return null

    return (
        <p className="text-[11px] text-white/25">{parts.join(' · ')}</p>
    )
}

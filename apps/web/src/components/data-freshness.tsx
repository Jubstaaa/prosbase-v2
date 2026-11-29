import type { DataFreshness as Freshness } from '@prosbase/shared/api'

import { timeAgo } from '@/lib/format.ts'

export type LooseFreshness = {
    [K in keyof Freshness]: Freshness[K] | undefined
}

interface DataFreshnessProps {
    freshness?: LooseFreshness | null | undefined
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

    return <p className="text-2xs text-white/50">{parts.join(' · ')}</p>
}

import type { ReactNode } from 'react'

import type { LooseFreshness } from './data-freshness.tsx'

import { DataFreshness } from './data-freshness.tsx'

interface PageContentProps {
    children: ReactNode
    filters?: ReactNode
    freshness?: LooseFreshness | null | undefined
    subtitle?: string
    title: string
}

export function PageContent({
    children,
    filters,
    freshness,
    subtitle,
    title,
}: PageContentProps) {
    return (
        <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
                <h1 className="text-xl font-bold tracking-tight">{title}</h1>
                {subtitle && (
                    <p className="text-xs text-white/50">{subtitle}</p>
                )}
                <DataFreshness freshness={freshness} />
            </div>

            {filters && (
                <div className="flex flex-col items-start rounded-2xl bg-pb-graymid border border-white/5 overflow-hidden">
                    <div className="w-full flex flex-wrap p-3 lg:p-4 items-center gap-2.5">
                        {filters}
                    </div>
                </div>
            )}

            <div className="flex flex-col gap-3">{children}</div>
        </div>
    )
}

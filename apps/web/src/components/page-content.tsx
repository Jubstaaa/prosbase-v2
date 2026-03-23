import type { ReactNode } from 'react'

interface PageContentProps {
    title: string
    subtitle?: string
    filters?: ReactNode
    children: ReactNode
}

export function PageContent({ title, subtitle, filters, children }: PageContentProps) {
    return (
        <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
                <h1 className="text-xl font-bold tracking-tight">{title}</h1>
                {subtitle && (
                    <p className="text-xs text-white/40">{subtitle}</p>
                )}
            </div>

            {filters && (
                <div className="flex flex-col items-start rounded-2xl bg-pb-graymid border border-white/5 overflow-hidden">
                    <div className="w-full flex flex-wrap p-3 lg:p-4 items-center gap-2.5">
                        {filters}
                    </div>
                </div>
            )}

            <div className="flex flex-col gap-3">
                {children}
            </div>
        </div>
    )
}

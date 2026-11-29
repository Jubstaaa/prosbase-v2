import { Link } from 'react-router'

import { Icon, type IconType } from '@/components/icons/icon.tsx'

interface HomeSectionProps {
    children: React.ReactNode
    icon: IconType
    title: string
    viewAllLabel?: string
    viewAllTo: string
}

export function HomeSection({
    children,
    icon,
    title,
    viewAllLabel = 'View all',
    viewAllTo,
}: HomeSectionProps) {
    return (
        <section className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
                <h2 className="flex items-center gap-2.5 text-sm font-black uppercase tracking-[0.15em] text-white">
                    <span className="text-brand-500">
                        <Icon className="h-4 w-4" type={icon} />
                    </span>
                    {title}
                </h2>
                <Link
                    className="shrink-0 text-xs font-semibold text-white/50 transition-colors hover:text-brand-500"
                    to={viewAllTo}>
                    {viewAllLabel} →
                </Link>
            </div>
            {children}
        </section>
    )
}

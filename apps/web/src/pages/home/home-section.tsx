import { Link } from 'react-router-dom'
import { Icon } from '@/components/icons.tsx'

interface HomeSectionProps {
    icon: string
    title: string
    viewAllTo: string
    viewAllLabel?: string
    children: React.ReactNode
}

export function HomeSection({ icon, title, viewAllTo, viewAllLabel = 'View all', children }: HomeSectionProps) {
    return (
        <section className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
                <h2 className="flex items-center gap-2.5 text-sm font-black uppercase tracking-[0.15em] text-white">
                    <span className="text-brand-500">
                        <Icon type={icon} className="h-4 w-4" />
                    </span>
                    {title}
                </h2>
                <Link
                    to={viewAllTo}
                    className="shrink-0 text-xs font-semibold text-white/40 transition-colors hover:text-brand-500"
                >
                    {viewAllLabel} →
                </Link>
            </div>
            {children}
        </section>
    )
}

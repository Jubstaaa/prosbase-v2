import { Link } from 'react-router'

import { Icon, type IconType } from '@/components/icons/icon.tsx'

const EXPLORE_LINKS: { icon: IconType; label: string; to: string }[] = [
    { icon: 'pros', label: 'Pro Players', to: '/pros' },
    { icon: 'teams', label: 'Teams', to: '/teams' },
    { icon: 'leagues', label: 'Leagues', to: '/leagues' },
    { icon: 'champions', label: 'Champions', to: '/champions' },
]

export function HomeExplore() {
    return (
        <section className="flex flex-col items-start gap-3 rounded-2xl border border-white/5 bg-pb-graymid px-6 py-8">
            <h2 className="text-sm font-black uppercase tracking-[0.15em] text-white">
                Explore Prosbase
            </h2>
            <p className="max-w-2xl text-xs leading-relaxed text-white/50">
                Browse every tracked professional player, their teams and the
                leagues they compete in, or see how pros build each champion.
            </p>
            <div className="flex flex-wrap gap-2">
                {EXPLORE_LINKS.map(link => (
                    <Link
                        className="flex items-center gap-2 rounded-xl border border-white/10 bg-pb-graydark px-3.5 py-2 text-xs font-semibold text-white/70 transition-colors hover:border-brand-500/40 hover:text-white"
                        key={link.to}
                        to={link.to}>
                        <Icon className="h-4 w-4" type={link.icon} />
                        {link.label}
                    </Link>
                ))}
            </div>
        </section>
    )
}

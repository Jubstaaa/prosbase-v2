import { Link } from 'react-router'

import { Icon } from '@/components/icons/icon.tsx'

interface HomeHeroProps {
    onOpenSearch: () => void
}

const QUICK_LINKS = [
    { label: 'Pro Builds', to: '/probuilds' },
    { label: 'Live Streams', to: '/streams' },
    { label: 'Teams', to: '/teams' },
    { label: 'Champions', to: '/champions' },
]

export function HomeHero({ onOpenSearch }: HomeHeroProps) {
    return (
        <section className="flex flex-col gap-6 rounded-3xl border border-white/5 bg-pb-graymid px-6 py-10 md:px-10 md:py-14">
            <div className="flex flex-col gap-3">
                <h1 className="max-w-2xl text-2xl font-black leading-tight text-white md:text-4xl">
                    Track League of Legends pro players, builds and live games
                </h1>
                <p className="max-w-2xl text-sm leading-relaxed text-white/50">
                    Ranked accounts, match history, item builds, runes, teams
                    and streams from professional players across every major
                    region — updated continuously.
                </p>
            </div>

            <button
                className="group flex w-full max-w-xl items-center gap-3 rounded-2xl border border-white/10 bg-pb-graydark px-5 py-4 text-left transition-colors hover:border-brand-500/40"
                onClick={onOpenSearch}
                type="button">
                <span className="text-white/50 transition-colors group-hover:text-brand-500">
                    <Icon className="h-5 w-5" type="search" />
                </span>
                <span className="flex-1 text-sm text-white/50">
                    Search a player, team, league or champion
                </span>
                <kbd className="hidden rounded-md border border-white/10 px-2 py-1 text-3xs font-medium text-white/50 sm:block">
                    ⌘K
                </kbd>
            </button>

            <div className="flex flex-wrap items-center gap-2">
                {QUICK_LINKS.map(link => (
                    <Link
                        className="rounded-full border border-white/10 px-3.5 py-1.5 text-xs font-semibold text-white/60 transition-colors hover:border-brand-500/40 hover:text-white"
                        key={link.to}
                        to={link.to}>
                        {link.label}
                    </Link>
                ))}
            </div>
        </section>
    )
}

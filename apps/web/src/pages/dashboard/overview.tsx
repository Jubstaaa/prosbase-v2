import { Link } from 'react-router-dom'
import { PageContent } from '@/components/page-content.tsx'

const cards = [
    { to: '/dashboard/summoners', title: 'Summoners', desc: 'Add and sync summoners from Riot API' },
    { to: '/dashboard/assign', title: 'Assign Players', desc: 'Link summoners to pro players' },
    { to: '/dashboard/seasons', title: 'Seasons', desc: 'Manage seasons, splits, current split, and archive windows' },
    { to: '/dashboard/pentakills', title: 'Pentakills', desc: 'View matches with pentakills' },
    { to: '/dashboard/pentakill-videos', title: 'Pentakill Videos', desc: 'Manage YouTube highlight entries for players' },
]

export function DashboardOverviewPage() {
    return (
        <PageContent
            title="Dashboard"
            subtitle="Admin tools for summoner onboarding, matching, pentakill monitoring, and video management"
        >
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
                {cards.map(card => (
                    <Link
                        key={card.to}
                        to={card.to}
                        className="p-6 bg-pb-graymid rounded-xl border border-white/5 hover:border-brand-500/50 transition-colors group"
                    >
                        <h2 className="text-lg font-bold mb-2 group-hover:text-brand-500 transition-colors">
                            {card.title}
                        </h2>
                        <p className="text-sm text-white/50">{card.desc}</p>
                    </Link>
                ))}
            </div>
        </PageContent>
    )
}

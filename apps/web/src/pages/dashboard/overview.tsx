import { Link } from 'react-router-dom'
import { PageContent } from '@/components/page-content.tsx'
import { dashboardCardClass, dashboardHelperClass } from '@/components/dashboard-ui.tsx'

const cards = [
    { to: '/dashboard/assign', title: 'Summoners', desc: 'Add, assign, reassign, and manage summoners' },
    { to: '/dashboard/players', title: 'Players', desc: 'Create and manage manual players, then merge them into fandom records' },
    { to: '/dashboard/seasons', title: 'Seasons', desc: 'Manage seasons, splits, current split, and archive windows' },
    { to: '/dashboard/pentakills', title: 'Pentakills', desc: 'View matches with pentakills' },
    { to: '/dashboard/pentakill-videos', title: 'Pentakill Videos', desc: 'Manage YouTube highlight entries for players' },
    { to: '/dashboard/profile-requests', title: 'Profile Requests', desc: 'Review player profiles submitted by the community' },
]

export function DashboardOverviewPage() {
    return (
        <PageContent
            title="Dashboard"
            subtitle="Admin tools for summoner onboarding, matching, pentakill monitoring, and video management"
        >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                {cards.map(card => (
                    <Link
                        key={card.to}
                        to={card.to}
                        className={`${dashboardCardClass} group flex min-h-[180px] flex-col justify-between p-5 transition-colors hover:border-brand-500/40`}
                    >
                        <div className="space-y-2">
                            <div className="text-[11px] font-black uppercase tracking-[0.18em] text-white/40">Dashboard</div>
                            <h2 className="text-lg font-bold transition-colors group-hover:text-brand-500">
                                {card.title}
                            </h2>
                        </div>
                        <p className={dashboardHelperClass}>{card.desc}</p>
                    </Link>
                ))}
            </div>
        </PageContent>
    )
}

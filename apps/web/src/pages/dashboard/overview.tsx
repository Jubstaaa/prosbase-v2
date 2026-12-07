import { Link } from 'react-router'

import { PageContent } from '@/components/shared/page-content.tsx'
import {
    dashboardCardClass,
    dashboardHelperClass,
} from '@/features/dashboard/dashboard-ui.tsx'

const cards = [
    {
        desc: 'Add, assign, reassign, and manage summoners',
        title: 'Summoners',
        to: '/dashboard/assign',
    },
    {
        desc: 'Create and manage manual players, then merge them into fandom records',
        title: 'Players',
        to: '/dashboard/players',
    },
    {
        desc: 'Manage seasons, splits, current split, and archive windows',
        title: 'Seasons',
        to: '/dashboard/seasons',
    },
    {
        desc: 'View matches with pentakills',
        title: 'Pentakills',
        to: '/dashboard/pentakills',
    },
    {
        desc: 'Manage YouTube highlight entries for players',
        title: 'Pentakill Videos',
        to: '/dashboard/pentakill-videos',
    },
    {
        desc: 'Review player profiles submitted by the community',
        title: 'Profile Requests',
        to: '/dashboard/profile-requests',
    },
]

export function DashboardOverviewPage() {
    return (
        <PageContent
            subtitle="Admin tools for summoner onboarding, matching, pentakill monitoring, and video management"
            title="Dashboard">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                {cards.map(card => (
                    <Link
                        className={`${dashboardCardClass} group flex min-h-[180px] flex-col justify-between p-5 transition-colors hover:border-brand-500/40`}
                        key={card.to}
                        to={card.to}>
                        <div className="space-y-2">
                            <div className="text-2xs font-black uppercase tracking-[0.18em] text-white/40">
                                Dashboard
                            </div>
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

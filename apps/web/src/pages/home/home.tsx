import { useOutletContext } from 'react-router'

import type { LayoutOutletContext } from '@/components/layout/layout.types.ts'

import { HomeEsports } from './home-esports.tsx'
import { HomeExplore } from './home-explore.tsx'
import { HomeHero } from './home-hero.tsx'
import { HomeLatestBuilds } from './home-latest-builds.tsx'
import { HomeLiveStreams } from './home-live-streams.tsx'
import { HomePopularChampions } from './home-popular-champions.tsx'
import { HomeRecentPentakills } from './home-recent-pentakills.tsx'
import { HomeTopPlayers } from './home-top-players.tsx'

export function HomePage() {
    const { openSearch } = useOutletContext<LayoutOutletContext>()

    return (
        <div className="flex flex-col gap-14">
            <HomeHero onOpenSearch={openSearch} />
            <HomeEsports />
            <HomeLiveStreams />
            <HomeTopPlayers />
            <HomeLatestBuilds />
            <HomePopularChampions />
            <HomeRecentPentakills />
            <HomeExplore />
        </div>
    )
}

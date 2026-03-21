import { Routes, Route } from 'react-router-dom'
import { Layout } from './components/layout.tsx'
import { LeaderboardPage } from './pages/leaderboard/leaderboard.tsx'
import { PlayerPage } from './pages/player/player.tsx'
import { ProbuildsPage } from './pages/probuilds/probuilds.tsx'
import { StreamsPage } from './pages/streams/streams.tsx'
import { LiveGamePage } from './pages/live-game/live-game.tsx'
import { GhostsPage } from './pages/ghosts/ghosts.tsx'
import { ProsPage } from './pages/pros/pros.tsx'
import { TeamsPage } from './pages/teams/teams.tsx'
import { ChampionsPage } from './pages/champions/champions.tsx'
import { ChampionDetailPage } from './pages/champions/champion-detail.tsx'
import { LeaguesPage } from './pages/leagues/leagues.tsx'
import { CreateProfilePage } from './pages/create-profile/create-profile.tsx'
import { SearchPage } from './pages/search/search.tsx'

export function App() {
    return (
        <Routes>
            <Route element={<Layout />}>
                <Route index element={<LeaderboardPage />} />
                <Route path="player/:slug" element={<PlayerPage />} />
                <Route path="probuilds" element={<ProbuildsPage />} />
                <Route path="pros" element={<ProsPage />} />
                <Route path="teams" element={<TeamsPage />} />
                <Route path="champions" element={<ChampionsPage />} />
                <Route path="champions/:slug" element={<ChampionDetailPage />} />
                <Route path="leagues" element={<LeaguesPage />} />
                <Route path="streams" element={<StreamsPage />} />
                <Route path="live" element={<LiveGamePage />} />
                <Route path="ghosts" element={<GhostsPage />} />
                <Route path="create-profile" element={<CreateProfilePage />} />
                <Route path="search" element={<SearchPage />} />
            </Route>
        </Routes>
    )
}


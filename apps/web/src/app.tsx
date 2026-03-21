import { Routes, Route } from 'react-router-dom'
import { Layout } from './components/layout.tsx'
import { LeaderboardPage } from './pages/leaderboard/leaderboard.tsx'
import { PlayerPage } from './pages/player/player.tsx'
import { ProbuildsPage } from './pages/probuilds/probuilds.tsx'
import { StreamsPage } from './pages/streams/streams.tsx'
import { LiveGamePage } from './pages/live-game/live-game.tsx'
import { SearchPage } from './pages/search/search.tsx'
import { GhostsPage } from './pages/ghosts/ghosts.tsx'

export function App() {
    return (
        <Routes>
            <Route element={<Layout />}>
                <Route index element={<LeaderboardPage />} />
                <Route path="player/:slug" element={<PlayerPage />} />
                <Route path="probuilds" element={<ProbuildsPage />} />
                <Route path="streams" element={<StreamsPage />} />
                <Route path="live" element={<LiveGamePage />} />
                <Route path="search" element={<SearchPage />} />
                <Route path="ghosts" element={<GhostsPage />} />
            </Route>
        </Routes>
    )
}

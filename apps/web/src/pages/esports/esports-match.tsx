import { useCallback, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ErrorMessage } from '@/components/error-message.tsx'
import { Loading } from '@/components/loading.tsx'
import { api } from '@/lib/api.ts'

import { EsportsGameTabs } from './esports-game-tabs.tsx'
import { EsportsMatchHeader } from './esports-match-header.tsx'
import { EsportsMediaLinks } from './esports-media-links.tsx'
import { EsportsScoreboard } from './esports-scoreboard.tsx'
import { LIVE_MATCH_REFETCH_MS } from './esports.constants.ts'

export function EsportsMatchPage() {
    const { matchId } = useParams<{ matchId: string }>()

    const [selectedGameId, setSelectedGameId] = useState<string | null>(null)

    const { data: match, isLoading, isError } = useQuery({
        queryKey: ['esports-match', matchId],
        queryFn: () => api.esportsMatch(matchId!),
        enabled: !!matchId,
        refetchInterval: (query) => (query.state.data?.state === 'inProgress' ? LIVE_MATCH_REFETCH_MS : false),
    })

    // Default to the game being played, else the latest one that has stats, so a finished
    // series opens on its deciding game rather than an empty Game 1.
    const selectedGame = useMemo(() => {
        const games = match?.games ?? []
        return games.find((game) => game.id === selectedGameId)
            ?? games.find((game) => game.state === 'inProgress')
            ?? [...games].reverse().find((game) => game.snapshot)
            ?? games[0]
            ?? null
    }, [match, selectedGameId])

    const handleSelectGame = useCallback((gameId: string) => setSelectedGameId(gameId), [])

    if (isLoading) return <Loading />
    if (isError || !match) return <ErrorMessage message="Match not found" />

    return (
        <div className="flex flex-col gap-5">
            <Link to="/esports" className="w-fit text-xs font-semibold text-white/40 transition-colors hover:text-brand-500">
                ← All matches
            </Link>

            <EsportsMatchHeader match={match} />

            {match.state !== 'completed' && <EsportsMediaLinks title="Watch" media={match.streams} />}

            <EsportsGameTabs selectedId={selectedGame?.id ?? null} games={match.games} onSelect={handleSelectGame} />

            {selectedGame && <EsportsScoreboard game={selectedGame} teams={match.teams} />}

            {selectedGame && <EsportsMediaLinks title="Replay" media={selectedGame.vods} />}
        </div>
    )
}

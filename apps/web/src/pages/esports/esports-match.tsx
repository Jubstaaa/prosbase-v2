import { useCallback, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { isNotFound } from '@/lib/api.ts'
import { NotFoundPage } from '@/pages/not-found/not-found.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { EsportsPreferences } from '@/pages/esports/esports-preferences.tsx'
import { Loading } from '@/components/loading.tsx'
import { useEsportsPrefs } from '@/features/esports/use-esports-prefs.ts'
import { esportsQueries } from '@/features/esports/esports.queries.ts'

import { EsportsAnnouncementBanner } from './esports-announcement.tsx'
import { EsportsGameTabs } from './esports-game-tabs.tsx'
import { EsportsMatchHeader } from './esports-match-header.tsx'
import { EsportsMediaLinks } from './esports-media-links.tsx'
import { EsportsScoreboard } from './esports-scoreboard.tsx'
import { useLiveAnnouncement } from './use-live-announcement.ts'
import { matchRefetchInterval } from './esports.utils.ts'

export function EsportsMatchPage() {
    const { matchId } = useParams<{ matchId: string }>()
    const { hideScores, sound } = useEsportsPrefs()

    const [selectedGameId, setSelectedGameId] = useState<string | null>(null)

    const {
        data: match,
        isLoading,
        error,
        refetch,
    } = useQuery({
        ...esportsQueries.match(matchId ?? ''),
        enabled: !!matchId,
        refetchInterval: (query) => matchRefetchInterval(query.state.data),
    })

    // Default to the game being played, else the latest one that has stats, so a finished
    // series opens on its deciding game rather than an empty Game 1. With scores hidden it
    // opens on Game 1, since jumping to Game 5 would give away how long the series went.
    const selectedGame = useMemo(() => {
        const games = match?.games ?? []
        return (
            games.find((game) => game.id === selectedGameId) ??
            games.find((game) => game.state === 'inProgress') ??
            (hideScores ? undefined : [...games].reverse().find((game) => game.snapshot)) ??
            games[0] ??
            null
        )
    }, [match, selectedGameId, hideScores])

    const handleSelectGame = useCallback((gameId: string) => setSelectedGameId(gameId), [])

    const announcement = useLiveAnnouncement(selectedGame, !hideScores, sound)

    if (isLoading) return <Loading />
    if (isNotFound(error)) return <NotFoundPage />
    if (!match) return <ErrorMessage onRetry={() => void refetch()} />

    const teamCode = (teamId: string | null | undefined, fallback: string) =>
        match.teams.find((team) => team.id === teamId)?.code ?? fallback

    return (
        <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Link to="/esports" className="w-fit text-xs font-semibold text-white/50 transition-colors hover:text-brand-500">
                    ← All matches
                </Link>
                <EsportsPreferences showSound={match.state === 'inProgress'} />
            </div>

            <EsportsMatchHeader match={match} />

            {match.state !== 'completed' && <EsportsMediaLinks title="Watch" media={match.streams} />}

            <EsportsGameTabs selectedId={selectedGame?.id ?? null} games={match.games} onSelect={handleSelectGame} />

            {selectedGame && <EsportsScoreboard game={selectedGame} teams={match.teams} />}

            <EsportsAnnouncementBanner
                announcement={announcement}
                blueCode={teamCode(selectedGame?.blueTeamId, 'Blue')}
                redCode={teamCode(selectedGame?.redTeamId, 'Red')}
            />

            {selectedGame && <EsportsMediaLinks title="Replay" media={selectedGame.vods} />}
        </div>
    )
}

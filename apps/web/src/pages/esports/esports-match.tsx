import { useQuery } from '@tanstack/react-query'
import { useCallback, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'

import { ErrorMessage } from '@/components/shared/error-message.tsx'
import { Loading } from '@/components/shared/loading.tsx'
import { esportsQueries } from '@/features/esports/esports.queries.ts'
import { matchRefetchInterval } from '@/features/esports/esports.utils.ts'
import { useEsportsPrefs } from '@/features/esports/use-esports-prefs.ts'
import { isNotFound } from '@/lib/api-core.ts'
import { EsportsPreferences } from '@/pages/esports/esports-preferences.tsx'
import { NotFoundPage } from '@/pages/not-found/not-found.tsx'

import { EsportsAnnouncementBanner } from './esports-announcement.tsx'
import { EsportsGameTabs } from './esports-game-tabs.tsx'
import { EsportsMatchHeader } from './esports-match-header.tsx'
import { EsportsMediaLinks } from './esports-media-links.tsx'
import { EsportsScoreboard } from './esports-scoreboard.tsx'
import { useLiveAnnouncement } from './use-live-announcement.ts'

export function EsportsMatchPage() {
    const { matchId } = useParams<{ matchId: string }>()
    const { hideScores, sound } = useEsportsPrefs()

    const [selectedGameId, setSelectedGameId] = useState<null | string>(null)

    const {
        data: match,
        error,
        isLoading,
        refetch,
    } = useQuery({
        ...esportsQueries.match(matchId ?? ''),
        enabled: !!matchId,
        refetchInterval: query => matchRefetchInterval(query.state.data),
    })

    const selectedGame = useMemo(() => {
        const games = match?.games ?? []
        return (
            games.find(game => game.id === selectedGameId) ??
            games.find(game => game.state === 'inProgress') ??
            (hideScores
                ? undefined
                : [...games].reverse().find(game => game.snapshot)) ??
            games[0] ??
            null
        )
    }, [match, selectedGameId, hideScores])

    const handleSelectGame = useCallback((gameId: string) => {
        setSelectedGameId(gameId)
    }, [])

    const announcement = useLiveAnnouncement(selectedGame, !hideScores, sound)

    if (isLoading) return <Loading />
    if (isNotFound(error)) return <NotFoundPage />
    if (!match) return <ErrorMessage onRetry={() => void refetch()} />

    const teamCode = (teamId: null | string | undefined, fallback: string) =>
        match.teams.find(team => team.id === teamId)?.code ?? fallback

    return (
        <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Link
                    className="w-fit text-xs font-semibold text-white/50 transition-colors hover:text-brand-500"
                    to="/esports">
                    ← All matches
                </Link>
                <EsportsPreferences showSound={match.state === 'inProgress'} />
            </div>

            <EsportsMatchHeader match={match} />

            {match.state !== 'completed' && (
                <EsportsMediaLinks media={match.streams} title="Watch" />
            )}

            <EsportsGameTabs
                games={match.games}
                onSelect={handleSelectGame}
                selectedId={selectedGame?.id ?? null}
            />

            {selectedGame && (
                <EsportsScoreboard game={selectedGame} teams={match.teams} />
            )}

            <EsportsAnnouncementBanner
                announcement={announcement}
                blueCode={teamCode(selectedGame?.blueTeamId, 'Blue')}
                redCode={teamCode(selectedGame?.redTeamId, 'Red')}
            />

            {selectedGame && (
                <EsportsMediaLinks media={selectedGame.vods} title="Replay" />
            )}
        </div>
    )
}

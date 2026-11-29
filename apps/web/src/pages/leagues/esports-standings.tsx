import type {
    EsportsBracketMatch,
    EsportsStandingRow,
    EsportsStandings as Standings,
} from '@prosbase/shared/esports'

import { Link } from 'react-router'

import { EsportsTeamLabel } from '@/features/esports/esports-team-label.tsx'
import { useEsportsPrefs } from '@/features/esports/use-esports-prefs.ts'

interface EsportsBracketRowProps {
    match: EsportsBracketMatch
}

interface EsportsRankingRowProps {
    row: EsportsStandingRow
}

interface EsportsStandingsProps {
    standings: Standings
}

export function EsportsStandings({ standings }: EsportsStandingsProps) {
    const { hideScores } = useEsportsPrefs()

    if (hideScores)
        return (
            <p className="text-sm text-white/50">
                Standings are hidden while scores are hidden.
            </p>
        )
    const stages = standings.stages.filter(stage =>
        stage.sections.some(
            section => section.rankings.length > 0 || section.matches.length > 0
        )
    )
    if (stages.length === 0)
        return (
            <p className="text-sm text-white/50">
                Standings are not published for this tournament yet.
            </p>
        )

    return (
        <div className="flex flex-col gap-6">
            {stages.map(stage => (
                <section
                    className="flex flex-col gap-3"
                    key={stage.slug || stage.name}>
                    <h3 className="px-2 text-xs font-black uppercase tracking-[0.15em] text-white/50">
                        {stage.name}
                    </h3>
                    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                        {stage.sections.map(section => (
                            <div
                                className="overflow-hidden rounded-2xl border border-white/5 bg-pb-graymid"
                                key={section.name}>
                                {section.name !== stage.name && (
                                    <div className="border-b border-white/5 px-4 py-2.5 text-xs font-bold text-white/60">
                                        {section.name}
                                    </div>
                                )}
                                <div className="divide-y divide-white/5">
                                    {section.rankings.length > 0
                                        ? section.rankings.map(row => (
                                              <RankingRow
                                                  key={`${row.ordinal}-${row.team.code}`}
                                                  row={row}
                                              />
                                          ))
                                        : section.matches.map(match => (
                                              <BracketRow
                                                  key={match.id}
                                                  match={match}
                                              />
                                          ))}
                                </div>
                            </div>
                        ))}
                    </div>
                </section>
            ))}
        </div>
    )
}

function BracketRow({ match }: EsportsBracketRowProps) {
    const isDone = match.state === 'completed'
    return (
        <Link
            className="flex flex-col gap-1.5 px-4 py-3 transition-colors hover:bg-white/[0.03]"
            to={`/esports/match/${match.id}`}>
            {match.teams.map((team, index) => (
                <div
                    className="flex items-center justify-between gap-3"
                    key={`${team.code}-${index}`}>
                    <EsportsTeamLabel
                        dimmed={isDone && team.outcome === 'loss'}
                        team={team}
                    />
                    {match.state !== 'unstarted' && (
                        <span className="text-sm font-black tabular-nums">
                            {team.gameWins}
                        </span>
                    )}
                </div>
            ))}
        </Link>
    )
}

function RankingRow({ row }: EsportsRankingRowProps) {
    const label = <EsportsTeamLabel team={row.team} />
    return (
        <div className="grid grid-cols-[2.5rem_minmax(0,1fr)_4rem] items-center gap-3 px-4 py-2.5 text-sm">
            <span className="text-center font-black tabular-nums text-white/50">
                {row.ordinal}
            </span>
            {row.team.prosbaseSlug ? (
                <Link
                    className="min-w-0 transition-colors hover:text-brand-500"
                    to={`/teams/${row.team.prosbaseSlug}`}>
                    {label}
                </Link>
            ) : (
                label
            )}
            <span className="text-right font-bold tabular-nums">
                {row.record ? `${row.record.wins}–${row.record.losses}` : '–'}
            </span>
        </div>
    )
}

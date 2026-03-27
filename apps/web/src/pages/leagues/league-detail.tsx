import { useParams, Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'
import { getTeamLogo } from '@/lib/utils.ts'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { Icon } from '@/components/icons.tsx'

export function LeagueDetailPage() {
    const { slug } = useParams()

    const { data: league, isLoading, isError } = useQuery({
        queryKey: ['league', slug],
        queryFn: () => api.league(slug!),
        enabled: !!slug,
    })

    if (isLoading) return <Loading />
    if (isError || !league || league.error) return <ErrorMessage message="League not found" />

    return (
        <main className="flex flex-col gap-6">
            {/* Header */}
            <div className="grid grid-cols-12 gap-6 items-center text-white w-full bg-pb-graymid rounded-large overflow-hidden p-8">
                <div className="flex flex-col sm:flex-row col-span-12 gap-6 items-center">
                    <div className="w-16 h-16 flex items-center justify-center bg-white/5 rounded-2xl flex-shrink-0">
                        <Icon type="leagues" className="w-8 h-8 text-white/40" />
                    </div>
                    <div className="flex flex-col items-start gap-2">
                        <h1 className="text-2xl font-bold">{league.name}</h1>
                        <div className="flex items-center gap-4 text-sm opacity-70">
                            {league.shortName && <span className="font-semibold">{league.shortName}</span>}
                            {league.regionCode && <span>{league.regionCode}</span>}
                            <span>{league.teams?.length ?? 0} Teams</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Teams */}
            <h2 className="text-lg font-bold">Teams</h2>
            <div className="grid grid-cols-4 gap-3">
                {league.teams?.map((team: any) => (
                    <Link
                        key={team.id}
                        to={`/teams/${team.slug}`}
                        className="flex flex-col items-center justify-center py-6 lg:py-12 gap-3 lg:gap-6 bg-pb-graymid rounded-lg hover:bg-pb-grayhover transition-all"
                    >
                        <div className="text-sm font-bold">{team.name}</div>
                        <div className="w-12 lg:w-36 h-12 lg:h-36">
                            {team.logo && (
                                <img referrerPolicy="no-referrer"
                                    src={getTeamLogo(team.logo)}
                                    alt={`${team.name} Team Logo`}
                                    className="w-full h-full object-center object-contain"
                                />
                            )}
                        </div>
                    </Link>
                ))}
            </div>
        </main>
    )
}

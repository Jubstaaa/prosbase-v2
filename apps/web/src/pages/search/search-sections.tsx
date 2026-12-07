import type {
    SearchChampionResult,
    SearchLeagueResult,
    SearchPlayerResult,
    SearchSummonerResult,
    SearchTeamResult,
} from '@prosbase/shared/api'

import { Link } from 'react-router'

import { Icon } from '@/components/icons/icon.tsx'
import { RoleIcon } from '@/components/icons/role-icon.tsx'
import { getPlayerImage, getTeamLogo } from '@/lib/images.ts'
import { useDdragon } from '@/lib/lol/use-ddragon.ts'

import { summonerHref, summonerSubtitle } from './search-results.ts'

export function ChampionsSection({
    champions,
}: {
    champions: SearchChampionResult[]
}) {
    const ddragon = useDdragon()
    if (champions.length === 0) return null

    return (
        <SearchSection count={champions.length} title="Champions">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {champions.map(champion => (
                    <Link
                        className="flex items-center gap-3 bg-pb-graymid border border-white/5 rounded-xl px-4 py-3 hover:border-brand-500/30 transition-colors"
                        key={champion.id}
                        to={`/champions/${champion.id}`}>
                        <img
                            alt={champion.name}
                            className="w-8 h-8 shrink-0 rounded-lg object-cover"
                            referrerPolicy="no-referrer"
                            src={ddragon.champion(`${champion.id}.png`)}
                        />
                        <div className="min-w-0 flex-1">
                            <p className="text-[13px] font-bold truncate">
                                {champion.name}
                            </p>
                            {champion.title && (
                                <p className="text-3xs text-white/50 truncate">
                                    {champion.title}
                                </p>
                            )}
                        </div>
                    </Link>
                ))}
            </div>
        </SearchSection>
    )
}

export function LeaguesSection({ leagues }: { leagues: SearchLeagueResult[] }) {
    if (leagues.length === 0) return null

    return (
        <SearchSection count={leagues.length} title="Leagues">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {leagues.map(league => (
                    <Link
                        className="flex items-center gap-3 bg-pb-graymid border border-white/5 rounded-xl px-4 py-3 hover:border-brand-500/30 transition-colors"
                        key={league.id}
                        to={`/leagues/${league.slug}`}>
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/5 text-white/25">
                            <Icon className="w-4 h-4" type="leagues" />
                        </span>
                        <div className="min-w-0 flex-1">
                            <p className="text-[13px] font-bold truncate">
                                {league.name}
                            </p>
                            {league.regionCode && (
                                <p className="text-3xs text-white/50">
                                    {league.regionCode}
                                </p>
                            )}
                        </div>
                    </Link>
                ))}
            </div>
        </SearchSection>
    )
}

export function PlayersSection({ players }: { players: SearchPlayerResult[] }) {
    if (players.length === 0) return null

    return (
        <SearchSection count={players.length} title="Players">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {players.map(player => (
                    <Link
                        className="flex bg-pb-graymid rounded-xl overflow-hidden border border-white/5 hover:border-white/10 transition-colors h-[88px]"
                        key={player.id}
                        to={`/player/${player.slug}`}>
                        <img
                            alt={player.rosterName ?? ''}
                            className="object-cover object-top bg-[#151515] w-[88px] h-[88px] flex-shrink-0"
                            referrerPolicy="no-referrer"
                            src={getPlayerImage(player.photo)}
                        />
                        <div className="flex-1 min-w-0 flex flex-col">
                            <div className="flex px-3 py-2.5 items-center gap-2 border-b border-white/5 min-w-0">
                                <span className="text-sm font-bold truncate flex-1 min-w-0">
                                    {player.rosterName}
                                </span>
                                {player.role && (
                                    <RoleIcon
                                        className="h-5 w-5 flex-shrink-0 fill-brand-500"
                                        role={player.role}
                                    />
                                )}
                            </div>
                            <div className="flex px-3 py-2 items-center gap-1.5 min-w-0 flex-1">
                                {player.team ? (
                                    <>
                                        {player.team.logo && (
                                            <img
                                                alt={player.team.name}
                                                className="w-4 h-4 object-contain flex-shrink-0"
                                                referrerPolicy="no-referrer"
                                                src={getTeamLogo(
                                                    player.team.logo
                                                )}
                                            />
                                        )}
                                        <span className="text-xs text-white/60 truncate min-w-0">
                                            {player.team.name}
                                        </span>
                                    </>
                                ) : (
                                    <span className="text-xs text-white/50">
                                        Free Agent
                                    </span>
                                )}
                            </div>
                        </div>
                    </Link>
                ))}
            </div>
        </SearchSection>
    )
}

export function SummonersSection({
    summoners,
}: {
    summoners: SearchSummonerResult[]
}) {
    const ddragon = useDdragon()
    if (summoners.length === 0) return null

    return (
        <SearchSection count={summoners.length} title="Riot IDs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {summoners.map(summoner => (
                    <Link
                        className="flex items-center gap-3 bg-pb-graymid border border-white/5 rounded-xl px-4 py-3 hover:border-brand-500/30 transition-colors"
                        key={summoner.id}
                        to={summonerHref(summoner)}>
                        {summoner.profileIcon ? (
                            <img
                                alt={summoner.gameName}
                                className="w-8 h-8 shrink-0 rounded-lg object-cover"
                                referrerPolicy="no-referrer"
                                src={ddragon.profileIcon(summoner.profileIcon)}
                            />
                        ) : (
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/5 text-white/25">
                                <Icon className="w-4 h-4" type="ghosts" />
                            </span>
                        )}
                        <div className="min-w-0 flex-1">
                            <p className="text-[13px] font-bold truncate">
                                {summoner.gameName}
                                <span className="text-white/50">
                                    #{summoner.tagLine}
                                </span>
                            </p>
                            <p className="text-3xs text-white/50 truncate">
                                {summonerSubtitle(summoner)}
                            </p>
                        </div>
                    </Link>
                ))}
            </div>
        </SearchSection>
    )
}

export function TeamsSection({ teams }: { teams: SearchTeamResult[] }) {
    if (teams.length === 0) return null

    return (
        <SearchSection count={teams.length} title="Teams">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                {teams.map(team => (
                    <Link
                        className="group flex flex-col items-center gap-2.5 bg-pb-graymid border border-white/5 rounded-2xl p-4 hover:border-brand-500/30 hover:-translate-y-0.5 transition-all h-full"
                        key={team.id}
                        to={`/teams/${team.slug}`}>
                        <div className="w-14 h-14 flex items-center justify-center flex-shrink-0">
                            {team.logo ? (
                                <img
                                    alt={team.name}
                                    className="w-14 h-14 object-contain group-hover:scale-110 transition-transform"
                                    referrerPolicy="no-referrer"
                                    src={getTeamLogo(team.logo)}
                                />
                            ) : (
                                <div className="w-14 h-14 rounded-xl bg-white/5 flex items-center justify-center">
                                    <Icon
                                        className="w-7 h-7 text-white/15"
                                        type="teams"
                                    />
                                </div>
                            )}
                        </div>
                        <span className="text-[13px] font-bold text-center truncate w-full leading-tight">
                            {team.name}
                        </span>
                        <div className="flex items-center gap-1 w-full justify-center min-w-0 mt-auto">
                            <span className="text-3xs font-medium text-white/50 truncate">
                                {team.shortName ?? team.regionCode ?? ''}
                            </span>
                        </div>
                    </Link>
                ))}
            </div>
        </SearchSection>
    )
}

function SearchSection({
    children,
    count,
    title,
}: {
    children: React.ReactNode
    count: number
    title: string
}) {
    return (
        <section className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
                <h2 className="text-xs font-black text-white/50 uppercase tracking-[0.2em]">
                    {title}
                </h2>
                <span className="text-2xs font-medium text-white/50">
                    {count}
                </span>
            </div>
            {children}
        </section>
    )
}

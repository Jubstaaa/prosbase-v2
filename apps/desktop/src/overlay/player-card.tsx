import { getChampionImageUrl, getChampionName, getRankColor, formatRank, TEAM_COLORS } from '@prosbase/ui'

interface PlayerCardProps {
    participant: any
    champions: Record<string, any>
    side: 'blue' | 'red'
}

export function PlayerCard({ participant, champions, side }: PlayerCardProps) {
    const champUrl = getChampionImageUrl(participant.championId, champions)
    const champName = getChampionName(participant.championId, champions)
    const player = participant.player
    const summoner = participant.summoner
    const displayName = player?.rosterName || summoner?.gameName || participant.riotId?.split('#')[0] || 'Unknown'
    const tier = summoner?.rank || 'UNRANKED'
    const lp = summoner?.leaguePoints || 0
    const rankColor = getRankColor(tier)
    const teamColor = side === 'blue' ? TEAM_COLORS.blue : TEAM_COLORS.red
    const flagUrl = player?.nationalities?.[0]?.code
        ? `https://flagsapi.com/${player.nationalities[0].code.toUpperCase()}/flat/24.png`
        : null

    return (
        <div
            className="flex items-center gap-2.5 px-3 py-2 rounded-xl border"
            style={{ backgroundColor: `${teamColor}10`, borderColor: `${teamColor}30` }}
        >
            <div className="relative w-10 h-10 rounded-lg overflow-hidden shrink-0 bg-white/5">
                {champUrl && <img src={champUrl} alt={champName} className="w-full h-full object-cover" />}
            </div>
            <div className="flex flex-col min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                    {flagUrl && <img src={flagUrl} alt="" className="w-4 h-3 rounded-[2px]" />}
                    <span className="text-[13px] font-bold text-white truncate">{displayName}</span>
                    {player && <span className="text-[10px] font-medium text-white/30 truncate">{player.role}</span>}
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-[11px] font-semibold" style={{ color: rankColor }}>{formatRank(tier)}</span>
                    {tier !== 'UNRANKED' && <span className="text-[10px] text-white/40 font-medium">{lp} LP</span>}
                </div>
            </div>
            {player?.photo && (
                <div className="w-8 h-8 rounded-full overflow-hidden shrink-0 border border-white/10">
                    <img src={player.photo} alt="" className="w-full h-full object-cover" />
                </div>
            )}
        </div>
    )
}

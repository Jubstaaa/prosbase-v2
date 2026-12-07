import type { DdragonImages } from '@/lib/lol/ddragon.ts'

import { CDN_URL, getPlayerImage } from '@/lib/images.ts'
import { useDdragon } from '@/lib/lol/use-ddragon.ts'

import type { Champions, PlayerCard } from './overlay-types.ts'

export function PlayerRow({
    champions,
    player,
}: {
    champions: Champions
    player: PlayerCard
}) {
    const ddragon = useDdragon()
    const champUrl = championImageUrl(player.championId, champions, ddragon)
    const photo = getPlayerImage(player.photo)
    const flagUrl = player.nationalities[0]
        ? `https://flagsapi.com/${player.nationalities[0].toUpperCase()}/flat/64.png`
        : null
    const rankTier = player.rank?.split(' ')[0]?.toLowerCase() || 'unranked'
    const rankIcon = `${CDN_URL}/mini-ranks/${rankTier}.webp`

    return (
        <div className="w-full flex items-center gap-2 rounded-lg p-0.5 pr-2 bg-[#282828]">
            <div className="flex gap-0.5 items-center shrink-0">
                {champUrl && (
                    <img alt="" className="w-9 h-9 rounded-md" src={champUrl} />
                )}
                <img
                    alt=""
                    className="w-9 h-9 rounded-md bg-[#0e0e0e] object-cover object-top"
                    src={photo}
                />
            </div>
            <div className="w-full flex items-center justify-between">
                <div className="flex flex-col justify-center items-start">
                    <div className="flex gap-1 items-center">
                        {flagUrl && (
                            <img
                                alt=""
                                className="w-4 h-2.5 rounded-[1px] object-cover"
                                src={flagUrl}
                            />
                        )}
                        <span className="text-[#fafafa] text-xs font-bold">
                            {player.rosterName}
                        </span>
                    </div>
                    <span className="text-[#fafafa] text-xs font-semibold opacity-70">
                        {player.gameName}{' '}
                        <span className="font-normal">#{player.tagLine}</span>
                    </span>
                </div>
                <div className="flex items-center gap-1 w-16">
                    <img
                        alt=""
                        className="w-5 h-auto object-contain"
                        src={rankIcon}
                    />
                    <span className="text-[11px] text-[#fafafa] font-semibold">
                        {player.leaguePoints} LP
                    </span>
                </div>
            </div>
        </div>
    )
}

function championImageUrl(
    championId: number,
    champions: Champions,
    ddragon: DdragonImages
): string {
    const champion = Object.values(champions).find(
        entry => Number(entry.key) === championId
    )
    return champion ? ddragon.champion(champion.image.full) : ''
}

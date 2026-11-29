import type { SearchSummonerResult } from '@prosbase/shared/api'

import { formatRank } from '@/lib/format.ts'

export function summonerHref(summoner: SearchSummonerResult) {
    return summoner.player
        ? `/player/${summoner.player.slug}`
        : `/create-profile?ghost_name=${encodeURIComponent(`${summoner.gameName}#${summoner.tagLine}`)}`
}

export function summonerSubtitle(summoner: SearchSummonerResult) {
    if (summoner.previousName)
        return `formerly ${summoner.previousName} · ${summoner.region}`
    return [
        summoner.player?.rosterName,
        summoner.rank ? formatRank(summoner.rank) : null,
        summoner.region,
    ]
        .filter(Boolean)
        .join(' · ')
}

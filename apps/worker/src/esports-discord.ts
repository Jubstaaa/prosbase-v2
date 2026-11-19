import { normalizeSiteUrl, postDiscordWebhook } from '@prosbase/types'
import type { EsportsEvent } from '@prosbase/types'
import { redis } from './redis.ts'

const WEBHOOK_URL = process.env.ESPORTS_DISCORD_WEBHOOK_URL
const SITE_URL = normalizeSiteUrl(process.env.SITE_URL)
const ANNOUNCED_TTL_S = 24 * 60 * 60
const LIVE_COLOR = 0xef4444

function matchTitle(event: EsportsEvent) {
    const [home, away] = event.teams
    return `${home?.name ?? 'TBD'} vs ${away?.name ?? 'TBD'}`
}

// Each match is announced once: the marker is set before posting, so two overlapping polls
// cannot both send it, and a failed post is not retried into a duplicate.
export async function announceLiveMatches(live: EsportsEvent[]) {
    if (!WEBHOOK_URL) return
    for (const event of live) {
        const fresh = await redis.set(`esports:announced:${event.matchId}`, '1', 'EX', ANNOUNCED_TTL_S, 'NX')
        if (fresh !== 'OK') continue

        const url = `${SITE_URL}/esports/match/${event.matchId}`
        await postDiscordWebhook(WEBHOOK_URL, {
            embeds: [
                {
                    title: `🔴 ${matchTitle(event)} is live`,
                    url,
                    color: LIVE_COLOR,
                    description: [event.league.name, event.blockName, `Bo${event.bestOf}`].filter(Boolean).join(' · '),
                    thumbnail: event.teams[0]?.image ? { url: event.teams[0].image } : undefined,
                    footer: { text: 'Live score, lineups and stats on Prosbase' },
                },
            ],
        }).catch((err: unknown) => {
            console.warn(`[Esports:Discord] announcing ${event.matchId} failed: ${err instanceof Error ? err.message : String(err)}`)
        })
    }
}

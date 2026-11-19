import { normalizeSiteUrl, postDiscordWebhook } from '@prosbase/types'
import type { EsportsEvent } from '@prosbase/types'

const ANNOUNCED_TTL_S = 24 * 60 * 60
const LIVE_COLOR = 0xef4444

function matchTitle(event: EsportsEvent) {
    const [home, away] = event.teams
    return `${home?.name ?? 'TBD'} vs ${away?.name ?? 'TBD'}`
}

export interface AnnouncedMarkers {
    set(key: string, value: string, mode: 'EX', seconds: number, condition: 'NX'): Promise<'OK' | null>
}

export interface DiscordAnnounceDeps {
    webhookUrl: string | undefined
    siteUrl: string
    fetch: (url: string, init: RequestInit) => Promise<Response>
}

const defaultDeps: DiscordAnnounceDeps = {
    webhookUrl: process.env.ESPORTS_DISCORD_WEBHOOK_URL,
    siteUrl: normalizeSiteUrl(process.env.SITE_URL),
    fetch: (url, init) => fetch(url, init),
}

// Each match is announced once: the marker is set before posting, so two overlapping polls
// cannot both send it, and a failed post is not retried into a duplicate.
export async function announceLiveMatches(markers: AnnouncedMarkers, live: EsportsEvent[], overrides: Partial<DiscordAnnounceDeps> = {}) {
    const { webhookUrl, siteUrl, fetch } = { ...defaultDeps, ...overrides }
    if (!webhookUrl) return
    for (const event of live) {
        const fresh = await markers.set(`esports:announced:${event.matchId}`, '1', 'EX', ANNOUNCED_TTL_S, 'NX')
        if (fresh !== 'OK') continue

        const url = `${siteUrl}/esports/match/${event.matchId}`
        await postDiscordWebhook(
            webhookUrl,
            {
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
            },
            fetch,
        ).catch((err: unknown) => {
            console.warn(`[Esports:Discord] announcing ${event.matchId} failed: ${err instanceof Error ? err.message : String(err)}`)
        })
    }
}

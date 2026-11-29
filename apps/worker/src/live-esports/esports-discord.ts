import type { EsportsEvent } from '@prosbase/shared/esports'

import { postDiscordWebhook } from '@prosbase/shared/discord'

import { env } from '../runtime/env.ts'
import { createLogger } from '../runtime/logger.ts'

const log = createLogger('esports-discord')

const ANNOUNCED_TTL_S = 24 * 60 * 60
const LIVE_COLOR = 0xef4444

export interface AnnouncedMarkers {
    set(
        key: string,
        value: string,
        mode: 'EX',
        seconds: number,
        condition: 'NX'
    ): Promise<'OK' | null>
}

export interface DiscordAnnounceDeps {
    fetch: (url: string, init: RequestInit) => Promise<Response>
    siteUrl: string
    webhookUrl: string | undefined
}

function matchTitle(event: EsportsEvent) {
    const [home, away] = event.teams
    return `${home?.name ?? 'TBD'} vs ${away?.name ?? 'TBD'}`
}

const defaultDeps: DiscordAnnounceDeps = {
    fetch: (url, init) => fetch(url, init),
    siteUrl: env.SITE_URL,
    webhookUrl: env.ESPORTS_DISCORD_WEBHOOK_URL,
}

export async function announceLiveMatches(
    markers: AnnouncedMarkers,
    live: EsportsEvent[],
    overrides: Partial<DiscordAnnounceDeps> = {}
) {
    const { fetch, siteUrl, webhookUrl } = { ...defaultDeps, ...overrides }
    if (!webhookUrl) return
    for (const event of live) {
        const fresh = await markers.set(
            `esports:announced:${event.matchId}`,
            '1',
            'EX',
            ANNOUNCED_TTL_S,
            'NX'
        )
        if (fresh !== 'OK') continue

        const url = `${siteUrl}/esports/match/${event.matchId}`
        await postDiscordWebhook(
            webhookUrl,
            {
                embeds: [
                    {
                        color: LIVE_COLOR,
                        description: [
                            event.league.name,
                            event.blockName,
                            `Bo${event.bestOf}`,
                        ]
                            .filter(Boolean)
                            .join(' · '),
                        footer: {
                            text: 'Live score, lineups and stats on Prosbase',
                        },
                        thumbnail: event.teams[0]?.image
                            ? { url: event.teams[0].image }
                            : undefined,
                        title: `🔴 ${matchTitle(event)} is live`,
                        url,
                    },
                ],
            },
            fetch
        ).catch((err: unknown) => {
            log.warn(
                { err, matchId: event.matchId },
                `Announcing ${event.matchId} failed: ${err instanceof Error ? err.message : String(err)}`
            )
        })
    }
}

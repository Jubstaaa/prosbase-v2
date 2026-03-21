import { Worker } from 'bullmq'
import { db, streams, socialMediaLinks } from '@prosbase/db'
import { eq } from 'drizzle-orm'
import { redis } from '../redis.ts'

const TWITCH_CLIENT_ID = process.env.TWITCH_CLIENT_ID!
const TWITCH_OAUTH_TOKEN = process.env.TWITCH_OAUTH_TOKEN!

async function getTwitchStreams(usernames: string[]): Promise<Map<string, { isLive: boolean; viewers: number }>> {
    const result = new Map<string, { isLive: boolean; viewers: number }>()

    if (usernames.length === 0) return result

    const params = usernames.map((u) => `user_login=${u}`).join('&')
    const response = await fetch(
        `https://api.twitch.tv/helix/streams?${params}`,
        {
            headers: {
                'Client-ID': TWITCH_CLIENT_ID,
                Authorization: `Bearer ${TWITCH_OAUTH_TOKEN}`,
            },
        },
    )

    if (!response.ok) return result

    const data = await response.json() as { data: Array<{ user_login: string; viewer_count: number }> }

    for (const stream of data.data) {
        result.set(stream.user_login.toLowerCase(), {
            isLive: true,
            viewers: stream.viewer_count,
        })
    }

    return result
}

export const streamStatusWorker = new Worker(
    'stream-status',
    async () => {
        console.log('[StreamStatus] Checking stream statuses')

        const twitchLinks = await db
            .select({
                playerId: socialMediaLinks.playerId,
                link: socialMediaLinks.link,
            })
            .from(socialMediaLinks)
            .where(eq(socialMediaLinks.platform, 'twitch'))

        if (twitchLinks.length === 0) return

        const usernameMap = new Map<string, number>()
        for (const link of twitchLinks) {
            const username = link.link.replace(/https?:\/\/(www\.)?twitch\.tv\//i, '').replace(/\/$/, '').toLowerCase()
            if (username) {
                usernameMap.set(username, link.playerId)
            }
        }

        const BATCH_SIZE = 100
        const usernames = Array.from(usernameMap.keys())

        for (let i = 0; i < usernames.length; i += BATCH_SIZE) {
            const batch = usernames.slice(i, i + BATCH_SIZE)
            const liveStreams = await getTwitchStreams(batch)

            for (const username of batch) {
                const playerId = usernameMap.get(username)!
                const status = liveStreams.get(username)

                await db
                    .insert(streams)
                    .values({
                        playerId,
                        isOnline: status?.isLive ?? false,
                        username,
                        viewerCount: status?.viewers ?? 0,
                    })
                    .onConflictDoUpdate({
                        target: streams.playerId,
                        set: {
                            isOnline: status?.isLive ?? false,
                            viewerCount: status?.viewers ?? 0,
                        },
                    })
            }
        }

        console.log(`[StreamStatus] Checked ${usernames.length} streams`)
    },
    { connection: redis, concurrency: 1 },
)

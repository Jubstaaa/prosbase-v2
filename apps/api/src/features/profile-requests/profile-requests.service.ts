import type { ProfileRequestStatus } from '@prosbase/db'

import { db, profileRequests } from '@prosbase/db'
import { postDiscordWebhook } from '@prosbase/shared/discord'
import { desc, eq, sql } from 'drizzle-orm'

import { env } from '../../env.ts'
import { NotFoundError } from '../../lib/errors.ts'
import { createLogger } from '../../logger.ts'

const log = createLogger('profile-requests')

type ProfileRequest = typeof profileRequests.$inferSelect

const REQUEST_COLOR = 0x3b82f6

export async function createProfileRequest(
    input: typeof profileRequests.$inferInsert
) {
    const [created] = await db.insert(profileRequests).values(input).returning()
    if (!created) throw new Error('Failed to save profile request')
    await announceProfileRequest(created)
    return created
}

export async function listProfileRequests({
    limit,
    offset,
    status,
}: {
    limit: number
    offset: number
    status?: ProfileRequestStatus | undefined
}) {
    const whereClause = status ? eq(profileRequests.status, status) : undefined

    const [rows, [countRow]] = await Promise.all([
        db
            .select()
            .from(profileRequests)
            .where(whereClause)
            .orderBy(desc(profileRequests.createdAt))
            .limit(limit)
            .offset(offset),
        db
            .select({ total: sql<string>`count(*)` })
            .from(profileRequests)
            .where(whereClause),
    ])

    return { rows, total: Number(countRow?.total ?? 0) }
}

export async function updateProfileRequestStatus(
    id: number,
    status: ProfileRequestStatus
) {
    const [updated] = await db
        .update(profileRequests)
        .set({ status })
        .where(eq(profileRequests.id, id))
        .returning()

    if (!updated) throw new NotFoundError('Profile request not found')
    return updated
}

async function announceProfileRequest(request: ProfileRequest) {
    const { PROFILE_DISCORD_WEBHOOK_URL: webhookUrl, SITE_URL: siteUrl } = env
    if (!webhookUrl) return
    const fields = [
        { name: 'Ghost account', value: request.ghostName },
        { name: 'Role', value: request.role },
        { name: 'Discord', value: request.discord },
        { name: 'Social links', value: request.socialLinks },
        { name: 'Note', value: request.note },
    ]
        .filter((field): field is { name: string; value: string } =>
            Boolean(field.value)
        )
        .map(field => ({
            ...field,
            inline: field.name === 'Role',
            value: field.value.slice(0, 1024),
        }))

    await postDiscordWebhook(webhookUrl, {
        embeds: [
            {
                color: REQUEST_COLOR,
                fields,
                timestamp: request.createdAt.toISOString(),
                title: `New profile request: ${request.rosterName}`,
                url: `${siteUrl}/dashboard/profile-requests`,
            },
        ],
    }).catch((err: unknown) => {
        log.warn(
            { err, requestId: request.id },
            `Discord announcement for ${request.id} failed`
        )
    })
}

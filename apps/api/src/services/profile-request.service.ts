import { db } from '@prosbase/db'
import { profileRequests } from '@prosbase/db/schema'

type ProfileRequest = typeof profileRequests.$inferSelect

const WEBHOOK_URL = process.env.PROFILE_DISCORD_WEBHOOK_URL
const SITE_URL = (process.env.SITE_URL || 'https://prosbase.com').replace(/\/+$/, '')
const REQUEST_COLOR = 0x3b82f6

export async function createProfileRequest(input: typeof profileRequests.$inferInsert) {
    const [created] = await db.insert(profileRequests).values(input).returning()
    if (!created) throw new Error('Failed to save profile request')
    await announceProfileRequest(created)
    return created
}

async function announceProfileRequest(request: ProfileRequest) {
    if (!WEBHOOK_URL) return
    const fields = [
        { name: 'Ghost account', value: request.ghostName },
        { name: 'Role', value: request.role },
        { name: 'Discord', value: request.discord },
        { name: 'Social links', value: request.socialLinks },
        { name: 'Note', value: request.note },
    ]
        .filter((field): field is { name: string; value: string } => Boolean(field.value))
        .map((field) => ({ ...field, value: field.value.slice(0, 1024), inline: field.name === 'Role' }))

    const res = await fetch(WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
            allowed_mentions: { parse: [] },
            embeds: [{
                title: `New profile request: ${request.rosterName}`,
                url: `${SITE_URL}/dashboard/profile-requests`,
                color: REQUEST_COLOR,
                fields,
                timestamp: request.createdAt.toISOString(),
            }],
        }),
    }).catch((err: unknown) => err)
    if (!(res instanceof Response) || !res.ok) {
        console.warn(`[ProfileRequests:Discord] announcing ${request.id} failed: ${res instanceof Response ? res.status : String(res)}`)
    }
}

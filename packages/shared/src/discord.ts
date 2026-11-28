const WEBHOOK_TIMEOUT_MS = 8000

export interface DiscordWebhookMessage {
    content?: string
    embeds?: Record<string, unknown>[]
}

export async function postDiscordWebhook(
    webhookUrl: string,
    message: DiscordWebhookMessage,
    fetchImpl: (url: string, init: RequestInit) => Promise<Response> = fetch
): Promise<void> {
    let res: Response
    try {
        res = await fetchImpl(webhookUrl, {
            body: JSON.stringify({
                ...message,
                allowed_mentions: { parse: [] },
            }),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
            signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
        })
    } catch (error) {
        const { code, message: reason } = error as {
            code?: string
            message?: string
        }
        throw Object.assign(
            new Error(
                `Discord webhook request failed: ${reason ?? 'unknown error'}`
            ),
            code ? { code } : {}
        )
    }
    if (!res.ok)
        throw new Error(`Discord webhook responded with status ${res.status}`)
}

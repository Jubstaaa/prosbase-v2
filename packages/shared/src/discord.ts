const WEBHOOK_TIMEOUT_MS = 8000

export interface DiscordWebhookMessage {
    content?: string
    embeds?: Record<string, unknown>[]
}

// Embeds carry user-submitted and third-party text (profile requests, team names), so
// mention parsing is always switched off: "@everyone" in a field must stay plain text.
export async function postDiscordWebhook(
    webhookUrl: string,
    message: DiscordWebhookMessage,
    fetchImpl: (url: string, init: RequestInit) => Promise<Response> = fetch,
): Promise<void> {
    let res: Response
    try {
        res = await fetchImpl(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
            body: JSON.stringify({ ...message, allowed_mentions: { parse: [] } }),
        })
    } catch (error) {
        // The webhook URL is the credential. Bun's network errors carry it in `path`, and loggers
        // serialise every field, so only the message and code travel on.
        const { message: reason, code } = error as { message?: string; code?: string }
        throw Object.assign(new Error(`Discord webhook request failed: ${reason ?? 'unknown error'}`), code ? { code } : {})
    }
    if (!res.ok) throw new Error(`Discord webhook responded with status ${res.status}`)
}

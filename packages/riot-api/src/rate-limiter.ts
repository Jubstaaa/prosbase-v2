interface RateLimitConfig {
    maxRetries: number
    retryDelay: number
}

const DEFAULT_CONFIG: RateLimitConfig = {
    maxRetries: 5,
    retryDelay: 10_000,
}

export async function fetchWithRateLimit(
    url: string,
    apiKey: string,
    config: RateLimitConfig = DEFAULT_CONFIG,
): Promise<Response> {
    for (let attempt = 0; attempt <= config.maxRetries; attempt++) {
        const response = await fetch(url, {
            headers: { 'X-Riot-Token': apiKey },
        })

        if (response.status === 429) {
            const retryAfter = response.headers.get('Retry-After')
            const delay = retryAfter
                ? parseInt(retryAfter) * 1000
                : config.retryDelay
            await new Promise((resolve) => setTimeout(resolve, delay))
            continue
        }

        return response
    }

    throw new Error(`Rate limit exceeded after ${config.maxRetries} retries: ${url}`)
}

import { afterEach, describe, expect, test } from 'bun:test'

import { postDiscordWebhook } from './discord.ts'

const realFetch = globalThis.fetch

function captureRequests(respond: () => Response) {
    const requests: {
        body: unknown
        method: string | undefined
        url: string
    }[] = []
    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : input.toString()
        const body: unknown =
            typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body
        requests.push({ body, method: init?.method, url })
        return Promise.resolve(respond())
    }) as typeof fetch
    return requests
}

afterEach(() => {
    globalThis.fetch = realFetch
})

describe('postDiscordWebhook', () => {
    test('posts the message with mention parsing switched off', async () => {
        const requests = captureRequests(
            () => new Response(null, { status: 204 })
        )

        await postDiscordWebhook('https://discord.test/webhook', {
            embeds: [{ title: '@everyone Faker is live' }],
        })

        expect(requests).toHaveLength(1)
        expect(requests[0]?.url).toBe('https://discord.test/webhook')
        expect(requests[0]?.method).toBe('POST')
        expect(requests[0]?.body).toEqual({
            allowed_mentions: { parse: [] },
            embeds: [{ title: '@everyone Faker is live' }],
        })
    })

    test('a caller cannot switch mention parsing back on', async () => {
        const requests = captureRequests(
            () => new Response(null, { status: 204 })
        )
        const message = {
            allowed_mentions: { parse: ['everyone'] },
            content: 'hi',
        }

        await postDiscordWebhook('https://discord.test/webhook', message)

        expect(requests[0]?.body).toHaveProperty('allowed_mentions', {
            parse: [],
        })
    })

    test('throws on an error response without leaking the webhook url', async () => {
        captureRequests(() =>
            Response.json({ message: 'Unknown Webhook' }, { status: 404 })
        )

        const error = await postDiscordWebhook(
            'https://discord.test/webhook/secret-token',
            { content: 'hi' }
        ).catch((err: unknown) => err)

        expect(error).toBeInstanceOf(Error)
        expect((error as Error).message).toContain('404')
        expect((error as Error).message).not.toContain('secret-token')
    })

    test('rethrows a network failure without the webhook url anywhere on the error', async () => {
        const failing = (url: string) =>
            Promise.reject(
                Object.assign(
                    new Error(
                        'Unable to connect. Is the computer able to access the url?'
                    ),
                    {
                        code: 'ConnectionRefused',
                        path: url,
                    }
                )
            )

        const error = await postDiscordWebhook(
            'https://discord.test/webhook/secret-token',
            { content: 'hi' },
            failing
        ).catch((err: unknown) => err)

        expect(error).toBeInstanceOf(Error)
        expect((error as { code?: string }).code).toBe('ConnectionRefused')
        expect(
            JSON.stringify({
                ...(error as object),
                message: (error as Error).message,
                stack: (error as Error).stack,
            })
        ).not.toContain('secret-token')
    })
})

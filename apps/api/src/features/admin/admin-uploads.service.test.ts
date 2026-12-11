import { type PutObjectCommandInput, S3Client } from '@aws-sdk/client-s3'
import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { env } from '@/env.ts'
import { app } from '@/index.ts'
import { InternalError } from '@/lib/errors.ts'
import { createLogger } from '@/logger.ts'
import { createAdminToken } from '@/middleware/auth.ts'

import {
    requireImageStorage,
    uploadPlayerImage,
} from './admin-uploads.service.ts'
import { PLAYER_IMAGE_PATH } from './routes/uploads.routes.ts'

const STORAGE = {
    DO_SPACES_BUCKET: 'prosbase-test',
    DO_SPACES_ENDPOINT: 'https://fra1.digitaloceanspaces.com',
    DO_SPACES_KEY: 'key',
    DO_SPACES_PUBLIC_URL: 'https://cdn.example.com/',
    DO_SPACES_REGION: 'fra1',
    DO_SPACES_SECRET: 'secret',
} as const

const NOW = new Date('2026-11-20T12:00:00Z')
const errorLog = createLogger('api-error')

let sent: PutObjectCommandInput[]

const originalStorage = Object.fromEntries(
    Object.keys(STORAGE).map(key => [key, env[key as keyof typeof STORAGE]])
) as Partial<typeof STORAGE>

function configureStorage(config: {
    [K in keyof typeof STORAGE]?: (typeof STORAGE)[K] | undefined
}) {
    for (const key of Object.keys(STORAGE) as (keyof typeof STORAGE)[])
        env[key] = config[key]
}

beforeEach(() => {
    configureStorage(STORAGE)
    sent = []
    // eslint-disable-next-line @typescript-eslint/no-misused-promises -- send() also has a callback overload that returns void; the stub implements the promise form the service uses.
    vi.spyOn(S3Client.prototype, 'send').mockImplementation(command => {
        sent.push(command.input as PutObjectCommandInput)
        return Promise.resolve({})
    })
    vi.setSystemTime(NOW)
})

afterEach(() => {
    configureStorage(originalStorage)
    vi.useRealTimers()
    vi.restoreAllMocks()
})

function form(file: File) {
    const data = new FormData()
    data.append('file', file)
    return data
}

async function png(width = 4, height = 3) {
    return sharp({ create: { background: 'red', channels: 3, height, width } })
        .png()
        .toBuffer()
}

async function postImage(
    body: FormData | string,
    headers: Record<string, string> = {}
) {
    return app.request(`/api/admin${PLAYER_IMAGE_PATH}`, {
        body,
        headers: {
            ...headers,
            Authorization: `Bearer ${await createAdminToken()}`,
        },
        method: 'POST',
    })
}

describe('uploadPlayerImage', () => {
    test('stores a public, long-cached WebP under a slug of the file name and returns its URL', async () => {
        const url = await uploadPlayerImage(
            new File([await png()], 'Faker Photo.PNG', { type: 'image/png' })
        )

        const key = `players/${NOW.getTime()}-faker-photo.webp`
        expect(url).toBe(`https://cdn.example.com/${key}`)
        expect(sent).toHaveLength(1)
        expect(sent[0]!).toMatchObject({
            ACL: 'public-read',
            Bucket: 'prosbase-test',
            CacheControl: 'public, max-age=31536000, immutable',
            ContentType: 'image/webp',
            Key: key,
        })
        expect((await sharp(sent[0]!.Body as Buffer).metadata()).format).toBe(
            'webp'
        )
    })

    test('names the object "player" when the file name has nothing a slug can keep', async () => {
        await uploadPlayerImage(
            new File([await png()], '!!!.jpg', { type: 'image/jpeg' })
        )
        await uploadPlayerImage(
            new File([await png()], '', { type: 'image/png' })
        )

        expect(sent.map(command => command.Key)).toEqual([
            `players/${NOW.getTime()}-player.webp`,
            `players/${NOW.getTime()}-player.webp`,
        ])
    })

    test('shrinks a large image to fit 1200 pixels, keeping its proportions', async () => {
        await uploadPlayerImage(
            new File([await png(2400, 1200)], 'wide.png', { type: 'image/png' })
        )

        const stored = await sharp(sent[0]!.Body as Buffer).metadata()
        expect([stored.width, stored.height]).toEqual([1200, 600])
    })

    test('rejects a file that is not an image sharp can read, storing nothing', async () => {
        await expect(
            uploadPlayerImage(
                new File(['not an image'], 'a.png', { type: 'image/png' })
            )
        ).rejects.toThrow()

        expect(sent).toEqual([])
    })

    test('refuses when storage is not configured', async () => {
        configureStorage({ ...STORAGE, DO_SPACES_PUBLIC_URL: undefined })

        expect(() => requireImageStorage()).toThrow(InternalError)
        await expect(
            uploadPlayerImage(new File([await png()], 'a.png'))
        ).rejects.toThrow('Object storage is not configured')
        expect(sent).toEqual([])
    })
})

describe(`POST /api/admin${PLAYER_IMAGE_PATH}`, () => {
    test('answers 201 with the stored URL', async () => {
        const response = await postImage(
            form(new File([await png()], 'faker.png', { type: 'image/png' }))
        )

        expect(response.status).toBe(201)
        expect(await response.json()).toEqual({
            url: `https://cdn.example.com/players/${NOW.getTime()}-faker.webp`,
        })
    })

    test('says storage is not configured before reading the upload', async () => {
        configureStorage({})

        const response = await postImage(
            form(new File(['x'], 'notes.txt', { type: 'text/plain' }))
        )

        expect(response.status).toBe(500)
        expect(await response.json()).toEqual({
            error: 'Object storage is not configured',
        })
    })

    test('refuses a missing file and a file that is not an image', async () => {
        const missing = await postImage(new FormData())
        const text = await postImage(
            form(new File(['x'], 'notes.txt', { type: 'text/plain' }))
        )

        expect([missing.status, await missing.json()]).toEqual([
            400,
            { error: 'file is required' },
        ])
        expect([text.status, await text.json()]).toEqual([
            400,
            { error: 'file must be an image' },
        ])
        expect(sent).toEqual([])
    })

    test('answers 413 for an image over 10 MB', async () => {
        const response = await postImage(
            form(
                new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'big.png', {
                    type: 'image/png',
                })
            )
        )

        expect(response.status).toBe(413)
        expect(await response.json()).toEqual({ error: 'Image is too large' })
        expect(sent).toEqual([])
    })

    test('hides a storage failure behind a generic 500 and logs it', async () => {
        const logged = vi.spyOn(errorLog, 'error')
        vi.spyOn(S3Client.prototype, 'send').mockRejectedValue(
            new Error('AccessDenied')
        )

        const response = await postImage(
            form(new File([await png()], 'faker.png', { type: 'image/png' }))
        )

        expect([response.status, await response.json()]).toEqual([
            500,
            { error: 'Internal server error' },
        ])
        expect(logged).toHaveBeenCalled()
    })
})

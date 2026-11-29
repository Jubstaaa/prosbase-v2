import type sharpFactory from 'sharp'

import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { slugify } from '@prosbase/shared/slug'
import { extname } from 'node:path'

import { env } from '../../env.ts'
import { InternalError, UnavailableError } from '../../lib/errors.ts'
import { createLogger } from '../../logger.ts'

const log = createLogger('uploads')

function storageConfig() {
    const {
        DO_SPACES_BUCKET: bucket,
        DO_SPACES_ENDPOINT: endpoint,
        DO_SPACES_PUBLIC_URL: publicUrl,
        DO_SPACES_REGION: region,
    } = env
    const { DO_SPACES_KEY: accessKeyId, DO_SPACES_SECRET: secretAccessKey } =
        env
    if (
        !bucket ||
        !region ||
        !endpoint ||
        !publicUrl ||
        !accessKeyId ||
        !secretAccessKey
    )
        throw storageNotConfigured()
    return {
        bucket,
        credentials: { accessKeyId, secretAccessKey },
        endpoint,
        publicUrl,
        region,
    }
}

let sharpModulePromise: null | Promise<null | typeof sharpFactory> = null

export function requireImageStorage() {
    storageConfig()
}

export async function uploadPlayerImage(file: File): Promise<string> {
    const { bucket, credentials, endpoint, publicUrl, region } = storageConfig()

    const sharp = await getSharpModule()

    if (!sharp)
        throw new UnavailableError('Image processing is unavailable', {
            log: false,
        })

    const extensionFromName = extname(file.name || '').toLowerCase()
    const fileNameBase = extensionFromName
        ? file.name.slice(0, -extensionFromName.length)
        : file.name || 'player'
    const sanitizedBaseName = slugify(fileNameBase) || 'player'
    const bodyBuffer = await sharp(Buffer.from(await file.arrayBuffer()))
        .rotate()
        .resize({
            fit: 'inside',
            height: 1200,
            width: 1200,
            withoutEnlargement: true,
        })
        .webp({
            effort: 5,
            quality: 82,
        })
        .toBuffer()
    const fileName = `players/${Date.now()}-${sanitizedBaseName}.webp`

    const client = new S3Client({
        credentials,
        endpoint,
        forcePathStyle: false,
        region,
    })
    await client.send(
        new PutObjectCommand({
            ACL: 'public-read',
            Body: bodyBuffer,
            Bucket: bucket,
            CacheControl: 'public, max-age=31536000, immutable',
            ContentType: 'image/webp',
            Key: fileName,
        })
    )

    return `${publicUrl.replace(/\/$/, '')}/${fileName}`
}

async function getSharpModule() {
    sharpModulePromise ??= import('sharp')
        .then(module => module.default)
        .catch((error: unknown) => {
            log.error(
                { err: error },
                'sharp could not be loaded, image uploads are unavailable'
            )
            return null
        })

    return sharpModulePromise
}

function storageNotConfigured() {
    return new InternalError('Object storage is not configured', { log: false })
}

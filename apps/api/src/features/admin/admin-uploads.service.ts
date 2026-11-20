import { extname } from 'node:path'
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'
import { slugify } from '@prosbase/shared'
import { env } from '../../env.ts'
import { createLogger } from '../../logger.ts'
import { InternalError, UnavailableError } from '../../lib/errors.ts'

const log = createLogger('uploads')

// Read when used rather than at import: uploads are rare admin actions, so building the client
// per upload costs nothing, and a test can switch storage on and off.
function storageConfig() {
    const { DO_SPACES_BUCKET: bucket, DO_SPACES_REGION: region, DO_SPACES_ENDPOINT: endpoint, DO_SPACES_PUBLIC_URL: publicUrl } = env
    const { DO_SPACES_KEY: accessKeyId, DO_SPACES_SECRET: secretAccessKey } = env
    if (!bucket || !region || !endpoint || !publicUrl || !accessKeyId || !secretAccessKey) throw storageNotConfigured()
    return { bucket, region, endpoint, publicUrl, credentials: { accessKeyId, secretAccessKey } }
}

let sharpModulePromise: Promise<(typeof import('sharp'))['default'] | null> | null = null

async function getSharpModule() {
    if (!sharpModulePromise) {
        sharpModulePromise = import('sharp')
            .then((module) => module.default)
            .catch((error) => {
                log.error({ err: error }, 'sharp could not be loaded, image uploads are unavailable')
                return null
            })
    }

    return sharpModulePromise
}

function storageNotConfigured() {
    return new InternalError('Object storage is not configured', { log: false })
}

// Checked before the upload is read, so a server without storage says so whatever was sent.
export function requireImageStorage() {
    storageConfig()
}

// Refused when sharp is missing: without it the upload would be stored as sent, under the
// client's own extension and content type, on a public bucket.
export async function uploadPlayerImage(file: File): Promise<string> {
    const { bucket, region, endpoint, publicUrl, credentials } = storageConfig()

    const sharp = await getSharpModule()
    // getSharpModule logged why when sharp failed to load.
    if (!sharp) throw new UnavailableError('Image processing is unavailable', { log: false })

    const extensionFromName = extname(file.name || '').toLowerCase()
    const fileNameBase = extensionFromName ? file.name.slice(0, -extensionFromName.length) : file.name || 'player'
    const sanitizedBaseName = slugify(fileNameBase) || 'player'
    const bodyBuffer = await sharp(Buffer.from(await file.arrayBuffer()))
        .rotate()
        .resize({
            width: 1200,
            height: 1200,
            fit: 'inside',
            withoutEnlargement: true,
        })
        .webp({
            quality: 82,
            effort: 5,
        })
        .toBuffer()
    const fileName = `players/${Date.now()}-${sanitizedBaseName}.webp`

    const client = new S3Client({ region, endpoint, forcePathStyle: false, credentials })
    await client.send(
        new PutObjectCommand({
            Bucket: bucket,
            Key: fileName,
            Body: bodyBuffer,
            ACL: 'public-read',
            ContentType: 'image/webp',
            CacheControl: 'public, max-age=31536000, immutable',
        }),
    )

    return `${publicUrl.replace(/\/$/, '')}/${fileName}`
}

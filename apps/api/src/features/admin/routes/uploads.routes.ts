import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'

import { ValidationError } from '../../../lib/errors.ts'
import { adminAuth } from '../../../middleware/auth.ts'
import {
    requireImageStorage,
    uploadPlayerImage,
} from '../admin-uploads.service.ts'

export const PLAYER_IMAGE_PATH = '/player-images'

const MAX_IMAGE_BYTES = 10 * 1024 * 1024

export const uploadsRoutes = new Hono().post(
    PLAYER_IMAGE_PATH,
    adminAuth,
    bodyLimit({
        maxSize: MAX_IMAGE_BYTES,
        onError: c => c.json({ error: 'Image is too large' }, 413),
    }),
    async c => {
        requireImageStorage()

        const { file } = await c.req.parseBody()
        if (!(file instanceof File))
            throw new ValidationError('file is required')
        if (!file.type.startsWith('image/'))
            throw new ValidationError('file must be an image')

        return c.json({ url: await uploadPlayerImage(file) }, 201)
    }
)

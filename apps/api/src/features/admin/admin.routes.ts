import { Hono } from 'hono'

import { loginRoutes } from './routes/login.routes.ts'
import { pentakillsRoutes } from './routes/pentakills.routes.ts'
import { playersRoutes } from './routes/players.routes.ts'
import { profileRequestsRoutes } from './routes/profile-requests.routes.ts'
import { seasonsRoutes } from './routes/seasons.routes.ts'
import { summonersRoutes } from './routes/summoners.routes.ts'
import { uploadsRoutes } from './routes/uploads.routes.ts'

export const adminRoutes = new Hono()

    .use('*', async (c, next) => {
        await next()
        c.header(
            'Cache-Control',
            'no-store, no-cache, must-revalidate, private'
        )
        c.header('Pragma', 'no-cache')
    })
    .route('/', loginRoutes)
    .route('/', summonersRoutes)
    .route('/', playersRoutes)
    .route('/', uploadsRoutes)
    .route('/', pentakillsRoutes)
    .route('/', seasonsRoutes)
    .route('/', profileRequestsRoutes)

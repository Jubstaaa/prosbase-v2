import { initErrorReporting } from '@prosbase/shared/error-reporting'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { except } from 'hono/combine'
import { cors } from 'hono/cors'

import { env } from './env.ts'
import { adminRoutes } from './features/admin/admin.routes.ts'
import { PLAYER_IMAGE_PATH } from './features/admin/routes/uploads.routes.ts'
import { championStatsRoutes } from './features/champion-stats/champion-stats.routes.ts'
import { esportsRoutes } from './features/esports/esports.routes.ts'
import { gameDataRoutes } from './features/game-data/game-data.routes.ts'
import { ghostsRoutes } from './features/ghosts/ghosts.routes.ts'
import { leaderboardRoutes } from './features/leaderboard/leaderboard.routes.ts'
import { liveGameRoutes } from './features/live-game/live-game.routes.ts'
import { metaRoutes } from './features/meta/meta.routes.ts'
import { overlayRoutes } from './features/overlay/overlay.routes.ts'
import { pentakillsRoutes } from './features/pentakills/pentakills.routes.ts'
import { playersRoutes } from './features/players/players.routes.ts'
import { probuildsRoutes } from './features/probuilds/probuilds.routes.ts'
import { profileRequestsRoutes } from './features/profile-requests/profile-requests.routes.ts'
import { searchRoutes } from './features/search/search.routes.ts'
import { sitemapRoutes } from './features/sitemap/sitemap.routes.ts'
import { streamsRoutes } from './features/streams/streams.routes.ts'
import { errorHandler } from './middleware/error.ts'
import { requestLog } from './middleware/request-log.ts'

initErrorReporting('api', env.GLITCHTIP_DSN)

export const app = new Hono()
const allowedOrigins = [...env.CORS_ORIGIN]
allowedOrigins.push('tauri://localhost')
if (env.NODE_ENV !== 'production') allowedOrigins.push('http://localhost:3003')

const jsonBodyLimit = bodyLimit({
    maxSize: 100 * 1024,
    onError: c => c.json({ error: 'Payload too large' }, 413),
})

app.use('*', requestLog())

app.use('*', async (c, next) => {
    await next()
    if (c.res.headers.get('Cache-Control')?.includes('public')) {
        c.res.headers.delete('Vary')
        c.res.headers.append('Vary', 'Accept-Encoding')
    }
})
app.use(
    '*',
    cors({
        credentials: true,
        origin: allowedOrigins,
    })
)
app.use(
    '*',
    except(c => c.req.path === `/api/admin${PLAYER_IMAGE_PATH}`, jsonBodyLimit)
)
app.onError(errorHandler)

const api = new Hono()
    .get('/health', c => c.json({ status: 'ok' }))
    .route('/leaderboard', leaderboardRoutes)
    .route('/players', playersRoutes)
    .route('/streams', streamsRoutes)
    .route('/pentakills', pentakillsRoutes)
    .route('/search', searchRoutes)
    .route('/', gameDataRoutes)
    .route('/probuilds', probuildsRoutes)
    .route('/live', liveGameRoutes)
    .route('/ghosts', ghostsRoutes)
    .route('/champion-stats', championStatsRoutes)
    .route('/admin', adminRoutes)
    .route('/overlay', overlayRoutes)
    .route('/meta', metaRoutes)
    .route('/esports', esportsRoutes)
    .route('/profile-requests', profileRequestsRoutes)
    .route('/', sitemapRoutes)

export type AppType = typeof api

app.get('/', c => c.json({ name: 'Prosbase API', version: '2.0.0' }))
app.route('/api', api)

export default {
    fetch: app.fetch,
    idleTimeout: 30,
    port: env.PORT,
}

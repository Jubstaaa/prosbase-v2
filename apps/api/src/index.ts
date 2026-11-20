import { env } from './env.ts'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { cors } from 'hono/cors'
import { requestLog } from './middleware/request-log.ts'
import { errorHandler } from './middleware/error.ts'
import { leaderboard } from './features/leaderboard/leaderboard.routes.ts'
import { playersRoute } from './features/players/players.routes.ts'
import { streamsRoute } from './features/streams/streams.routes.ts'
import { pentakillsRoute } from './features/pentakills/pentakills.routes.ts'
import { searchRoute } from './features/search/search.routes.ts'
import { gameDataRoute } from './features/game-data/game-data.routes.ts'
import { probuildsRoute } from './features/probuilds/probuilds.routes.ts'
import { liveGameRoute } from './features/live-game/live-game.routes.ts'
import { ghostsRoute } from './features/ghosts/ghosts.routes.ts'
import { PLAYER_IMAGE_PATH, adminRoute } from './features/admin/admin.routes.ts'
import { overlayRoute } from './features/overlay/overlay.routes.ts'
import { metaRoute } from './features/meta/meta.routes.ts'
import { championStatsRoute } from './features/champion-stats/champion-stats.routes.ts'
import { esportsRoute } from './features/esports/esports.routes.ts'
import { profileRequestsRoute } from './features/profile-requests/profile-requests.routes.ts'

export const app = new Hono()
const allowedOrigins = [...env.CORS_ORIGIN]
allowedOrigins.push('tauri://localhost')
if (env.NODE_ENV !== 'production') allowedOrigins.push('http://localhost:3003')

const jsonBodyLimit = bodyLimit({
    maxSize: 100 * 1024,
    onError: (c) => c.json({ error: 'Payload too large' }, 413),
})

app.use('*', requestLog())
// Registered before cors so it unwinds AFTER cors: for public-cacheable responses,
// force Vary down to Accept-Encoding (cors adds Vary:Origin which blocks CF edge cache).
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
        origin: allowedOrigins,
        credentials: true,
    }),
)
app.use('*', (c, next) => (c.req.path === `/api/admin${PLAYER_IMAGE_PATH}` ? next() : jsonBodyLimit(c, next)))
app.onError(errorHandler)

// One chain so its type carries every route: the web's typed client (hono/client) is built
// from AppType, and routes registered as separate statements would be invisible to it.
const api = new Hono()
    .get('/health', (c) => c.json({ status: 'ok' }))
    .route('/leaderboard', leaderboard)
    .route('/players', playersRoute)
    .route('/streams', streamsRoute)
    .route('/pentakills', pentakillsRoute)
    .route('/search', searchRoute)
    .route('/', gameDataRoute)
    .route('/probuilds', probuildsRoute)
    .route('/live', liveGameRoute)
    .route('/ghosts', ghostsRoute)
    .route('/champion-stats', championStatsRoute)
    .route('/admin', adminRoute)
    .route('/overlay', overlayRoute)
    .route('/meta', metaRoute)
    .route('/esports', esportsRoute)
    .route('/profile-requests', profileRequestsRoute)

export type AppType = typeof api

app.get('/', (c) => c.json({ name: 'Prosbase API', version: '2.0.0' }))
app.route('/api', api)

export default {
    port: env.PORT,
    fetch: app.fetch,
    idleTimeout: 30,
}

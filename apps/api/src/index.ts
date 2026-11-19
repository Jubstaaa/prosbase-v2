import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import { errorHandler } from './middleware/error.ts'
import { leaderboard } from './routes/leaderboard.ts'
import { playersRoute } from './routes/players.ts'
import { streamsRoute } from './routes/streams.ts'
import { pentakillsRoute } from './routes/pentakills.ts'
import { searchRoute } from './routes/search.ts'
import { gameDataRoute } from './routes/game-data.ts'
import { probuildsRoute } from './routes/probuilds.ts'
import { liveGameRoute } from './routes/live-game.ts'
import { ghostsRoute } from './routes/ghosts.ts'
import { PLAYER_IMAGE_PATH, adminRoute } from './routes/admin.ts'
import { overlayRoute } from './routes/overlay.ts'
import { metaRoute } from './routes/meta.ts'
import { championStatsRoute } from './routes/champion-stats.ts'
import { esportsRoute } from './routes/esports.ts'
import { profileRequestsRoute } from './routes/profile-requests.ts'

export const app = new Hono()
const allowedOrigins = (process.env.CORS_ORIGIN ?? 'http://localhost:3000').split(',').map((o) => o.trim())
allowedOrigins.push('tauri://localhost')
if (process.env.NODE_ENV !== 'production') allowedOrigins.push('http://localhost:3003')

const jsonBodyLimit = bodyLimit({
    maxSize: 100 * 1024,
    onError: (c) => c.json({ error: 'Payload too large' }, 413),
})

app.use('*', logger())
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
    port: process.env.PORT ?? 3001,
    fetch: app.fetch,
    idleTimeout: 30,
}

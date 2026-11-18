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

app.get('/', (c) => c.json({ name: 'Prosbase API', version: '2.0.0' }))
app.get('/api/health', (c) => c.json({ status: 'ok' }))

app.route('/api/leaderboard', leaderboard)
app.route('/api/players', playersRoute)
app.route('/api/streams', streamsRoute)
app.route('/api/pentakills', pentakillsRoute)
app.route('/api/search', searchRoute)
app.route('/api', gameDataRoute)
app.route('/api/probuilds', probuildsRoute)
app.route('/api/live', liveGameRoute)
app.route('/api/ghosts', ghostsRoute)
app.route('/api/champion-stats', championStatsRoute)
app.route('/api/admin', adminRoute)
app.route('/api/overlay', overlayRoute)
app.route('/api/meta', metaRoute)
app.route('/api/esports', esportsRoute)
app.route('/api/profile-requests', profileRequestsRoute)

export default {
    port: process.env.PORT ?? 3001,
    fetch: app.fetch,
    idleTimeout: 30,
}

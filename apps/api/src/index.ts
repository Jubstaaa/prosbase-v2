import { Hono } from 'hono'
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
import { adminRoute } from './routes/admin.ts'

const app = new Hono()
const webOrigin = process.env.CORS_ORIGIN ?? 'http://localhost:3000'

app.use('*', logger())
app.use('*', cors({
    origin: webOrigin,
    credentials: true,
}))
app.use('*', errorHandler)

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
app.route('/api/admin', adminRoute)

export default {
    port: process.env.PORT ?? 3001,
    fetch: app.fetch,
}

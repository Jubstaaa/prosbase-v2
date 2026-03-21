import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'

const app = new Hono()

app.use('*', logger())
app.use('*', cors())

app.get('/', (c) => c.json({ name: 'Prosbase API', version: '2.0.0' }))

app.get('/api/health', (c) => c.json({ status: 'ok' }))

export default {
    port: process.env.PORT ?? 3001,
    fetch: app.fetch,
}

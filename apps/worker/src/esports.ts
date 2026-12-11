import { initErrorReporting } from '@prosbase/shared/error-reporting'

import { startEsportsLoops } from './live-esports/esports-loops.ts'
import { esportsWorkerEnvSchema, parseWorkerEnv } from './runtime/env.ts'
import { startHeartbeat } from './runtime/heartbeat.ts'
import { createLogger } from './runtime/logger.ts'
import { redis } from './runtime/redis.ts'
import { shutdownOnSignal } from './runtime/shutdown.ts'

const { ESPORTS_RECORD: recording, GLITCHTIP_DSN } = parseWorkerEnv(
    esportsWorkerEnvSchema,
    process.env
)
initErrorReporting('esports-worker', GLITCHTIP_DSN)

const loops = startEsportsLoops(redis, { recording })
startHeartbeat({ redis })
createLogger('esports-worker').info('Prosbase esports worker started')

shutdownOnSignal([() => loops.stop(), () => redis.quit()])

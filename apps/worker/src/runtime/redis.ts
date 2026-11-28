import { createRedisClient } from '@prosbase/db/redis'

import { logConnectionErrors } from './worker-events.ts'

export const redis = createRedisClient('queue')

logConnectionErrors('queue', redis)

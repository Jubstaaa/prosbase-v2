import {
    createLoggerFactory,
    setSharedLoggerFactory,
} from '@prosbase/shared/logger'

export const createLogger = createLoggerFactory('api')
setSharedLoggerFactory(createLogger)

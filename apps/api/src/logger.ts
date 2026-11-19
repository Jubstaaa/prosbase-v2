import { createLoggerFactory, setSharedLoggerFactory } from '@prosbase/types/logger'

export const createLogger = createLoggerFactory('api')
setSharedLoggerFactory(createLogger)

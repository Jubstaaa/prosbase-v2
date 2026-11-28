import pino, { type DestinationStream, type Logger } from 'pino'

export type { Logger }

export const LOG_LEVELS = [
    'fatal',
    'error',
    'warn',
    'info',
    'debug',
    'trace',
    'silent',
] as const
export type LogLevel = (typeof LOG_LEVELS)[number]

export const DEFAULT_LOG_LEVEL: LogLevel = 'info'

export function resolveLogLevel(value: string | undefined): LogLevel {
    return isLogLevel(value) ? value : DEFAULT_LOG_LEVEL
}

function isLogLevel(value: string | undefined): value is LogLevel {
    return (LOG_LEVELS as readonly (string | undefined)[]).includes(value)
}

const MAX_CAUSE_DEPTH = 5
const CAUSE_PATHS = Array.from({ length: MAX_CAUSE_DEPTH + 1 }, (_, depth) =>
    ['err', ...Array<string>(depth).fill('cause'), 'path'].join('.')
)

const SERIALIZER_FIELDS = new Set([
    'aggregateErrors',
    'cause',
    'code',
    'message',
    'name',
    'stack',
    'type',
])

type LoggerFactory = (module: string) => Logger

interface ServiceLoggerOptions {
    destination?: DestinationStream
    level?: string
}

export function createLoggerFactory(
    service: string,
    options: ServiceLoggerOptions = {}
): (module: string) => Logger {
    const root = createServiceLogger(service, options)
    const modules = new Map<string, Logger>()
    return module => {
        let logger = modules.get(module)
        if (!logger) {
            logger = root.child({ module })
            modules.set(module, logger)
        }
        return logger
    }
}

export function createServiceLogger(
    service: string,
    options: ServiceLoggerOptions = {}
): Logger {
    return pino(
        {
            base: { service },
            level: resolveLogLevel(options.level ?? process.env.LOG_LEVEL),

            redact: { paths: CAUSE_PATHS, remove: true },

            serializers: { err: serializeError },
            timestamp: pino.stdTimeFunctions.isoTime,
        },
        options.destination ?? pino.destination({ dest: 1, sync: true })
    )
}

function serializeError(error: unknown) {
    return withoutInherited(
        pino.stdSerializers.errWithCause(error as Error),
        error,
        new Set()
    )
}

function withoutInherited(
    serialized: unknown,
    error: unknown,
    seen: Set<unknown>
): unknown {
    if (
        !(error instanceof Error) ||
        typeof serialized !== 'object' ||
        serialized === null ||
        seen.has(error)
    )
        return serialized
    seen.add(error)
    const kept: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(serialized)) {
        if (SERIALIZER_FIELDS.has(key) || Object.hasOwn(error, key))
            kept[key] = value
    }
    if (kept.cause !== undefined)
        kept.cause = withoutInherited(kept.cause, error.cause, seen)
    return kept
}

let sharedFactory: LoggerFactory | undefined

export function setSharedLoggerFactory(factory: LoggerFactory): void {
    sharedFactory = factory
}

export function sharedLogger(module: string): Logger {
    sharedFactory ??= createLoggerFactory('shared')
    return sharedFactory(module)
}

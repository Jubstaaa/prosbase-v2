import pino, { type DestinationStream, type Logger } from 'pino'

export type { Logger }

export const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const
export type LogLevel = (typeof LOG_LEVELS)[number]

export const DEFAULT_LOG_LEVEL: LogLevel = 'info'

function isLogLevel(value: string | undefined): value is LogLevel {
    return (LOG_LEVELS as readonly (string | undefined)[]).includes(value)
}

// The apps' env schemas reject a bad LOG_LEVEL at startup; falling back here keeps a module
// that is imported before that check from crashing with pino's less helpful error.
export function resolveLogLevel(value: string | undefined): LogLevel {
    return isLogLevel(value) ? value : DEFAULT_LOG_LEVEL
}

// pino's redact paths have no recursive wildcard, so each depth is listed. A fetch error can
// sit under a domain error, a drizzle or service wrapper and the driver's own error.
const MAX_CAUSE_DEPTH = 5
const CAUSE_PATHS = Array.from({ length: MAX_CAUSE_DEPTH + 1 }, (_, depth) =>
    ['err', ...Array<string>(depth).fill('cause'), 'path'].join('.'),
)

// What errWithCause sets itself; every other field must be the error's own.
const SERIALIZER_FIELDS = new Set(['type', 'message', 'stack', 'name', 'code', 'cause', 'aggregateErrors'])

// pino's errWithCause copies every enumerable property, inherited ones included, and has no
// option to stop it, so a DOMException (every TimeoutError and AbortError) brought its 25
// legacy constants (INDEX_SIZE_ERR, …) into each line. This keeps its output minus what the
// error only inherits, through the whole cause chain.
function withoutInherited(serialized: unknown, error: unknown, seen: Set<unknown>): unknown {
    if (!(error instanceof Error) || typeof serialized !== 'object' || serialized === null || seen.has(error)) return serialized
    seen.add(error)
    const kept: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(serialized)) {
        if (SERIALIZER_FIELDS.has(key) || Object.hasOwn(error, key)) kept[key] = value
    }
    if (kept.cause !== undefined) kept.cause = withoutInherited(kept.cause, error.cause, seen)
    return kept
}

function serializeError(error: unknown) {
    return withoutInherited(pino.stdSerializers.errWithCause(error as Error), error, new Set())
}

interface ServiceLoggerOptions {
    level?: string
    destination?: DestinationStream
}

// Plain JSON on stdout, written synchronously: no transport, so no worker thread, and Docker's
// json-file driver keeps every line even when the process exits right after logging. pid and
// hostname are left out because the container name already identifies the process.
export function createServiceLogger(service: string, options: ServiceLoggerOptions = {}): Logger {
    return pino(
        {
            level: resolveLogLevel(options.level ?? process.env.LOG_LEVEL),
            base: { service },
            timestamp: pino.stdTimeFunctions.isoTime,
            // Keeps a cause (drizzle wraps the Postgres error in one) as its own object with its
            // code and stack, instead of folding it into the outer message.
            serializers: { err: serializeError },
            // Bun's fetch errors carry the request URL in `path`; for a Discord webhook that URL is the
            // secret. The Discord helper already strips it; this keeps any other fetch from logging one.
            redact: { paths: CAUSE_PATHS, remove: true },
        },
        options.destination ?? pino.destination({ dest: 1, sync: true }),
    )
}

// One child per module name, so a test can reach the very logger a module writes to with
// `createLogger('cache')` and spy on it.
export function createLoggerFactory(service: string, options: ServiceLoggerOptions = {}): (module: string) => Logger {
    const root = createServiceLogger(service, options)
    const modules = new Map<string, Logger>()
    return (module) => {
        let logger = modules.get(module)
        if (!logger) {
            logger = root.child({ module })
            modules.set(module, logger)
        }
        return logger
    }
}

type LoggerFactory = (module: string) => Logger

let sharedFactory: LoggerFactory | undefined

// Shared packages (db, match-db) run inside the api or the worker, so a fixed `service: 'db'`
// would hide which container a line came from. The app registers its own factory at startup
// and the packages log through it; a process that registers none (a test, a one-off script)
// gets a fallback rather than a crash.
export function setSharedLoggerFactory(factory: LoggerFactory): void {
    sharedFactory = factory
}

// Resolved on every call, not at import time: a package module is often evaluated before
// the app's logger module has registered its factory.
export function sharedLogger(module: string): Logger {
    sharedFactory ??= createLoggerFactory('shared')
    return sharedFactory(module)
}

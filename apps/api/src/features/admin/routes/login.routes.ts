import { Hono } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'

import { env } from '../../../env.ts'
import { TOKEN_TTL_SECONDS } from '../../../lib/admin-token.ts'
import {
    TooManyRequestsError,
    UnauthorizedError,
    UnavailableError,
} from '../../../lib/errors.ts'
import { createLogger } from '../../../logger.ts'
import {
    acceptsAdminCode,
    ADMIN_COOKIE,
    adminCodesLocked,
    adminTokenFrom,
    createAdminToken,
    isAdminCodeRequired,
    isAdminPassword,
    revokeAdminToken,
    verifyAdminToken,
} from '../../../middleware/auth.ts'
import {
    ipRateLimit,
    sharedFailureLimit,
} from '../../../middleware/rate-limit.ts'
import { jsonBody } from '../../../middleware/validate.ts'
import { loginSchema } from '../admin-schemas.ts'

const log = createLogger('admin')

const adminCookieOptions = {
    httpOnly: true,
    path: '/',
    sameSite: 'Lax',
    secure: env.NODE_ENV === 'production',
} as const

const LOGIN_WINDOW_MS = 15 * 60_000

const TOO_MANY_LOGINS = 'Too many login attempts. Please try again later.'

export const SHARED_FAILED_LOGINS = 100

export const failedLoginLimit = sharedFailureLimit(
    'admin-login-failures',
    SHARED_FAILED_LOGINS,
    LOGIN_WINDOW_MS,
    TOO_MANY_LOGINS
)

export const loginRoutes = new Hono()

    .post(
        '/login',
        ipRateLimit('admin-login', 5, LOGIN_WINDOW_MS, {
            failClosed: true,
            message: TOO_MANY_LOGINS,
        }),
        failedLoginLimit,
        jsonBody(loginSchema),
        async c => {
            const { code, password } = c.req.valid('json')
            const address =
                c.req.header('cf-connecting-ip') ??
                'an address Cloudflare did not report'

            if (await adminCodesLocked())
                throw new TooManyRequestsError(TOO_MANY_LOGINS)

            if (!isAdminPassword(password)) {
                log.warn({ address }, `Failed login from ${address}`)
                throw new UnauthorizedError(
                    isAdminCodeRequired()
                        ? 'Invalid password or code'
                        : 'Invalid password'
                )
            }

            if (!(await acceptsAdminCode(code))) {
                log.error(
                    { address },
                    `Right password with a wrong code from ${address}; if this was not you, change ADMIN_PASSWORD`
                )
                throw new UnauthorizedError('Invalid password or code')
            }

            setCookie(c, ADMIN_COOKIE, await createAdminToken(), {
                ...adminCookieOptions,
                maxAge: TOKEN_TTL_SECONDS,
            })

            return c.json({ success: true })
        }
    )
    .post('/logout', async c => {
        const token = adminTokenFrom(c)

        deleteCookie(c, ADMIN_COOKIE, adminCookieOptions)
        if (token) {
            await revokeAdminToken(token).catch((error: unknown) => {
                throw new UnavailableError(
                    'Logged out here, but the session could not be revoked',
                    {
                        cause: error,
                        log: 'error',
                        logMessage: 'Failed to revoke token on logout',
                    }
                )
            })
        }
        return c.json({ success: true })
    })
    .get('/me', async c => {
        const token = getCookie(c, ADMIN_COOKIE)

        const codeRequired = isAdminCodeRequired()

        if (!token) {
            return c.json({ authenticated: false, codeRequired })
        }

        const isValid = await verifyAdminToken(token)
        return c.json({ authenticated: isValid, codeRequired })
    })

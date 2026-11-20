import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { setCookie, deleteCookie, getCookie } from 'hono/cookie'
import { z } from 'zod'
import { PROFILE_REQUEST_STATUSES } from '@prosbase/db/schema'
import {
    ADMIN_COOKIE,
    acceptsAdminCode,
    adminAuth,
    adminCodesLocked,
    adminTokenFrom,
    createAdminToken,
    isAdminCodeRequired,
    isAdminPassword,
    revokeAdminToken,
    verifyAdminToken,
} from '../../middleware/auth.ts'
import { ipRateLimit, sharedFailureLimit } from '../../middleware/rate-limit.ts'
import { jsonBody, pathParams, queryParams } from '../../middleware/validate.ts'
import {
    assignSummoner,
    createSummoner,
    deleteSummoner,
    exportSummoners,
    listSummoners,
    lookupRiotSummoner,
} from './admin-summoners.service.ts'
import {
    createManualPlayer,
    deleteManualPlayer,
    exportPlayers,
    listManualPlayers,
    mergeManualPlayer,
    searchPlayers,
    setWomenLeague,
    updateManualPlayer,
} from './admin-players.service.ts'
import {
    createPentakillVideo,
    deletePentakillVideo,
    listPentakillVideos,
    listPentakills,
    updatePentakillVideo,
} from './admin-pentakills.service.ts'
import {
    createSeason,
    createSplit,
    setCurrentSplit,
    updateRegionWindow,
    updateSeason,
    updateSplit,
    upsertRegionWindow,
} from './admin-seasons.service.ts'
import { requireImageStorage, uploadPlayerImage } from './admin-uploads.service.ts'
import { getSeasons } from '../game-data/game-data.service.ts'
import { listProfileRequests, updateProfileRequestStatus } from '../profile-requests/profile-requests.service.ts'
import { xlsxResponse } from './xlsx.ts'
import { TOKEN_TTL_SECONDS } from '../../lib/admin-token.ts'
import { pageOffset, paginatedResponse } from '../../lib/pagination.ts'
import { lenientInt, optionalText, paginationQuery } from '../../lib/query-params.ts'
import { env } from '../../env.ts'
import { createLogger } from '../../logger.ts'
import { TooManyRequestsError, UnauthorizedError, UnavailableError, ValidationError, failsAs } from '../../lib/errors.ts'
import {
    loginSchema,
    manualPlayerSchema,
    mergePlayerSchema,
    pentakillVideoSchema,
    profileRequestStatusSchema,
    regionWindowSchema,
    regionWindowUpdateSchema,
    seasonSchema,
    splitCreateSchema,
    splitUpdateSchema,
    summonerAssignSchema,
    summonerCreateSchema,
    summonerFetchSchema,
    womenLeagueSchema,
} from './admin-schemas.ts'

const log = createLogger('admin')

export const PLAYER_IMAGE_PATH = '/player-images'
const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const MANUAL_PLAYER_PAGE_SIZE = 20

const adminCookieOptions = {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'Lax',
    path: '/',
} as const

const idParam = pathParams(z.object({ id: z.coerce.number().int().positive() }), 'Invalid id')
// Manual players are numbered downwards from -1, so they never collide with Leaguepedia's
// positive ids; these routes only take manual players.
const manualPlayerIdParam = pathParams(z.object({ id: z.coerce.number().int().negative() }), 'Invalid id')
// Any player: Leaguepedia players have positive ids, manual players negative ones.
const playerIdParam = pathParams(
    z.object({
        id: z.coerce
            .number()
            .int()
            .refine((id) => id !== 0),
    }),
    'Invalid id',
)
const puuidParam = pathParams(z.object({ puuid: z.string().min(1).max(100) }), 'Invalid puuid')

const LOGIN_WINDOW_MS = 15 * 60_000
const TOO_MANY_LOGINS = 'Too many login attempts. Please try again later.'

// Backstop for the day the origin firewall is gone and CF-Connecting-IP can be forged. Kept
// high on purpose: anyone can spend this allowance, and spending it locks the admin (and the
// desktop app's re-login) out, so locking it should take at least 20 addresses at 5 each.
export const SHARED_FAILED_LOGINS = 100
export const failedLoginLimit = sharedFailureLimit('admin-login-failures', SHARED_FAILED_LOGINS, LOGIN_WINDOW_MS, TOO_MANY_LOGINS)

const summonerFilters = z.object({ search: optionalText, unassigned: optionalText, region: optionalText })
const playerFilters = z.object({ search: optionalText, source: optionalText, accounts: optionalText })
const summonerListQuery = paginationQuery().extend(summonerFilters.shape)
const playerSearchQuery = z.object({ search: optionalText, source: optionalText, limit: lenientInt(50, 200) })
const manualPlayerListQuery = paginationQuery(MANUAL_PLAYER_PAGE_SIZE).extend(playerFilters.shape)
const searchListQuery = paginationQuery().extend({ search: optionalText })
const profileRequestListQuery = paginationQuery().extend({
    status: z.string().pipe(z.enum(PROFILE_REQUEST_STATUSES)).optional().catch(undefined),
})

export const adminRoutes = new Hono()
    // Admin responses are per-user and auth-sensitive: never cache them (Cloudflare/proxies included).
    .use('*', async (c, next) => {
        await next()
        c.header('Cache-Control', 'no-store, no-cache, must-revalidate, private')
        c.header('Pragma', 'no-cache')
    })
    // The per-address limit runs first so that one address hammering the form is stopped there
    // and cannot use up the allowance everyone shares.
    .post(
        '/login',
        ipRateLimit('admin-login', 5, LOGIN_WINDOW_MS, { message: TOO_MANY_LOGINS, failClosed: true }),
        failedLoginLimit,
        jsonBody(loginSchema),
        async (c) => {
            const { password, code } = c.req.valid('json')
            const address = c.req.header('cf-connecting-ip') ?? 'an address Cloudflare did not report'

            // Checked before the password for everyone, so the lock cannot tell a caller whether the
            // password they sent was right.
            if (await adminCodesLocked()) throw new TooManyRequestsError(TOO_MANY_LOGINS)

            if (!isAdminPassword(password)) {
                log.warn({ address }, `Failed login from ${address}`)
                throw new UnauthorizedError(isAdminCodeRequired() ? 'Invalid password or code' : 'Invalid password')
            }

            // The code is only checked, and so only spent, once the password is right. Both failures
            // get the same answer so the response does not confirm a guessed password.
            if (!(await acceptsAdminCode(code))) {
                log.error({ address }, `Right password with a wrong code from ${address}; if this was not you, change ADMIN_PASSWORD`)
                throw new UnauthorizedError('Invalid password or code')
            }

            setCookie(c, ADMIN_COOKIE, await createAdminToken(), { ...adminCookieOptions, maxAge: TOKEN_TTL_SECONDS })

            return c.json({ success: true })
        },
    )
    .post('/logout', async (c) => {
        const token = adminTokenFrom(c)
        // The cookie is cleared even when revocation fails, so this browser is always logged out;
        // the error status tells the caller the token itself is still valid elsewhere.
        deleteCookie(c, ADMIN_COOKIE, adminCookieOptions)
        if (token) {
            await revokeAdminToken(token).catch((error: unknown) => {
                // A Redis failure, not a state: the token stays valid elsewhere.
                throw new UnavailableError('Logged out here, but the session could not be revoked', {
                    cause: error,
                    log: 'error',
                    logMessage: 'Failed to revoke token on logout',
                })
            })
        }
        return c.json({ success: true })
    })
    .get('/me', async (c) => {
        const token = getCookie(c, ADMIN_COOKIE)

        const codeRequired = isAdminCodeRequired()

        if (!token) {
            return c.json({ authenticated: false, codeRequired })
        }

        const isValid = await verifyAdminToken(token)
        return c.json({ authenticated: isValid, codeRequired })
    })
    .post('/summoners/fetch', adminAuth, jsonBody(summonerFetchSchema), async (c) => {
        const { gameName, tagLine, region } = c.req.valid('json')
        return c.json(await lookupRiotSummoner(gameName, tagLine, region))
    })
    .post('/summoners', adminAuth, jsonBody(summonerCreateSchema), async (c) => {
        return c.json(await createSummoner(c.req.valid('json')), 201)
    })
    .get('/summoners', adminAuth, queryParams(summonerListQuery), async (c) => {
        const query = c.req.valid('query')
        const { page, limit } = query
        const { data, total } = await listSummoners(query, { limit, offset: pageOffset(query) })

        return c.json(paginatedResponse(data, total, page, limit))
    })
    .patch('/summoners/:puuid', adminAuth, puuidParam, jsonBody(summonerAssignSchema), async (c) => {
        return c.json(await assignSummoner(c.req.valid('param').puuid, c.req.valid('json').playerId))
    })
    .delete('/summoners/:puuid', adminAuth, puuidParam, async (c) => {
        await deleteSummoner(c.req.valid('param').puuid)
        return c.json({ success: true })
    })
    .get('/players', adminAuth, queryParams(playerSearchQuery), async (c) => {
        return c.json(await searchPlayers(c.req.valid('query')))
    })
    .post(
        PLAYER_IMAGE_PATH,
        adminAuth,
        bodyLimit({
            maxSize: MAX_IMAGE_BYTES,
            onError: (c) => c.json({ error: 'Image is too large' }, 413),
        }),
        async (c) => {
            requireImageStorage()

            // The body limit above already caps the file, so its size needs no check of its own.
            const { file } = await c.req.parseBody()
            if (!(file instanceof File)) throw new ValidationError('file is required')
            if (!file.type.startsWith('image/')) throw new ValidationError('file must be an image')

            return c.json({ url: await uploadPlayerImage(file) }, 201)
        },
    )
    .get('/export/summoners', adminAuth, queryParams(summonerFilters), async (c) => {
        const rows = await exportSummoners(c.req.valid('query'))

        return xlsxResponse(
            c,
            `prosbase-summoners-${new Date().toISOString().slice(0, 10)}.xlsx`,
            [
                { header: 'Game name', key: 'gameName', width: 24 },
                { header: 'Tag', key: 'tagLine', width: 10 },
                { header: 'Region', key: 'region', width: 8 },
                { header: 'Rank', key: 'rank', width: 16 },
                { header: 'LP', key: 'leaguePoints', width: 8 },
                { header: 'Wins', key: 'wins', width: 8 },
                { header: 'Losses', key: 'losses', width: 8 },
                { header: 'Peak rank', key: 'peakedRank', width: 16 },
                { header: 'Peak LP', key: 'peakedLp', width: 8 },
                { header: 'Player', key: 'player', width: 20 },
                { header: 'Player slug', key: 'playerSlug', width: 20 },
                { header: 'Updated', key: 'updatedAt', width: 20 },
            ],
            rows,
        )
    })
    .get('/export/players', adminAuth, queryParams(playerFilters), async (c) => {
        const rows = await exportPlayers(c.req.valid('query'))

        return xlsxResponse(
            c,
            `prosbase-players-${new Date().toISOString().slice(0, 10)}.xlsx`,
            [
                { header: 'Roster name', key: 'rosterName', width: 20 },
                { header: 'Real name', key: 'realName', width: 24 },
                { header: 'Slug', key: 'slug', width: 20 },
                { header: 'Source', key: 'source', width: 46 },
                { header: 'Role', key: 'role', width: 10 },
                { header: 'Team', key: 'team', width: 24 },
                { header: 'Countries', key: 'countries', width: 12 },
                { header: 'Accounts', key: 'accounts', width: 10 },
                { header: 'Peak rank', key: 'peakRank', width: 16 },
                { header: 'Peak LP', key: 'peakLeaguePoints', width: 10 },
                { header: 'Peak region', key: 'peakRegion', width: 10 },
            ],
            rows,
        )
    })
    .get('/manual-players', adminAuth, queryParams(manualPlayerListQuery), async (c) => {
        const query = c.req.valid('query')
        const { page, limit } = query
        const { data, total } = await listManualPlayers(query, { limit, offset: pageOffset(query) })

        return c.json(paginatedResponse(data, total, page, limit))
    })
    .post('/manual-players', adminAuth, jsonBody(manualPlayerSchema), async (c) => {
        return c.json(await createManualPlayer(c.req.valid('json')), 201)
    })
    .patch('/manual-players/:id', adminAuth, manualPlayerIdParam, jsonBody(manualPlayerSchema), async (c) => {
        return c.json(await updateManualPlayer(c.req.valid('param').id, c.req.valid('json')))
    })
    .delete('/manual-players/:id', adminAuth, manualPlayerIdParam, async (c) => {
        await deleteManualPlayer(c.req.valid('param').id)
        return c.json({ success: true })
    })
    .patch('/players/:id/women-league', adminAuth, playerIdParam, jsonBody(womenLeagueSchema), async (c) => {
        return c.json(await setWomenLeague(c.req.valid('param').id, c.req.valid('json').womenLeague))
    })
    .post('/manual-players/:id/merge', adminAuth, manualPlayerIdParam, jsonBody(mergePlayerSchema), async (c) => {
        await mergeManualPlayer(c.req.valid('param').id, c.req.valid('json').targetPlayerId)
        return c.json({ success: true })
    })
    .get('/pentakills', adminAuth, queryParams(searchListQuery), async (c) => {
        const { page, limit, search } = c.req.valid('query')
        const offset = pageOffset({ page, limit })

        const { rows, patch, total } = await listPentakills({ search, limit, offset }).catch(
            failsAs('Failed to fetch pentakills', { logMessage: 'Listing pentakills failed' }),
        )

        return c.json({ ...paginatedResponse(rows, total, page, limit), patch })
    })
    .get('/pentakill-videos', adminAuth, queryParams(searchListQuery), async (c) => {
        const { page, limit, search } = c.req.valid('query')
        const offset = pageOffset({ page, limit })

        const { rows, total } = await listPentakillVideos({ search, limit, offset }).catch(
            failsAs('Failed to fetch pentakill videos', { logMessage: 'Listing pentakill videos failed' }),
        )

        return c.json(paginatedResponse(rows, total, page, limit))
    })
    .post('/pentakill-videos', adminAuth, jsonBody(pentakillVideoSchema), async (c) => {
        return c.json(await createPentakillVideo(c.req.valid('json')), 201)
    })
    .patch('/pentakill-videos/:id', adminAuth, idParam, jsonBody(pentakillVideoSchema), async (c) => {
        return c.json(await updatePentakillVideo(c.req.valid('param').id, c.req.valid('json')))
    })
    .delete('/pentakill-videos/:id', adminAuth, idParam, async (c) => {
        const id = c.req.valid('param').id

        await deletePentakillVideo(id)
        return c.json({ success: true })
    })
    .get('/seasons', adminAuth, async (c) => {
        return c.json(await getSeasons())
    })
    .post('/seasons', adminAuth, jsonBody(seasonSchema), async (c) => {
        return c.json(await createSeason(c.req.valid('json')), 201)
    })
    .patch('/seasons/:id', adminAuth, idParam, jsonBody(seasonSchema), async (c) => {
        return c.json(await updateSeason(c.req.valid('param').id, c.req.valid('json')))
    })
    .post('/splits', adminAuth, jsonBody(splitCreateSchema), async (c) => {
        return c.json(await createSplit(c.req.valid('json')), 201)
    })
    .patch('/splits/:id', adminAuth, idParam, jsonBody(splitUpdateSchema), async (c) => {
        return c.json(await updateSplit(c.req.valid('param').id, c.req.valid('json')))
    })
    .post('/splits/:id/current', adminAuth, idParam, async (c) => {
        return c.json(await setCurrentSplit(c.req.valid('param').id))
    })
    .post('/split-region-windows', adminAuth, jsonBody(regionWindowSchema), async (c) => {
        return c.json(await upsertRegionWindow(c.req.valid('json')), 201)
    })
    .patch('/split-region-windows/:id', adminAuth, idParam, jsonBody(regionWindowUpdateSchema), async (c) => {
        return c.json(await updateRegionWindow(c.req.valid('param').id, c.req.valid('json')))
    })
    .get('/profile-requests', adminAuth, queryParams(profileRequestListQuery), async (c) => {
        const { page, limit, status } = c.req.valid('query')
        const { rows, total } = await listProfileRequests({ status, limit, offset: pageOffset({ page, limit }) })

        return c.json(paginatedResponse(rows, total, page, limit))
    })
    .patch('/profile-requests/:id', adminAuth, idParam, jsonBody(profileRequestStatusSchema), async (c) => {
        return c.json(await updateProfileRequestStatus(c.req.valid('param').id, c.req.valid('json').status))
    })

import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { setCookie, deleteCookie, getCookie } from 'hono/cookie'
import { z } from 'zod'
import { PROFILE_REQUEST_STATUSES } from '@prosbase/db/schema'
import { isRiotNotFound } from '@prosbase/riot-api'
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
    alreadyAddedMessage,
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
import { isImageStorageConfigured, uploadPlayerImage } from './admin-uploads.service.ts'
import { getSeasons } from '../game-data/game-data.service.ts'
import { listProfileRequests, updateProfileRequestStatus } from '../profile-requests/profile-requests.service.ts'
import { xlsxResponse } from './xlsx.ts'
import { TOKEN_TTL_SECONDS } from '../../lib/admin-token.ts'
import { pageOffset } from '../../lib/pagination.ts'
import { lenientInt, optionalText, paginationQuery } from '../../lib/query-params.ts'
import { env } from '../../env.ts'
import { createLogger } from '../../logger.ts'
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
const puuidParam = pathParams(z.object({ id: z.string().min(1).max(100) }), 'Invalid id')

function pagination(page: number, limit: number, total: number) {
    return { page, limit, total, totalPages: Math.ceil(total / limit) }
}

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
            if (await adminCodesLocked()) return c.json({ error: TOO_MANY_LOGINS }, 429)

            if (!isAdminPassword(password)) {
                log.warn({ address }, `Failed login from ${address}`)
                return c.json({ error: isAdminCodeRequired() ? 'Invalid password or code' : 'Invalid password' }, 401)
            }

            // The code is only checked, and so only spent, once the password is right. Both failures
            // get the same answer so the response does not confirm a guessed password.
            if (!(await acceptsAdminCode(code))) {
                log.error({ address }, `Right password with a wrong code from ${address}; if this was not you, change ADMIN_PASSWORD`)
                return c.json({ error: 'Invalid password or code' }, 401)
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
        try {
            if (token) await revokeAdminToken(token)
        } catch (error) {
            log.error({ err: error }, 'Failed to revoke token on logout')
            return c.json({ error: 'Logged out here, but the session could not be revoked' }, 503)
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

        try {
            const result = await lookupRiotSummoner(gameName, tagLine, region)
            if (result.existing) return c.json({ error: alreadyAddedMessage(result.existing) }, 409)

            return c.json(result.account)
        } catch (error) {
            const notFound = isRiotNotFound(error)
            if (notFound) log.warn({ gameName, tagLine, region }, 'Fetch summoner: no such Riot account')
            else log.error({ err: error, gameName, tagLine, region }, 'Fetch summoner failed')
            return c.json(
                { error: notFound ? `No Riot account named ${gameName}#${tagLine}` : 'Riot API error, try again' },
                notFound ? 404 : 502,
            )
        }
    })
    .post('/summoners', adminAuth, jsonBody(summonerCreateSchema), async (c) => {
        const { existing, created } = await createSummoner(c.req.valid('json'))

        if (existing) {
            return c.json({ error: alreadyAddedMessage(existing), summoner: existing }, 409)
        }

        return c.json(created, 201)
    })
    .get('/summoners', adminAuth, queryParams(summonerListQuery), async (c) => {
        const query = c.req.valid('query')
        const { page, limit } = query
        const { data, total } = await listSummoners(query, { limit, offset: pageOffset(query) })

        return c.json({ data, pagination: pagination(page, limit, total) })
    })
    .patch('/summoners/:id', adminAuth, puuidParam, jsonBody(summonerAssignSchema), async (c) => {
        const updated = await assignSummoner(c.req.valid('param').id, c.req.valid('json').playerId)

        if (!updated) {
            return c.json({ error: 'Summoner not found' }, 404)
        }

        return c.json(updated)
    })
    .delete('/summoners/:id', adminAuth, puuidParam, async (c) => {
        if ((await deleteSummoner(c.req.valid('param').id)) === 'referenced') {
            return c.json({ error: 'This summoner is still referenced by other records and cannot be deleted yet' }, 409)
        }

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
            if (!isImageStorageConfigured()) {
                return c.json({ error: 'Object storage is not configured' }, 500)
            }

            const body = await c.req.parseBody()
            const file = body.file

            if (!(file instanceof File)) {
                return c.json({ error: 'file is required' }, 400)
            }

            if (!file.type.startsWith('image/')) {
                return c.json({ error: 'file must be an image' }, 400)
            }

            if (file.size > MAX_IMAGE_BYTES) {
                return c.json({ error: 'Image is too large' }, 413)
            }

            const url = await uploadPlayerImage(file)
            if (!url) {
                return c.json({ error: 'Image processing is unavailable' }, 503)
            }

            return c.json({ url }, 201)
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

        return c.json({ data, pagination: pagination(page, limit, total) })
    })
    .post('/manual-players', adminAuth, jsonBody(manualPlayerSchema), async (c) => {
        return c.json(await createManualPlayer(c.req.valid('json')), 201)
    })
    .patch('/manual-players/:id', adminAuth, idParam, jsonBody(manualPlayerSchema), async (c) => {
        const id = c.req.valid('param').id

        const updated = await updateManualPlayer(id, c.req.valid('json'))

        if (!updated) {
            return c.json({ error: 'Manual player not found' }, 404)
        }

        return c.json(updated)
    })
    .delete('/manual-players/:id', adminAuth, idParam, async (c) => {
        const id = c.req.valid('param').id

        if (!(await deleteManualPlayer(id))) {
            return c.json({ error: 'Manual player not found' }, 404)
        }

        return c.json({ success: true })
    })
    .patch('/players/:id/women-league', adminAuth, idParam, jsonBody(womenLeagueSchema), async (c) => {
        const id = c.req.valid('param').id

        const player = await setWomenLeague(id, c.req.valid('json').womenLeague)
        if (!player) return c.json({ error: 'Player not found' }, 404)

        return c.json(player)
    })
    .post('/manual-players/:id/merge', adminAuth, idParam, jsonBody(mergePlayerSchema), async (c) => {
        const manualPlayerId = c.req.valid('param').id

        const outcome = await mergeManualPlayer(manualPlayerId, c.req.valid('json').targetPlayerId)

        if (outcome === 'manual-not-found') {
            return c.json({ error: 'Manual player not found' }, 404)
        }

        if (outcome === 'target-not-found') {
            return c.json({ error: 'Target fandom player not found' }, 404)
        }

        return c.json({ success: true })
    })
    .get('/pentakills', adminAuth, queryParams(searchListQuery), async (c) => {
        const { page, limit, search } = c.req.valid('query')
        const offset = pageOffset({ page, limit })

        try {
            const { rows, patch, total } = await listPentakills({ search, limit, offset })

            return c.json({ data: rows, patch, pagination: pagination(page, limit, total) })
        } catch (error) {
            log.error({ err: error }, 'Listing pentakills failed')
            return c.json({ error: 'Failed to fetch pentakills' }, 500)
        }
    })
    .get('/pentakill-videos', adminAuth, queryParams(searchListQuery), async (c) => {
        const { page, limit, search } = c.req.valid('query')
        const offset = pageOffset({ page, limit })

        try {
            const { rows, total } = await listPentakillVideos({ search, limit, offset })

            return c.json({ data: rows, pagination: pagination(page, limit, total) })
        } catch (error) {
            log.error({ err: error }, 'Listing pentakill videos failed')
            return c.json({ error: 'Failed to fetch pentakill videos' }, 500)
        }
    })
    .post('/pentakill-videos', adminAuth, jsonBody(pentakillVideoSchema), async (c) => {
        return c.json(await createPentakillVideo(c.req.valid('json')), 201)
    })
    .patch('/pentakill-videos/:id', adminAuth, idParam, jsonBody(pentakillVideoSchema), async (c) => {
        const id = c.req.valid('param').id

        const updated = await updatePentakillVideo(id, c.req.valid('json'))

        if (!updated) {
            return c.json({ error: 'Pentakill video not found' }, 404)
        }

        return c.json(updated)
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
        const id = c.req.valid('param').id

        const updated = await updateSeason(id, c.req.valid('json'))
        if (!updated) return c.json({ error: 'Season not found' }, 404)

        return c.json(updated)
    })
    .post('/splits', adminAuth, jsonBody(splitCreateSchema), async (c) => {
        return c.json(await createSplit(c.req.valid('json')), 201)
    })
    .patch('/splits/:id', adminAuth, idParam, jsonBody(splitUpdateSchema), async (c) => {
        const id = c.req.valid('param').id

        const updated = await updateSplit(id, c.req.valid('json'))
        if (!updated) return c.json({ error: 'Split not found' }, 404)

        return c.json(updated)
    })
    .post('/splits/:id/current', adminAuth, idParam, async (c) => {
        const id = c.req.valid('param').id

        const updated = await setCurrentSplit(id)
        if (!updated) return c.json({ error: 'Split not found' }, 404)

        return c.json(updated)
    })
    .post('/split-region-windows', adminAuth, jsonBody(regionWindowSchema), async (c) => {
        return c.json(await upsertRegionWindow(c.req.valid('json')), 201)
    })
    .patch('/split-region-windows/:id', adminAuth, idParam, jsonBody(regionWindowUpdateSchema), async (c) => {
        const id = c.req.valid('param').id

        const updated = await updateRegionWindow(id, c.req.valid('json'))
        if (!updated) return c.json({ error: 'Window not found' }, 404)

        return c.json(updated)
    })
    .get('/profile-requests', adminAuth, queryParams(profileRequestListQuery), async (c) => {
        const { page, limit, status } = c.req.valid('query')
        const { rows, total } = await listProfileRequests({ status, limit, offset: pageOffset({ page, limit }) })

        return c.json({ data: rows, pagination: pagination(page, limit, total) })
    })
    .patch('/profile-requests/:id', adminAuth, idParam, jsonBody(profileRequestStatusSchema), async (c) => {
        const updated = await updateProfileRequestStatus(c.req.valid('param').id, c.req.valid('json').status)
        if (!updated) return c.json({ error: 'Profile request not found' }, 404)

        return c.json(updated)
    })

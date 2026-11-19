import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { setCookie, deleteCookie, getCookie } from 'hono/cookie'
import { PROFILE_REQUEST_STATUSES } from '@prosbase/db/schema'
import type { ProfileRequestStatus } from '@prosbase/db/schema'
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
} from '../middleware/auth.ts'
import { ipRateLimit, sharedFailureLimit } from '../middleware/rate-limit.ts'
import { declaredQuery, jsonBody } from '../middleware/validate.ts'
import {
    alreadyAddedMessage,
    assignSummoner,
    createSummoner,
    deleteSummoner,
    exportSummoners,
    listSummoners,
    lookupRiotSummoner,
} from '../services/admin-summoners.service.ts'
import {
    createManualPlayer,
    deleteManualPlayer,
    exportPlayers,
    listManualPlayers,
    mergeManualPlayer,
    searchPlayers,
    setWomenLeague,
    updateManualPlayer,
} from '../services/admin-players.service.ts'
import {
    createPentakillVideo,
    deletePentakillVideo,
    listPentakillVideos,
    listPentakills,
    updatePentakillVideo,
} from '../services/admin-pentakills.service.ts'
import {
    createSeason,
    createSplit,
    setCurrentSplit,
    updateRegionWindow,
    updateSeason,
    updateSplit,
    upsertRegionWindow,
} from '../services/admin-seasons.service.ts'
import { isImageStorageConfigured, uploadPlayerImage } from '../services/admin-uploads.service.ts'
import { getSeasons } from '../services/game-data.service.ts'
import { listProfileRequests, updateProfileRequestStatus } from '../services/profile-request.service.ts'
import { xlsxResponse } from '../lib/xlsx.ts'
import { TOKEN_TTL_SECONDS } from '../lib/admin-token.ts'
import { getPagination } from '../lib/utils.ts'
import { env } from '../env.ts'
import { createLogger } from '../logger.ts'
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
} from '../lib/admin-schemas.ts'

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

function parseId(value: string | undefined) {
    const id = Number(value)
    return Number.isInteger(id) ? id : 0
}

function pagination(page: number, limit: number, total: number) {
    return { page, limit, total, totalPages: Math.ceil(total / limit) }
}

function isProfileRequestStatus(value: unknown): value is ProfileRequestStatus {
    return PROFILE_REQUEST_STATUSES.includes(value as ProfileRequestStatus)
}

const LOGIN_WINDOW_MS = 15 * 60_000
const TOO_MANY_LOGINS = 'Too many login attempts. Please try again later.'

// Backstop for the day the origin firewall is gone and CF-Connecting-IP can be forged. Kept
// high on purpose: anyone can spend this allowance, and spending it locks the admin (and the
// desktop app's re-login) out, so locking it should take at least 20 addresses at 5 each.
export const SHARED_FAILED_LOGINS = 100
export const failedLoginLimit = sharedFailureLimit('admin-login-failures', SHARED_FAILED_LOGINS, LOGIN_WINDOW_MS, TOO_MANY_LOGINS)

const SUMMONER_LIST_PARAMS = ['page', 'limit', 'search', 'unassigned', 'region'] as const
const PLAYER_SEARCH_PARAMS = ['search', 'source', 'limit'] as const
const MANUAL_PLAYER_LIST_PARAMS = ['page', 'limit', 'search', 'source', 'accounts'] as const
const SEARCH_LIST_PARAMS = ['page', 'limit', 'search'] as const
const PROFILE_REQUEST_LIST_PARAMS = ['page', 'limit', 'status'] as const

export const adminRoute = new Hono()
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
    .get('/summoners', adminAuth, declaredQuery(SUMMONER_LIST_PARAMS), async (c) => {
        const { page, limit, offset } = getPagination(c)
        const { data, total } = await listSummoners(c.req.query(), { limit, offset })

        return c.json({ data, pagination: pagination(page, limit, total) })
    })
    .patch('/summoners/:id', adminAuth, jsonBody(summonerAssignSchema), async (c) => {
        const updated = await assignSummoner(c.req.param('id')!, c.req.valid('json').playerId)

        if (!updated) {
            return c.json({ error: 'Summoner not found' }, 404)
        }

        return c.json(updated)
    })
    .delete('/summoners/:id', adminAuth, async (c) => {
        if ((await deleteSummoner(c.req.param('id')!)) === 'referenced') {
            return c.json({ error: 'This summoner is still referenced by other records and cannot be deleted yet' }, 409)
        }

        return c.json({ success: true })
    })
    .get('/players', adminAuth, declaredQuery(PLAYER_SEARCH_PARAMS), async (c) => {
        const data = await searchPlayers({
            search: c.req.query('search'),
            source: c.req.query('source'),
            limit: getPagination(c).limit,
        })

        return c.json(data)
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
    .get('/export/summoners', adminAuth, async (c) => {
        const rows = await exportSummoners(c.req.query())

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
    .get('/export/players', adminAuth, async (c) => {
        const rows = await exportPlayers(c.req.query())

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
    .get('/manual-players', adminAuth, declaredQuery(MANUAL_PLAYER_LIST_PARAMS), async (c) => {
        const { page, limit, offset } = getPagination(c, MANUAL_PLAYER_PAGE_SIZE)
        const { data, total } = await listManualPlayers(c.req.query(), { limit, offset })

        return c.json({ data, pagination: pagination(page, limit, total) })
    })
    .post('/manual-players', adminAuth, jsonBody(manualPlayerSchema), async (c) => {
        return c.json(await createManualPlayer(c.req.valid('json')), 201)
    })
    .patch('/manual-players/:id', adminAuth, jsonBody(manualPlayerSchema), async (c) => {
        const id = parseId(c.req.param('id'))

        if (!id) {
            return c.json({ error: 'Invalid id' }, 400)
        }

        const updated = await updateManualPlayer(id, c.req.valid('json'))

        if (!updated) {
            return c.json({ error: 'Manual player not found' }, 404)
        }

        return c.json(updated)
    })
    .delete('/manual-players/:id', adminAuth, async (c) => {
        const id = parseId(c.req.param('id'))

        if (!id) {
            return c.json({ error: 'Invalid id' }, 400)
        }

        if (!(await deleteManualPlayer(id))) {
            return c.json({ error: 'Manual player not found' }, 404)
        }

        return c.json({ success: true })
    })
    .patch('/players/:id/women-league', adminAuth, jsonBody(womenLeagueSchema), async (c) => {
        const id = parseId(c.req.param('id'))
        if (!id) return c.json({ error: 'Invalid id' }, 400)

        const player = await setWomenLeague(id, c.req.valid('json').womenLeague)
        if (!player) return c.json({ error: 'Player not found' }, 404)

        return c.json(player)
    })
    .post('/manual-players/:id/merge', adminAuth, jsonBody(mergePlayerSchema), async (c) => {
        const manualPlayerId = parseId(c.req.param('id'))

        if (!manualPlayerId) {
            return c.json({ error: 'Invalid id' }, 400)
        }

        const outcome = await mergeManualPlayer(manualPlayerId, c.req.valid('json').targetPlayerId)

        if (outcome === 'manual-not-found') {
            return c.json({ error: 'Manual player not found' }, 404)
        }

        if (outcome === 'target-not-found') {
            return c.json({ error: 'Target fandom player not found' }, 404)
        }

        return c.json({ success: true })
    })
    .get('/pentakills', adminAuth, declaredQuery(SEARCH_LIST_PARAMS), async (c) => {
        const { page, limit, offset } = getPagination(c)

        try {
            const { rows, patch, total } = await listPentakills({ search: c.req.query('search'), limit, offset })

            return c.json({ data: rows, patch, pagination: pagination(page, limit, total) })
        } catch (error) {
            log.error({ err: error }, 'Listing pentakills failed')
            return c.json({ error: 'Failed to fetch pentakills' }, 500)
        }
    })
    .get('/pentakill-videos', adminAuth, declaredQuery(SEARCH_LIST_PARAMS), async (c) => {
        const { page, limit, offset } = getPagination(c)

        try {
            const { rows, total } = await listPentakillVideos({ search: c.req.query('search'), limit, offset })

            return c.json({ data: rows, pagination: pagination(page, limit, total) })
        } catch (error) {
            log.error({ err: error }, 'Listing pentakill videos failed')
            return c.json({ error: 'Failed to fetch pentakill videos' }, 500)
        }
    })
    .post('/pentakill-videos', adminAuth, jsonBody(pentakillVideoSchema), async (c) => {
        return c.json(await createPentakillVideo(c.req.valid('json')), 201)
    })
    .patch('/pentakill-videos/:id', adminAuth, jsonBody(pentakillVideoSchema), async (c) => {
        const id = parseId(c.req.param('id'))

        if (!id) {
            return c.json({ error: 'Invalid id' }, 400)
        }

        const updated = await updatePentakillVideo(id, c.req.valid('json'))

        if (!updated) {
            return c.json({ error: 'Pentakill video not found' }, 404)
        }

        return c.json(updated)
    })
    .delete('/pentakill-videos/:id', adminAuth, async (c) => {
        const id = parseId(c.req.param('id'))

        if (!id) {
            return c.json({ error: 'Invalid id' }, 400)
        }

        await deletePentakillVideo(id)
        return c.json({ success: true })
    })
    .get('/seasons', adminAuth, async (c) => {
        return c.json(await getSeasons())
    })
    .post('/seasons', adminAuth, jsonBody(seasonSchema), async (c) => {
        return c.json(await createSeason(c.req.valid('json')), 201)
    })
    .patch('/seasons/:id', adminAuth, jsonBody(seasonSchema), async (c) => {
        const id = parseId(c.req.param('id'))

        if (!id) {
            return c.json({ error: 'Invalid id' }, 400)
        }

        const updated = await updateSeason(id, c.req.valid('json'))
        if (!updated) return c.json({ error: 'Season not found' }, 404)

        return c.json(updated)
    })
    .post('/splits', adminAuth, jsonBody(splitCreateSchema), async (c) => {
        return c.json(await createSplit(c.req.valid('json')), 201)
    })
    .patch('/splits/:id', adminAuth, jsonBody(splitUpdateSchema), async (c) => {
        const id = parseId(c.req.param('id'))

        if (!id) {
            return c.json({ error: 'Invalid id' }, 400)
        }

        const updated = await updateSplit(id, c.req.valid('json'))
        if (!updated) return c.json({ error: 'Split not found' }, 404)

        return c.json(updated)
    })
    .post('/splits/:id/current', adminAuth, async (c) => {
        const id = parseId(c.req.param('id'))

        if (!id) {
            return c.json({ error: 'Invalid id' }, 400)
        }

        const updated = await setCurrentSplit(id)
        if (!updated) return c.json({ error: 'Split not found' }, 404)

        return c.json(updated)
    })
    .post('/split-region-windows', adminAuth, jsonBody(regionWindowSchema), async (c) => {
        return c.json(await upsertRegionWindow(c.req.valid('json')), 201)
    })
    .patch('/split-region-windows/:id', adminAuth, jsonBody(regionWindowUpdateSchema), async (c) => {
        const id = parseId(c.req.param('id'))

        if (!id) {
            return c.json({ error: 'Invalid id' }, 400)
        }

        const updated = await updateRegionWindow(id, c.req.valid('json'))
        if (!updated) return c.json({ error: 'Window not found' }, 404)

        return c.json(updated)
    })
    .get('/profile-requests', adminAuth, declaredQuery(PROFILE_REQUEST_LIST_PARAMS), async (c) => {
        const { page, limit, offset } = getPagination(c)
        const status = c.req.query('status')
        const { rows, total } = await listProfileRequests({
            status: isProfileRequestStatus(status) ? status : undefined,
            limit,
            offset,
        })

        return c.json({ data: rows, pagination: pagination(page, limit, total) })
    })
    .patch('/profile-requests/:id', adminAuth, jsonBody(profileRequestStatusSchema), async (c) => {
        const updated = await updateProfileRequestStatus(parseId(c.req.param('id')), c.req.valid('json').status)
        if (!updated) return c.json({ error: 'Profile request not found' }, 404)

        return c.json(updated)
    })

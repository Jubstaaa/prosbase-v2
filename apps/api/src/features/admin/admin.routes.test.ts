import { afterEach, beforeEach, describe, expect, setSystemTime, spyOn, test } from 'bun:test'
import { decode } from 'hono/jwt'
import { Secret, TOTP } from 'otpauth'
import { app } from '../../index.ts'
import { TOKEN_TTL_SECONDS } from '../../lib/admin-token.ts'
import { createLogger } from '../../logger.ts'
import { createAdminToken, isAdminCodeRequired } from '../../middleware/auth.ts'
import {
    answerByStatement,
    argumentOf,
    database,
    redis,
    statementOf,
    whereParams,
    type LogSpy,
    type RecordedQuery,
} from '../../test/setup.ts'
import { adminRoutes, failedLoginLimit, SHARED_FAILED_LOGINS } from './admin.routes.ts'

const adminLog = createLogger('admin')
const rateLimitLog = createLogger('rate-limit')
let warnLog: LogSpy
let errorLog: LogSpy
let rateLimitErrorLog: LogSpy

function login(password: string, ip: string, code?: string) {
    return app.request('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
        body: JSON.stringify({ password, code }),
    })
}

async function asAdmin(path: string, init: RequestInit = {}) {
    return app.request(`/api/admin${path}`, {
        ...init,
        headers: { ...init.headers, 'Content-Type': 'application/json', Authorization: `Bearer ${await createAdminToken()}` },
    })
}

const realFetch = globalThis.fetch

beforeEach(async () => {
    // The failed-login bucket is shared by every caller, so one test would lock out the next.
    await failedLoginLimit.reset()
    redis.entries.clear()
    database.reset()
    warnLog = spyOn(adminLog, 'warn')
    errorLog = spyOn(adminLog, 'error')
    rateLimitErrorLog = spyOn(rateLimitLog, 'error')
})
afterEach(() => {
    globalThis.fetch = realFetch
    warnLog.mockRestore()
    errorLog.mockRestore()
    rateLimitErrorLog.mockRestore()
})

describe('admin auth', () => {
    test('every route except login, logout and me answers 401 without a token', async () => {
        const open = new Set(['POST /login', 'POST /logout', 'GET /me'])
        const guarded = new Set(
            adminRoutes.routes
                .filter((route) => route.method !== 'ALL')
                .map((route) => `${route.method} ${route.path}`)
                .filter((id) => !open.has(id)),
        )

        expect(guarded.size).toBeGreaterThanOrEqual(30)
        for (const id of guarded) {
            const [method, path] = id.split(' ')
            const res = await app.request(`/api/admin${path!.replace(/:\w+/g, '1')}`, { method })
            expect([id, res.status]).toEqual([id, 401])
        }
    })

    test('a wrong password is rejected and sets no cookie', async () => {
        const res = await login('wrong', '198.51.100.1')
        expect(res.status).toBe(401)
        expect(res.headers.get('Set-Cookie')).toBeNull()
    })

    test('the right password sets an HttpOnly SameSite cookie', async () => {
        const res = await login('correct horse battery staple', '198.51.100.2')
        expect(res.status).toBe(200)
        expect(res.headers.get('Set-Cookie')).toMatch(/admin_token=.+; .*HttpOnly.*SameSite=Lax/)
    })

    test('the sixth attempt from one address is limited', async () => {
        const statuses = []
        for (let attempt = 0; attempt < 6; attempt++) statuses.push((await login('guess', '198.51.100.3')).status)
        expect(statuses).toEqual([401, 401, 401, 401, 401, 429])
    })

    // Regression: the only limit was keyed on CF-Connecting-IP, which a client that reaches
    // the origin directly can set, so every guess got a fresh bucket.
    test('rotating CF-Connecting-IP does not buy more attempts', async () => {
        const statuses = []
        for (let attempt = 0; attempt <= SHARED_FAILED_LOGINS; attempt++)
            statuses.push((await login(`guess-${attempt}`, `203.0.${Math.floor(attempt / 200)}.${attempt % 200}`)).status)

        expect(statuses.slice(0, SHARED_FAILED_LOGINS)).toEqual(Array<number>(SHARED_FAILED_LOGINS).fill(401))
        expect(statuses[SHARED_FAILED_LOGINS]).toBe(429)
        expect((await login('correct horse battery staple', '203.0.113.200')).status).toBe(429)
    })

    test('successful logins do not use up the shared allowance', async () => {
        for (let attempt = 0; attempt < SHARED_FAILED_LOGINS + 5; attempt++) {
            expect((await login('correct horse battery staple', `192.0.${Math.floor(attempt / 200)}.${attempt % 200}`)).status).toBe(200)
        }
    })

    // Only a wrong password spends the allowance everyone shares: malformed requests cost an
    // attacker nothing to send and say nothing about the password.
    test('malformed login requests do not use up the shared allowance', async () => {
        for (let attempt = 0; attempt < SHARED_FAILED_LOGINS + 5; attempt++) {
            const res = await app.request('/api/admin/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': `198.18.${Math.floor(attempt / 200)}.${attempt % 200}` },
                body: '{"password":',
            })
            expect(res.status).toBe(400)
        }

        expect((await login('correct horse battery staple', '198.51.100.250')).status).toBe(200)
    })

    // TOTP is optional and off in production, so the limiters are all that stand between the
    // password and unlimited guessing: losing their counters must not lift them.
    test('login is refused while the rate-limit store is unreachable', async () => {
        const outage = spyOn(redis, 'evalsha').mockRejectedValue(new Error('redis down'))
        try {
            const res = await login('correct horse battery staple', '198.51.100.9')

            expect(res.status).toBe(429)
            expect(await res.json()).toEqual({ error: 'Too many login attempts. Please try again later.' })
            // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- bun-types types asymmetric matchers as any
            expect(rateLimitErrorLog).toHaveBeenCalledWith(expect.objectContaining({ err: expect.any(Error) }), expect.any(String))
        } finally {
            outage.mockRestore()
            await login('correct horse battery staple', '198.51.100.9')
        }
    })

    test('a failed login is logged with the address it claimed', async () => {
        await login('wrong', '198.51.100.7')

        expect(warnLog).toHaveBeenCalledWith({ address: '198.51.100.7' }, expect.stringContaining('198.51.100.7'))
    })
})

describe('admin second factor secret', () => {
    afterEach(() => {
        delete process.env.ADMIN_TOTP_SECRET
    })

    test('a secret shorter than 16 bytes is refused, since it would be guessable', () => {
        process.env.ADMIN_TOTP_SECRET = 'A'
        expect(() => isAdminCodeRequired()).toThrow('at least 16 bytes')
        process.env.ADMIN_TOTP_SECRET = ' '
        expect(() => isAdminCodeRequired()).toThrow('at least 16 bytes')
    })

    test('a 20-byte secret is accepted', () => {
        process.env.ADMIN_TOTP_SECRET = new Secret({ size: 20 }).base32
        expect(isAdminCodeRequired()).toBe(true)
    })
})

describe('admin second factor', () => {
    const secret = new Secret({ size: 20 })
    const authenticator = new TOTP({ secret })

    beforeEach(() => {
        process.env.ADMIN_TOTP_SECRET = secret.base32
    })
    afterEach(() => {
        delete process.env.ADMIN_TOTP_SECRET
    })

    test('without a secret configured the password alone logs in and /me asks for no code', async () => {
        delete process.env.ADMIN_TOTP_SECRET

        expect((await login('correct horse battery staple', '198.51.100.20')).status).toBe(200)
        expect(await (await app.request('/api/admin/me')).json()).toEqual({ authenticated: false, codeRequired: false })
    })

    test('/me tells the login form to ask for a code', async () => {
        expect(await (await app.request('/api/admin/me')).json()).toEqual({ authenticated: false, codeRequired: true })
    })

    test('the right password without a code is rejected and sets no cookie', async () => {
        const res = await login('correct horse battery staple', '198.51.100.21')

        expect(res.status).toBe(401)
        expect(await res.json()).toEqual({ error: 'Invalid password or code' })
        expect(res.headers.get('Set-Cookie')).toBeNull()
    })

    test('the right password with the current code logs in', async () => {
        const res = await login('correct horse battery staple', '198.51.100.22', authenticator.generate())

        expect(res.status).toBe(200)
        expect(res.headers.get('Set-Cookie')).toMatch(/admin_token=/)
    })

    test('a code from the previous period is still accepted for clock drift', async () => {
        const code = authenticator.generate({ timestamp: Date.now() - 30_000 })

        expect((await login('correct horse battery staple', '198.51.100.23', code)).status).toBe(200)
    })

    test('a code from two minutes ago is rejected', async () => {
        const code = authenticator.generate({ timestamp: Date.now() - 120_000 })

        expect((await login('correct horse battery staple', '198.51.100.24', code)).status).toBe(401)
    })

    test('a code works once, so an intercepted one cannot be replayed', async () => {
        const code = authenticator.generate()

        expect((await login('correct horse battery staple', '198.51.100.25', code)).status).toBe(200)
        expect((await login('correct horse battery staple', '198.51.100.26', code)).status).toBe(401)
    })

    test('after ten wrong codes even the right code is refused for the window, and each is logged', async () => {
        for (let attempt = 0; attempt < 10; attempt++) {
            expect((await login('correct horse battery staple', `198.51.101.${attempt}`, '000000')).status).toBe(401)
        }

        const res = await login('correct horse battery staple', '198.51.101.50', authenticator.generate())
        expect(res.status).toBe(429)
        expect(errorLog).toHaveBeenCalledWith(expect.anything(), expect.stringContaining('Right password with a wrong code'))
    })

    // Regression: the lock was read before any attempt was counted, so a burst sent at once
    // passed the check together and got more than ten guesses.
    test('a burst of simultaneous guesses still gets only ten', async () => {
        const guesses = Array.from({ length: 15 }, (_, attempt) => login('correct horse battery staple', `198.51.102.${attempt}`, '000000'))
        const lastIsRight = login('correct horse battery staple', '198.51.102.99', authenticator.generate())

        const statuses = (await Promise.all([...guesses, lastIsRight])).map((res) => res.status)

        expect(statuses.at(-1)).toBe(401)
    })

    test('a successful login does not count toward the lock', async () => {
        for (let attempt = 0; attempt < 8; attempt++) await login('correct horse battery staple', `198.51.103.${attempt}`, '000000')

        expect((await login('correct horse battery staple', '198.51.103.50', authenticator.generate())).status).toBe(200)
        expect((await login('correct horse battery staple', '198.51.103.51', '000000')).status).toBe(401)
        const previousCode = authenticator.generate({ timestamp: Date.now() - 30_000 })
        expect((await login('correct horse battery staple', '198.51.103.52', previousCode)).status).toBe(200)
    })

    test('a wrong password does not use up the code', async () => {
        const code = authenticator.generate()

        expect((await login('wrong', '198.51.100.27', code)).status).toBe(401)
        expect((await login('correct horse battery staple', '198.51.100.28', code)).status).toBe(200)
    })
})

describe('admin logout', () => {
    const logout = (headers: Record<string, string>) => app.request('/api/admin/logout', { method: 'POST', headers })
    const seasons = (token: string) => app.request('/api/admin/seasons', { headers: { Authorization: `Bearer ${token}` } })

    beforeEach(() => {
        database.query = () => Promise.resolve([])
    })

    // Regression: logout only deleted the cookie, so a copied token kept working until it
    // expired a week later.
    test('a token stops working after logout, as a cookie and as a bearer token', async () => {
        const token = await createAdminToken()
        expect((await seasons(token)).status).toBe(200)

        const res = await logout({ Cookie: `admin_token=${token}` })

        expect(res.status).toBe(200)
        expect(res.headers.get('Set-Cookie')).toMatch(/admin_token=;/)
        expect((await seasons(token)).status).toBe(401)
        const me = await app.request('/api/admin/me', { headers: { Cookie: `admin_token=${token}` } })
        expect(await me.json()).toEqual({ authenticated: false, codeRequired: false })
    })

    // Regression: revocation ran before the cookie was cleared, so a Redis failure answered
    // 500 and left the browser logged in while the dashboard behaved as if it had logged out.
    test('a failed revocation still logs this browser out and says so', async () => {
        const token = await createAdminToken()
        const failingSet = spyOn(redis, 'set').mockRejectedValue(new Error('OOM command not allowed'))

        const res = await logout({ Cookie: `admin_token=${token}` })

        failingSet.mockRestore()
        expect(res.status).toBe(503)
        expect(res.headers.get('Set-Cookie')).toMatch(/admin_token=;/)
    })

    test('the desktop can log out its bearer token', async () => {
        const token = await createAdminToken()

        await logout({ Authorization: `Bearer ${token}` })

        expect((await seasons(token)).status).toBe(401)
    })

    test('other sessions stay logged in', async () => {
        const first = await createAdminToken()
        const second = await createAdminToken()

        await logout({ Cookie: `admin_token=${first}` })

        expect((await seasons(second)).status).toBe(200)
    })

    test('revocation is keyed by the token id and lasts as long as the token would have', async () => {
        const token = await createAdminToken()
        const { jti, exp } = decode(token).payload as { jti: string; exp: number }
        const set = spyOn(redis, 'set')

        await logout({ Authorization: `Bearer ${token}` })

        const calls = [...set.mock.calls]
        set.mockRestore()
        expect(calls).toEqual([[`admin:revoked:${jti}`, '1', 'EX', expect.any(Number)]])
        const ttl = calls[0]![3] as number
        expect(ttl).toBeGreaterThan(0)
        expect(ttl).toBeLessThanOrEqual(exp - Math.floor(Date.now() / 1000))
    })

    test('an expired token is refused', async () => {
        const token = await createAdminToken()
        setSystemTime(Date.now() + (TOKEN_TTL_SECONDS + 1) * 1000)
        try {
            const res = await seasons(token)

            expect(res.status).toBe(401)
            expect(await res.json()).toEqual({ error: 'Invalid or expired token' })
        } finally {
            setSystemTime()
        }
    })

    // The revocation list is on the Redis that must never fill up, so only tokens we
    // signed may add to it.
    test('logging out without a valid token stores nothing', async () => {
        expect((await logout({})).status).toBe(200)
        expect((await logout({ Cookie: 'admin_token=not-a-token' })).status).toBe(200)

        expect(redis.entries.size).toBe(0)
    })
})

describe('POST /api/admin/summoners/fetch', () => {
    const riotFails = (status: number, statusText = '') => {
        globalThis.fetch = (() => Promise.resolve(Response.json({}, { status, statusText }))) as unknown as typeof fetch
    }
    const fetchSummoner = (body: object) => asAdmin('/summoners/fetch', { method: 'POST', body: JSON.stringify(body) })
    const hide = { gameName: 'Hide on bush', tagLine: 'KR1', region: 'KR' }

    test('an unknown Riot ID is a 404', async () => {
        riotFails(404)

        expect((await fetchSummoner(hide)).status).toBe(404)
    })

    // Regression: the 404 check was message.includes('404').
    test('a Riot failure that merely mentions 404 is a 502', async () => {
        riotFails(500, 'Request failed for match 4041')

        expect((await fetchSummoner(hide)).status).toBe(502)
    })

    test.each([
        { ...hide, region: 'atlantis' },
        { ...hide, tagLine: 'x/../../lol/status/v4' },
        { ...hide, gameName: 'a?b' },
    ])('rejects %j before Riot is asked', async (body) => {
        let asked = false
        globalThis.fetch = (() => {
            asked = true
            return Promise.resolve(Response.json({}))
        }) as unknown as typeof fetch

        expect((await fetchSummoner(body)).status).toBe(400)
        expect(asked).toBe(false)
    })
})

describe('DELETE /api/admin/summoners/:puuid', () => {
    test('deletes the summoner', async () => {
        database.query = () => Promise.resolve([])

        const res = await asAdmin('/summoners/p', { method: 'DELETE' })

        expect(res.status).toBe(200)
        expect(await res.json()).toEqual({ success: true })
    })

    // Regression: a row elsewhere that still referenced the summoner turned the delete
    // into a 500 with no explanation.
    test('a summoner that other rows still reference is a 409 with a reason', async () => {
        database.query = () => {
            const violation = Object.assign(new Error('violates foreign key constraint'), { code: '23503' })
            return Promise.reject(new Error('Failed query: delete from "summoners"', { cause: violation }))
        }

        const res = await asAdmin('/summoners/p', { method: 'DELETE' })

        expect(res.status).toBe(409)
        expect(((await res.json()) as { error: string }).error).toContain('still referenced')
    })

    test('any other database failure is still a 500', async () => {
        database.query = () => Promise.reject(new Error('connection refused'))

        expect((await asAdmin('/summoners/p', { method: 'DELETE' })).status).toBe(500)
    })
})

describe('POST /api/admin/manual-players', () => {
    test('assigns the accounts listed by puuid', async () => {
        const asked = answerByStatement({
            execute: () => [],
            'select players': () => [{ nextId: -1 }],
            'query players': () => [],
            'insert players': (query) => [argumentOf(query, 'values')],
            'delete player_nationalities': () => [],
            'delete player_social_links': () => [],
            'update summoners': () => [],
        })

        const res = await asAdmin('/manual-players', { method: 'POST', body: JSON.stringify({ rosterName: 'Faker', puuids: ['puuid-a'] }) })

        expect(res.status).toBe(201)
        expect(asked.filter((query) => statementOf(query) === 'update summoners').map(whereParams)).toEqual([['puuid-a']])
    })

    // Regression: a dashboard tab from before the rename sent summonerIds, zod dropped it, and
    // the update read the missing list as "no accounts" and unlinked every one with a 200.
    test('a body with a field the schema does not know is a 400 before the database is asked', async () => {
        database.query = () => Promise.resolve([])
        const body = JSON.stringify({ rosterName: 'Faker', summonerIds: ['puuid-a'] })

        for (const [method, path] of [
            ['POST', '/manual-players'],
            ['PATCH', '/manual-players/-3'],
        ] as const) {
            const res = await asAdmin(path, { method, body })

            expect([method, res.status]).toEqual([method, 400])
            expect(await res.json()).toEqual({ error: 'Unknown fields: summonerIds' })
        }
        expect(database.queries).toBe(0)
    })
})

describe('PATCH /api/admin/manual-players/:id', () => {
    function answerUpdate(assigned: string[]) {
        return answerByStatement({
            'query players': (query) => (query.path.at(-1) === 'findFirst' ? { id: -3 } : []),
            execute: () => [],
            'update players': (query) => [{ id: -3, ...(argumentOf(query, 'set') as object) }],
            'query summoners': () => assigned.map((id) => ({ id })),
            'update summoners': () => [],
            'delete player_nationalities': () => [],
            'delete player_social_links': () => [],
        })
    }
    const accountWrites = (asked: RecordedQuery[]) =>
        asked
            .filter((query) => statementOf(query) === 'update summoners')
            .map((query) => [(argumentOf(query, 'set') as { playerId: unknown }).playerId, whereParams(query)])
    const update = (body: object) => asAdmin('/manual-players/-3', { method: 'PATCH', body: JSON.stringify(body) })

    test('leaves the accounts alone when the body does not list them', async () => {
        const asked = answerUpdate(['old-a'])

        expect((await update({ rosterName: 'Faker' })).status).toBe(200)
        expect(accountWrites(asked)).toEqual([])
    })

    test('an empty list releases every account', async () => {
        const asked = answerUpdate(['old-a', 'old-b'])

        expect((await update({ rosterName: 'Faker', puuids: [] })).status).toBe(200)
        expect(accountWrites(asked)).toEqual([[null, ['old-a', 'old-b']]])
    })
})

describe('admin input validation', () => {
    beforeEach(() => {
        database.query = () => Promise.resolve([])
    })

    // Regression: a non-numeric id became 0 and the profile request update answered 404, and
    // the other routes each repeated their own check.
    test('a numeric id that is not a positive integer is a 400 before the database is asked', async () => {
        const requests = [
            ['PATCH', '/profile-requests/abc', { status: 'done' }],
            ['DELETE', '/manual-players/1.5', undefined],
            ['DELETE', '/pentakill-videos/0', undefined],
            ['POST', '/splits/-2/current', undefined],
        ] as const

        for (const [method, path, body] of requests) {
            const res = await asAdmin(path, { method, body: body && JSON.stringify(body) })

            expect([path, res.status]).toEqual([path, 400])
            expect(await res.json()).toEqual({ error: 'Invalid id' })
        }
        expect(database.queries).toBe(0)
    })

    // Regression: manual players get negative ids, and the positive-id check answered 400 to
    // every edit, delete and merge of one.
    test('the manual player routes take the negative ids manual players have, and only those', async () => {
        database.query = (query) => Promise.resolve(query.path.at(-1) === 'findFirst' ? undefined : [])
        const requests = [
            ['PATCH', '/manual-players/%s', { rosterName: 'Faker' }],
            ['DELETE', '/manual-players/%s', undefined],
            ['POST', '/manual-players/%s/merge', { targetPlayerId: 7 }],
        ] as const

        for (const [method, path, body] of requests) {
            const send = (id: string) => asAdmin(path.replace('%s', id), { method, body: body && JSON.stringify(body) })

            expect([method, path, (await send('-3')).status]).toEqual([method, path, 404])
            expect([method, path, (await send('3')).status]).toEqual([method, path, 400])
            expect([method, path, (await send('0')).status]).toEqual([method, path, 400])
        }
    })

    // The women's league flag is shown for every player in the dashboard, manual (negative id)
    // and Leaguepedia (positive id) alike.
    test('the women league toggle takes both manual and Leaguepedia player ids', async () => {
        database.query = () => Promise.resolve([])
        const send = (id: string) =>
            asAdmin(`/players/${id}/women-league`, { method: 'PATCH', body: JSON.stringify({ womenLeague: true }) })

        expect((await send('-3')).status).toBe(404)
        expect((await send('3')).status).toBe(404)
        expect((await send('0')).status).toBe(400)
    })

    test('a malformed list query is answered with the default page, not an error', async () => {
        database.query = (query) => Promise.resolve(query.path.includes('select') ? [{ count: 0 }] : [])

        const res = await asAdmin('/profile-requests?page=abc&limit=1.5&status=nonsense')

        expect(res.status).toBe(200)
        expect(((await res.json()) as { meta: unknown }).meta).toEqual({
            page: 1,
            limit: 1,
            total: 0,
            totalPages: 0,
            hasNextPage: false,
            hasPrevPage: false,
        })
    })

    // The dashboard's tables page the same way the public lists do, so one client type reads both.
    test('every paged list answers with the public { data, meta } page shape', async () => {
        database.query = (query) => Promise.resolve(query.path.includes('select') ? [{ count: 41, total: 41 }] : [])

        for (const path of ['/summoners', '/manual-players', '/pentakills', '/pentakill-videos', '/profile-requests']) {
            const body = (await (await asAdmin(`${path}?page=2&limit=20`)).json()) as Record<string, unknown>

            expect([path, Object.keys(body).filter((key) => key !== 'patch')]).toEqual([path, ['data', 'meta']])
            expect([path, body.meta]).toEqual([
                path,
                { page: 2, limit: 20, total: 41, totalPages: 3, hasNextPage: true, hasPrevPage: true },
            ])
        }
    })

    test('adding a summoner in a region that does not exist is a 400', async () => {
        const res = await asAdmin('/summoners', {
            method: 'POST',
            body: JSON.stringify({ puuid: 'p', gameName: 'Faker', tagLine: 'KR1', region: 'XX' }),
        })

        expect(res.status).toBe(400)
        expect(database.queries).toBe(0)
    })
})

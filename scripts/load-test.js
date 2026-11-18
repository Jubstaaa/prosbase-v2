// k6 load test for ad-traffic readiness.
//
//   docker run --rm -i -e BASE_URL=https://example.com -e MODE=edge grafana/k6 run - < scripts/load-test.js
//
// MODE=edge   (default) real visitor URLs with ad click ids: measures what Cloudflare absorbs.
// MODE=origin adds a random query param so every API request misses Cloudflare. It does NOT
//             bypass the API's Redis cache any more (cache keys ignore unknown params), so the
//             numbers include cache hits. HTML still hits the edge, since a Cloudflare rewrite
//             strips query strings from documents. Run it off-peak.
// BASE_URL is required: the target is never implied, so a bare run cannot hit production.
// PEAK_VUS and HOLD override the peak concurrency and plateau length.
import http from 'k6/http'
import { check, sleep } from 'k6'

const BASE_URL = __ENV.BASE_URL
if (!BASE_URL) throw new Error('BASE_URL is required, e.g. -e BASE_URL=https://example.com')
const MODE = __ENV.MODE || 'edge'
const PEAK_VUS = Number(__ENV.PEAK_VUS || 100)
const HOLD = __ENV.HOLD || '3m'

const LANDING_PAGES = ['/', '/esports', '/probuilds', '/pros', '/leaderboards', '/champions', '/streams']
const PAGE_APIS = ['/api/leaderboard', '/api/probuilds', '/api/streams', '/api/esports/schedule', '/api/players?limit=50']

export const options = {
    scenarios: {
        visitors: {
            executor: 'ramping-vus',
            stages: [
                { duration: '1m', target: Math.round(PEAK_VUS / 4) },
                { duration: '2m', target: PEAK_VUS },
                { duration: HOLD, target: PEAK_VUS },
                { duration: '1m', target: 0 },
            ],
        },
    },
    thresholds: {
        http_req_failed: [{ threshold: 'rate<0.01', abortOnFail: MODE === 'origin' }],
        http_req_duration: ['p(95)<1500'],
    },
}

export function setup() {
    const res = http.get(`${BASE_URL}/api/players?limit=100`)
    const slugs = (res.json('data') || []).map((p) => p.slug).filter(Boolean)
    return { slugs }
}

function pick(list) {
    return list[Math.floor(Math.random() * list.length)]
}

function withQuery(path, key, value) {
    return `${path}${path.includes('?') ? '&' : '?'}${key}=${value}`
}

function url(path, isPage) {
    const id = `${__VU}-${__ITER}-${Math.random().toString(36).slice(2, 8)}`
    if (MODE === 'origin') return `${BASE_URL}${withQuery(path, '_lt', id)}`
    return `${BASE_URL}${isPage ? withQuery(path, 'fbclid', id) : path}`
}

export default function (data) {
    const page = Math.random() < 0.3 && data.slugs.length ? `/player/${pick(data.slugs)}` : pick(LANDING_PAGES)
    const html = http.get(url(page, true), { tags: { kind: 'html' } })
    check(html, { 'html 200': (r) => r.status === 200 })

    const apis = page.startsWith('/player/')
        ? [`/api/players/${page.split('/')[2]}`, `/api/players/${page.split('/')[2]}/overview`]
        : [pick(PAGE_APIS)]
    const responses = http.batch(apis.map((p) => ['GET', url(p, false), null, { tags: { kind: 'api' } }]))
    for (const r of responses) check(r, { 'api 200': (res) => res.status === 200 })

    sleep(2 + Math.random() * 6)
}

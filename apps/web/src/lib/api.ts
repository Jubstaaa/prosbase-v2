const BASE_URL = '/api'

async function request<T>(path: string, params?: Record<string, string | number | undefined>): Promise<T> {
    const url = new URL(path, window.location.origin)
    url.pathname = `${BASE_URL}${path}`

    if (params) {
        for (const [key, value] of Object.entries(params)) {
            if (value !== undefined && value !== '') {
                url.searchParams.set(key, String(value))
            }
        }
    }

    const res = await fetch(url.toString())
    if (!res.ok) throw new Error(`API error: ${res.status}`)
    return res.json()
}

export const api = {
    leaderboard: (params?: Record<string, string | number | undefined>) =>
        request<any[]>('/leaderboard', params),

    players: (params?: Record<string, string | number | undefined>) =>
        request<any[]>('/players', params),

    player: (slug: string) =>
        request<any>(`/players/${slug}`),

    playerRecords: (slug: string) =>
        request<any>(`/players/${slug}/records`),

    probuilds: (params?: Record<string, string | number | undefined>) =>
        request<any[]>('/probuilds', params),

    probuildDetail: (matchId: string, summonerId: number) =>
        request<any>(`/probuilds/${matchId}/${summonerId}`),

    streams: () =>
        request<any[]>('/streams'),

    liveGames: () =>
        request<any[]>('/live'),

    search: (q: string) =>
        request<any>('/search', { q }),

    champions: () =>
        request<any[]>('/champions'),

    items: () =>
        request<any[]>('/items'),

    runes: () =>
        request<any[]>('/runes'),

    regions: () =>
        request<any[]>('/regions'),

    countries: () =>
        request<any[]>('/countries'),

    leagues: () =>
        request<any[]>('/leagues'),

    teams: () =>
        request<any[]>('/teams'),

    seasons: () =>
        request<any[]>('/seasons'),

    ranks: () =>
        request<any[]>('/ranks'),

    patches: () =>
        request<string[]>('/patches'),
}

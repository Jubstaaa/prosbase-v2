const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api'

export const api = {
    // Pro Players
    players: (params: any) => {
        const q = new URLSearchParams(params).toString()
        return fetch(`${API_URL}/players?${q}`).then(res => res.json())
    },
    player: (slug: string) => fetch(`${API_URL}/players/${slug}`).then(res => res.json()),

    // Teams & Leagues
    leagues: (params?: any) => {
        const q = params ? new URLSearchParams(params).toString() : ''
        return fetch(`${API_URL}/leagues${q ? `?${q}` : ''}`).then(res => res.json())
    },
    league: (slug: string) => fetch(`${API_URL}/leagues/${slug}`).then(res => res.json()),
    teams: (params?: any) => {
        const q = params ? new URLSearchParams(params).toString() : ''
        return fetch(`${API_URL}/teams${q ? `?${q}` : ''}`).then(res => res.json())
    },
    team: (slug: string) => fetch(`${API_URL}/teams/${slug}`).then(res => res.json()),

    // Live Game
    liveGame: (region: string, gameName: string, tagLine: string) =>
        fetch(`${API_URL}/live/check?gameName=${encodeURIComponent(gameName)}&tagLine=${encodeURIComponent(tagLine)}&region=${region}`).then(res => res.json()),
    playerLiveGame: (slug: string) =>
        fetch(`${API_URL}/live/player/${slug}`).then(res => res.json()),

    // Leaderboard & Search
    leaderboard: (params: any) => {
        const q = new URLSearchParams(params).toString()
        return fetch(`${API_URL}/leaderboard?${q}`).then(res => res.json())
    },
    ghosts: (params: any) => {
        const q = new URLSearchParams(params).toString()
        return fetch(`${API_URL}/ghosts?${q}`).then(res => res.json())
    },
    streams: (params?: any) => {
        const q = params ? new URLSearchParams(params).toString() : ''
        return fetch(`${API_URL}/streams${q ? `?${q}` : ''}`).then(res => res.json())
    },
    search: (query: string) => fetch(`${API_URL}/search?q=${query}`).then(res => res.json()),

    // Probuilds
    probuilds: (params: any) => {
        const q = new URLSearchParams(params).toString()
        return fetch(`${API_URL}/probuilds?${q}`).then(res => res.json())
    },
    probuildDetail: (matchId: string) =>
        fetch(`${API_URL}/probuilds/${matchId}`).then(res => res.json()),
}

export interface ManualPlayer {
    id: number
    source: 'manual' | 'fandom'
    rosterName: string
    realName: string | null
    slug: string
    role: string | null
    teamId: number | null
    birthdate: string | null
    photo: string | null
    womenLeague: boolean | null
    team: { id: number; name: string; logo: string | null } | null
    nationalities: Array<{ countryCode: string }>
    socialLinks: Array<{ id: number; platform: string; link: string }>
    summoners: Array<{ id: string; gameName: string; tagLine: string; region: string }>
}

export type SourceFilter = 'manual' | 'fandom' | 'all'
export type AccountsFilter = '' | 'with' | 'without'

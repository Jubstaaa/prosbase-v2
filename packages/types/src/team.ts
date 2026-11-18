export interface Team {
    id: number
    name: string | null
    shortName: string | null
    slug: string
    teamRegionId: number | null
    teamDescription: string | null
    logo: string | null
    leaguepediaId: number | null
    isDisbanded: boolean
    createdAt: Date
    updatedAt: Date | null
}

export interface League {
    id: number
    name: string | null
    slug: string
    logo: string | null
    order: number
}

export interface Champion {
    id: number
    slug: string | null
    name: string
    image: string | null
    class: string | null
}

export interface Item {
    id: number
    name: string
    description: string
    image: string | null
}

export interface Rank {
    id: string
    name: string | null
    order: number | null
}

export interface Season {
    id: number
    name: string | null
    order: number | null
}

export interface Split {
    id: number
    name: string | null
    order: number | null
    seasonId: number
    currentSplit: boolean
}

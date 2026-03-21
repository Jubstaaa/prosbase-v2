export interface Champion {
    id: number
    slug: string | null
    name: string
    image: string | null
    class: string | null
}

export interface ChampionSkill {
    id: number
    image: string | null
    championId: number
}

export interface Item {
    id: number
    name: string
    description: string
    image: string | null
}

export interface Rune {
    id: number
    name: string
    image: string | null
    color: string | null
}

export interface Perk {
    id: number
    runeId: number | null
    image: string | null
    order: number | null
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

import type { SearchResults } from '@prosbase/types'

export interface CommandPaletteProps {
    isOpen: boolean
    onClose: () => void
}

export type CommandPaletteGroup = 'players' | 'teams' | 'leagues' | 'champions' | 'summoners'

export interface CommandPaletteItem {
    id: string
    group: CommandPaletteGroup
    to: string
    label: string
    hint: string | null
    image: string | null
    fallbackIcon: 'pros' | 'teams' | 'leagues' | 'champions' | 'ghosts'
}

export interface CommandPaletteSection {
    group: CommandPaletteGroup
    title: string
    items: CommandPaletteItem[]
}

export type CommandPaletteResults = SearchResults

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useDebounce } from 'use-debounce'
import { api } from '@/lib/api.ts'
import { getChampionIcon, getProfileIconUrl } from '@/lib/ddragon.ts'
import { cn, getPlayerImage, getTeamLogo, roleLabel } from '@/lib/utils.ts'
import { Icon } from './icons.tsx'
import type { CommandPaletteItem, CommandPaletteProps, CommandPaletteSection } from './command-palette.types.ts'

const MIN_QUERY_LENGTH = 2
const DEBOUNCE_MS = 250

const GROUP_TITLES: Record<CommandPaletteSection['group'], string> = {
    players: 'Players',
    teams: 'Teams',
    leagues: 'Leagues',
    champions: 'Champions',
    summoners: 'Riot IDs',
}

// Mounted only while open, so every opening starts from an empty query.
export function CommandPalette({ isOpen, onClose }: CommandPaletteProps) {
    if (!isOpen) return null

    return <CommandPaletteDialog onClose={onClose} />
}

function CommandPaletteDialog({ onClose }: Pick<CommandPaletteProps, 'onClose'>) {
    const navigate = useNavigate()

    const [query, setQuery] = useState('')
    const [activeIndex, setActiveIndex] = useState(0)
    const listRef = useRef<HTMLDivElement | null>(null)

    const [debouncedQuery] = useDebounce(query.trim(), DEBOUNCE_MS)
    const [highlightedQuery, setHighlightedQuery] = useState(debouncedQuery)
    if (highlightedQuery !== debouncedQuery) {
        setHighlightedQuery(debouncedQuery)
        setActiveIndex(0)
    }
    const isSearchable = debouncedQuery.length >= MIN_QUERY_LENGTH

    const { data: results, isFetching } = useQuery({
        queryKey: ['search', debouncedQuery],
        queryFn: () => api.search(debouncedQuery),
        enabled: isSearchable,
        placeholderData: previous => previous,
    })

    const sections = useMemo<CommandPaletteSection[]>(() => {
        if (!results) return []

        const built: CommandPaletteSection[] = [
            {
                group: 'players',
                title: GROUP_TITLES.players,
                items: results.players.map(player => ({
                    id: `player-${player.id}`,
                    group: 'players' as const,
                    to: `/player/${player.slug}`,
                    label: player.rosterName || player.realName || 'Unknown',
                    hint: player.team?.name ?? (player.role ? roleLabel(player.role) : null),
                    image: getPlayerImage(player.photo),
                    fallbackIcon: 'pros' as const,
                })),
            },
            {
                group: 'teams',
                title: GROUP_TITLES.teams,
                items: results.teams.map(team => ({
                    id: `team-${team.id}`,
                    group: 'teams' as const,
                    to: `/teams/${team.slug}`,
                    label: team.name,
                    hint: team.shortName,
                    image: team.logo ? getTeamLogo(team.logo) : null,
                    fallbackIcon: 'teams' as const,
                })),
            },
            {
                group: 'leagues',
                title: GROUP_TITLES.leagues,
                items: results.leagues.map(league => ({
                    id: `league-${league.id}`,
                    group: 'leagues' as const,
                    to: `/leagues/${league.slug}`,
                    label: league.name,
                    hint: league.shortName,
                    image: null,
                    fallbackIcon: 'leagues' as const,
                })),
            },
            {
                group: 'summoners',
                title: GROUP_TITLES.summoners,
                items: results.summoners.map(summoner => ({
                    id: `summoner-${summoner.id}`,
                    group: 'summoners' as const,
                    // An account matched to a pro leads to that pro; an unclaimed one leads
                    // to the form for reporting who it belongs to.
                    to: summoner.player
                        ? `/player/${summoner.player.slug}`
                        : `/create-profile?ghost_name=${encodeURIComponent(`${summoner.gameName}#${summoner.tagLine}`)}`,
                    label: `${summoner.gameName}#${summoner.tagLine}`,
                    hint: summoner.previousName
                        ? `formerly ${summoner.previousName} · ${summoner.region}`
                        : summoner.player?.rosterName ?? [summoner.rank, summoner.region].filter(Boolean).join(' · '),
                    image: summoner.profileIcon ? getProfileIconUrl(summoner.profileIcon) : null,
                    fallbackIcon: 'ghosts' as const,
                })),
            },
            {
                group: 'champions',
                title: GROUP_TITLES.champions,
                items: results.champions.map(champion => ({
                    id: `champion-${champion.id}`,
                    group: 'champions' as const,
                    to: `/champions/${champion.id}`,
                    label: champion.name,
                    hint: champion.title,
                    image: getChampionIcon(`${champion.id}.png`),
                    fallbackIcon: 'champions' as const,
                })),
            },
        ]

        return built.filter(section => section.items.length > 0)
    }, [results])

    // Keyboard navigation walks one flat list, so section boundaries don't matter.
    const flatItems = useMemo(() => sections.flatMap(section => section.items), [sections])

    const handleSelect = useCallback((item: CommandPaletteItem) => {
        void navigate(item.to)
        onClose()
    }, [navigate, onClose])

    const handleKeyDown = useCallback((event: React.KeyboardEvent) => {
        if (event.key === 'Escape') {
            event.preventDefault()
            onClose()
            return
        }
        if (flatItems.length === 0) return

        if (event.key === 'ArrowDown') {
            event.preventDefault()
            setActiveIndex(current => (current + 1) % flatItems.length)
        } else if (event.key === 'ArrowUp') {
            event.preventDefault()
            setActiveIndex(current => (current - 1 + flatItems.length) % flatItems.length)
        } else if (event.key === 'Enter') {
            event.preventDefault()
            const item = flatItems[activeIndex]
            if (item) handleSelect(item)
        }
    }, [flatItems, activeIndex, handleSelect, onClose])

    useEffect(() => {
        listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
    }, [activeIndex])

    const showEmpty = isSearchable && !isFetching && sections.length === 0

    return (
        <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[10vh]">
            <button
                type="button"
                aria-label="Close search"
                className="absolute inset-0 bg-black/70 backdrop-blur-sm"
                onClick={onClose}
            />

            <div
                role="dialog"
                aria-modal="true"
                aria-label="Search Prosbase"
                className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-white/10 bg-pb-graydark shadow-2xl"
                onKeyDown={handleKeyDown}
            >
                <div className="flex items-center gap-3 border-b border-white/5 px-4">
                    <span className="text-white/30">
                        <Icon type="search" className="h-5 w-5" />
                    </span>
                    <input
                        autoFocus
                        type="text"
                        placeholder="Search players, teams, leagues, champions..."
                        className="h-14 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/30"
                        value={query}
                        onChange={event => setQuery(event.target.value)}
                    />
                    {isFetching && (
                        <div className="h-4 w-4 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
                    )}
                    <kbd className="hidden rounded-md border border-white/10 px-1.5 py-0.5 text-[10px] font-medium text-white/30 sm:block">
                        ESC
                    </kbd>
                </div>

                <div ref={listRef} className="max-h-[60vh] overflow-y-auto p-2">
                    {!isSearchable && (
                        <p className="px-3 py-8 text-center text-xs text-white/30">
                            Type at least {MIN_QUERY_LENGTH} characters to search
                        </p>
                    )}

                    {showEmpty && (
                        <p className="px-3 py-8 text-center text-xs text-white/30">
                            No results for &ldquo;{debouncedQuery}&rdquo;
                        </p>
                    )}

                    {sections.map(section => (
                        <section key={section.group} className="mb-1">
                            <h3 className="px-3 py-2 text-[10px] font-black uppercase tracking-[0.2em] text-white/25">
                                {section.title}
                            </h3>
                            {section.items.map(item => {
                                const index = flatItems.indexOf(item)
                                const isActive = index === activeIndex

                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        data-active={isActive}
                                        className={cn(
                                            'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors',
                                            isActive ? 'bg-brand-500/15' : 'hover:bg-white/5',
                                        )}
                                        onClick={() => handleSelect(item)}
                                        onMouseEnter={() => setActiveIndex(index)}
                                    >
                                        {item.image ? (
                                            <img
                                                referrerPolicy="no-referrer"
                                                src={item.image}
                                                alt=""
                                                className="h-8 w-8 shrink-0 rounded-lg object-cover object-top"
                                            />
                                        ) : (
                                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/5 text-white/25">
                                                <Icon type={item.fallbackIcon} className="h-4 w-4" />
                                            </span>
                                        )}
                                        <span className="min-w-0 flex-1 truncate text-sm font-bold text-white">
                                            {item.label}
                                        </span>
                                        {item.hint && (
                                            <span className="shrink-0 truncate text-xs text-white/35">{item.hint}</span>
                                        )}
                                    </button>
                                )
                            })}
                        </section>
                    ))}
                </div>
            </div>
        </div>
    )
}

import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { Autocomplete, Collection, Header, Kbd, ListBox, Modal, SearchField, Spinner } from '@heroui/react'
import { MIN_SEARCH_LENGTH, useSearch } from '@/features/search/use-search.ts'
import { getChampionIcon, getProfileIconUrl } from '@/lib/ddragon.ts'
import { getPlayerImage, getTeamLogo, SMALL_IMAGE_WIDTH } from '@/lib/images.ts'
import { roleLabel } from '@/lib/format.ts'
import { Icon } from '../icons.tsx'

interface CommandPaletteProps {
    isOpen: boolean
    onClose: () => void
}

type CommandPaletteGroup = 'players' | 'teams' | 'leagues' | 'champions' | 'summoners'

interface CommandPaletteItem {
    id: string
    group: CommandPaletteGroup
    to: string
    label: string
    hint: string | null
    image: string | null
    fallbackIcon: 'pros' | 'teams' | 'leagues' | 'champions' | 'ghosts'
}

interface CommandPaletteSection {
    group: CommandPaletteGroup
    title: string
    items: CommandPaletteItem[]
}

const GROUP_TITLES: Record<CommandPaletteSection['group'], string> = {
    players: 'Players',
    teams: 'Teams',
    leagues: 'Leagues',
    champions: 'Champions',
    summoners: 'Riot IDs',
}

export function CommandPalette({ isOpen, onClose }: CommandPaletteProps) {
    return (
        <Modal.Backdrop
            isOpen={isOpen}
            onOpenChange={(open) => {
                if (!open) onClose()
            }}
            variant="blur"
            className="bg-black/70 backdrop-blur-sm"
        >
            <Modal.Container placement="top" className="px-4 pt-[10vh] sm:w-full sm:px-4 sm:pt-[10vh]">
                <Modal.Dialog
                    aria-label="Search Prosbase"
                    className="max-w-2xl overflow-hidden rounded-2xl border border-white/10 bg-pb-graydark p-0 shadow-2xl"
                >
                    {/* The dialog's content unmounts on close, so every opening starts from an empty query. */}
                    <CommandPaletteSearch onClose={onClose} />
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    )
}

function CommandPaletteSearch({ onClose }: Pick<CommandPaletteProps, 'onClose'>) {
    const navigate = useNavigate()

    const [query, setQuery] = useState('')

    const { data: results, isFetching, term: debouncedQuery, isSearchable } = useSearch(query)

    const sections = useMemo<CommandPaletteSection[]>(() => {
        if (!results) return []

        const built: CommandPaletteSection[] = [
            {
                group: 'players',
                title: GROUP_TITLES.players,
                items: results.players.map((player) => ({
                    id: `player-${player.id}`,
                    group: 'players' as const,
                    to: `/player/${player.slug}`,
                    label: player.rosterName || player.realName || 'Unknown',
                    hint: player.team?.name ?? (player.role ? roleLabel(player.role) : null),
                    image: getPlayerImage(player.photo, SMALL_IMAGE_WIDTH),
                    fallbackIcon: 'pros' as const,
                })),
            },
            {
                group: 'teams',
                title: GROUP_TITLES.teams,
                items: results.teams.map((team) => ({
                    id: `team-${team.id}`,
                    group: 'teams' as const,
                    to: `/teams/${team.slug}`,
                    label: team.name,
                    hint: team.shortName,
                    image: team.logo ? getTeamLogo(team.logo, SMALL_IMAGE_WIDTH) : null,
                    fallbackIcon: 'teams' as const,
                })),
            },
            {
                group: 'leagues',
                title: GROUP_TITLES.leagues,
                items: results.leagues.map((league) => ({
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
                items: results.summoners.map((summoner) => ({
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
                        : (summoner.player?.rosterName ?? [summoner.rank, summoner.region].filter(Boolean).join(' · ')),
                    image: summoner.profileIcon ? getProfileIconUrl(summoner.profileIcon) : null,
                    fallbackIcon: 'ghosts' as const,
                })),
            },
            {
                group: 'champions',
                title: GROUP_TITLES.champions,
                items: results.champions.map((champion) => ({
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

        return built.filter((section) => section.items.length > 0)
    }, [results])

    const itemsById = useMemo(
        () => new Map(sections.flatMap((section) => section.items).map((item) => [item.id, item] as const)),
        [sections],
    )

    const showEmpty = isSearchable && !isFetching && sections.length === 0

    return (
        // React Aria's Autocomplete keeps focus in the field and moves a virtual focus through the list,
        // which gives arrow keys, Enter and the first-result highlight without our own key handling.
        <Autocomplete.Filter inputValue={query} onInputChange={setQuery}>
            <SearchField
                autoFocus
                aria-label="Search Prosbase"
                className="border-b border-white/5 px-4"
                onKeyDown={(event) => {
                    // The field would otherwise spend the first Escape on clearing itself.
                    if (event.key === 'Escape') onClose()
                }}
            >
                <SearchField.Group className="h-14 gap-3 overflow-visible rounded-none border-0 bg-transparent shadow-none focus-within:ring-0">
                    <SearchField.SearchIcon className="size-5 shrink-0 text-white/30" />
                    <SearchField.Input
                        placeholder="Search players, teams, leagues, champions..."
                        className="h-full p-0 ps-0 text-sm text-white placeholder:text-white/30"
                    />
                    {isFetching && <Spinner size="sm" color="current" className="text-brand-500" />}
                    <Kbd className="hidden h-auto rounded-md border border-white/10 bg-transparent px-1.5 py-0.5 text-3xs text-white/50 sm:inline-flex">
                        ESC
                    </Kbd>
                </SearchField.Group>
            </SearchField>

            <div className="max-h-[60vh] overflow-y-auto p-2">
                {!isSearchable && (
                    <p className="px-3 py-8 text-center text-xs text-white/50">Type at least {MIN_SEARCH_LENGTH} characters to search</p>
                )}

                <ListBox
                    aria-label="Search results"
                    className="p-0"
                    items={sections}
                    onAction={(key) => {
                        const item = itemsById.get(String(key))
                        if (!item) return
                        void navigate(item.to)
                        onClose()
                    }}
                    renderEmptyState={() =>
                        showEmpty ? (
                            <p className="px-3 py-8 text-center text-xs text-white/50">No results for &ldquo;{debouncedQuery}&rdquo;</p>
                        ) : null
                    }
                >
                    {(section) => (
                        <ListBox.Section id={section.group} className="mb-1">
                            <Header className="px-3 py-2 text-3xs font-black uppercase tracking-[0.2em] text-white/50">
                                {section.title}
                            </Header>
                            <Collection items={section.items}>{(item) => <CommandPaletteOption item={item} />}</Collection>
                        </ListBox.Section>
                    )}
                </ListBox>
            </div>
        </Autocomplete.Filter>
    )
}

function CommandPaletteOption({ item }: { item: CommandPaletteItem }) {
    return (
        <ListBox.Item
            id={item.id}
            textValue={item.label}
            className="gap-3 rounded-xl px-3 py-2 transition-colors data-[focus-visible=true]:ring-0 data-[focus-visible=true]:ring-offset-0 data-[focused=true]:bg-brand-500/15 data-[hovered=true]:bg-white/5 data-[focused=true]:data-[hovered=true]:bg-brand-500/15"
        >
            {item.image ? (
                <img referrerPolicy="no-referrer" src={item.image} alt="" className="h-8 w-8 shrink-0 rounded-lg object-cover object-top" />
            ) : (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/5 text-white/25">
                    <Icon type={item.fallbackIcon} className="h-4 w-4" />
                </span>
            )}
            <span className="min-w-0 flex-1 truncate text-sm font-bold text-white">{item.label}</span>
            {item.hint && <span className="shrink-0 truncate text-xs text-white/50">{item.hint}</span>}
        </ListBox.Item>
    )
}

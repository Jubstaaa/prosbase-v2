import {
    Autocomplete,
    Collection,
    Header,
    Kbd,
    ListBox,
    Modal,
    SearchField,
    Spinner,
} from '@heroui/react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'

import { Icon } from '@/components/icons/icon.tsx'
import { MIN_SEARCH_LENGTH, useSearch } from '@/hooks/use-search.ts'
import { useDdragon } from '@/lib/lol/use-ddragon.ts'

import {
    buildCommandPaletteSections,
    type CommandPaletteItem,
} from './command-palette.sections.ts'

interface CommandPaletteProps {
    isOpen: boolean
    onClose: () => void
}

export function CommandPalette({ isOpen, onClose }: CommandPaletteProps) {
    return (
        <Modal.Backdrop
            className="bg-black/70 backdrop-blur-sm"
            isOpen={isOpen}
            onOpenChange={open => {
                if (!open) onClose()
            }}
            variant="blur">
            <Modal.Container
                className="px-4 pt-[10vh] sm:w-full sm:px-4 sm:pt-[10vh]"
                placement="top">
                <Modal.Dialog
                    aria-label="Search Prosbase"
                    className="max-w-2xl overflow-hidden rounded-2xl border border-white/10 bg-pb-graydark p-0 shadow-2xl">
                    <CommandPaletteSearch onClose={onClose} />
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    )
}

function CommandPaletteOption({ item }: { item: CommandPaletteItem }) {
    return (
        <ListBox.Item
            className="gap-3 rounded-xl px-3 py-2 transition-colors data-[focus-visible=true]:ring-0 data-[focus-visible=true]:ring-offset-0 data-[focused=true]:bg-brand-500/15 data-[hovered=true]:bg-white/5 data-[focused=true]:data-[hovered=true]:bg-brand-500/15"
            id={item.id}
            textValue={item.label}>
            {item.image ? (
                <img
                    alt=""
                    className="h-8 w-8 shrink-0 rounded-lg object-cover object-top"
                    referrerPolicy="no-referrer"
                    src={item.image}
                />
            ) : (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/5 text-white/25">
                    <Icon className="h-4 w-4" type={item.fallbackIcon} />
                </span>
            )}
            <span className="min-w-0 flex-1 truncate text-sm font-bold text-white">
                {item.label}
            </span>
            {item.hint && (
                <span className="shrink-0 truncate text-xs text-white/50">
                    {item.hint}
                </span>
            )}
        </ListBox.Item>
    )
}

function CommandPaletteSearch({
    onClose,
}: Pick<CommandPaletteProps, 'onClose'>) {
    const navigate = useNavigate()

    const [query, setQuery] = useState('')

    const ddragon = useDdragon()
    const {
        data: results,
        isFetching,
        isSearchable,
        term: debouncedQuery,
    } = useSearch(query)

    const sections = useMemo(
        () => (results ? buildCommandPaletteSections(results, ddragon) : []),
        [results, ddragon]
    )

    const itemsById = useMemo(
        () =>
            new Map(
                sections
                    .flatMap(section => section.items)
                    .map(item => [item.id, item] as const)
            ),
        [sections]
    )

    const showEmpty = isSearchable && !isFetching && sections.length === 0

    return (
        <Autocomplete.Filter inputValue={query} onInputChange={setQuery}>
            <SearchField
                aria-label="Search Prosbase"
                // eslint-disable-next-line jsx-a11y/no-autofocus -- the palette is a modal dialog; focus must move to its search field when it opens
                autoFocus
                className="border-b border-white/5 px-4"
                onKeyDown={event => {
                    if (event.key === 'Escape') onClose()
                }}>
                <SearchField.Group className="h-14 gap-3 overflow-visible rounded-none border-0 bg-transparent shadow-none focus-within:ring-0">
                    <SearchField.SearchIcon className="size-5 shrink-0 text-white/30" />
                    <SearchField.Input
                        className="h-full p-0 ps-0 text-sm text-white placeholder:text-white/30"
                        placeholder="Search players, teams, leagues, champions..."
                    />
                    {isFetching && (
                        <Spinner
                            className="text-brand-500"
                            color="current"
                            size="sm"
                        />
                    )}
                    <Kbd className="hidden h-auto rounded-md border border-white/10 bg-transparent px-1.5 py-0.5 text-3xs text-white/50 sm:inline-flex">
                        ESC
                    </Kbd>
                </SearchField.Group>
            </SearchField>

            <div className="max-h-[60vh] overflow-y-auto p-2">
                {!isSearchable && (
                    <p className="px-3 py-8 text-center text-xs text-white/50">
                        Type at least {MIN_SEARCH_LENGTH} characters to search
                    </p>
                )}

                <ListBox
                    aria-label="Search results"
                    className="p-0"
                    items={sections}
                    onAction={key => {
                        const item = itemsById.get(String(key))
                        if (!item) return
                        void navigate(item.to)
                        onClose()
                    }}
                    renderEmptyState={() =>
                        showEmpty ? (
                            <p className="px-3 py-8 text-center text-xs text-white/50">
                                No results for &ldquo;{debouncedQuery}&rdquo;
                            </p>
                        ) : null
                    }>
                    {section => (
                        <ListBox.Section className="mb-1" id={section.group}>
                            <Header className="px-3 py-2 text-3xs font-black uppercase tracking-[0.2em] text-white/50">
                                {section.title}
                            </Header>
                            <Collection items={section.items}>
                                {item => <CommandPaletteOption item={item} />}
                            </Collection>
                        </ListBox.Section>
                    )}
                </ListBox>
            </div>
        </Autocomplete.Filter>
    )
}

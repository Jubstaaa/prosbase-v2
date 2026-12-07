import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'

import { Icon } from '@/components/icons/icon.tsx'
import {
    Command,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from '@/components/ui/command.tsx'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog.tsx'
import { Kbd } from '@/components/ui/kbd.tsx'
import { Spinner } from '@/components/ui/spinner.tsx'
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
        <Dialog
            onOpenChange={open => {
                if (!open) onClose()
            }}
            open={isOpen}>
            <DialogContent
                aria-describedby={undefined}
                className="top-[10vh] max-w-[calc(100%-2rem)] translate-y-0 gap-0 overflow-hidden rounded-2xl border border-white/10 bg-pb-graydark p-0 shadow-2xl ring-0 sm:max-w-2xl"
                showCloseButton={false}>
                <DialogTitle className="sr-only">Search Prosbase</DialogTitle>
                <CommandPaletteSearch onClose={onClose} />
            </DialogContent>
        </Dialog>
    )
}

function CommandPaletteOption({
    item,
    onSelect,
}: {
    item: CommandPaletteItem
    onSelect: (item: CommandPaletteItem) => void
}) {
    return (
        <CommandItem
            className="gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-white/5 data-selected:bg-brand-500/15"
            onSelect={() => {
                onSelect(item)
            }}
            value={item.id}>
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
        </CommandItem>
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

    const showEmpty = isSearchable && !isFetching && sections.length === 0

    const open = (item: CommandPaletteItem) => {
        void navigate(item.to)
        onClose()
    }

    return (
        <Command
            className="rounded-none bg-transparent p-0"
            shouldFilter={false}>
            <div className="relative flex items-center gap-3 border-b border-white/5 px-3 py-2 [&>[data-slot=command-input-wrapper]]:flex-1">
                <CommandInput
                    aria-label="Search Prosbase"
                    className="h-10 text-sm text-white placeholder:text-white/30"
                    onValueChange={setQuery}
                    placeholder="Search players, teams, leagues, champions..."
                    value={query}
                />
                {isFetching && <Spinner className="text-brand-500" />}
                <Kbd className="hidden h-auto rounded-md border border-white/10 bg-transparent px-1.5 py-0.5 text-3xs text-white/50 sm:inline-flex">
                    ESC
                </Kbd>
            </div>

            <CommandList
                aria-label="Search results"
                className="max-h-[60vh] p-2">
                {!isSearchable && (
                    <p className="px-3 py-8 text-center text-xs text-white/50">
                        Type at least {MIN_SEARCH_LENGTH} characters to search
                    </p>
                )}
                {showEmpty && (
                    <p className="px-3 py-8 text-center text-xs text-white/50">
                        No results for &ldquo;{debouncedQuery}&rdquo;
                    </p>
                )}
                {sections.map(section => (
                    <CommandGroup
                        className="mb-1 p-0 **:[[cmdk-group-heading]]:px-3 **:[[cmdk-group-heading]]:py-2 **:[[cmdk-group-heading]]:text-3xs **:[[cmdk-group-heading]]:font-black **:[[cmdk-group-heading]]:tracking-[0.2em] **:[[cmdk-group-heading]]:text-white/50 **:[[cmdk-group-heading]]:uppercase"
                        heading={section.title}
                        key={section.group}>
                        {section.items.map(item => (
                            <CommandPaletteOption
                                item={item}
                                key={item.id}
                                onSelect={open}
                            />
                        ))}
                    </CommandGroup>
                ))}
            </CommandList>
        </Command>
    )
}

import {
    Button,
    FieldError,
    Form,
    Input,
    Label,
    TextField,
} from '@heroui/react'
import { SUMMONER_REGIONS } from '@prosbase/shared/constants'
import { useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'

import { AsyncSelect } from '@/components/filters/async-select.tsx'
import { Icon } from '@/components/icons/icon.tsx'
import { LiveGamePanel } from '@/features/probuilds/live-game-panel.tsx'

import { liveGameQuery, searchLiveGame } from './live-game.queries.ts'

interface LiveGameSearch {
    game_name: string
    region: string
    tag_line: string
}

export function LiveGamePage() {
    const queryClient = useQueryClient()
    const [searchParams, setSearchParams] = useSearchParams()
    const gameName = searchParams.get('game_name')
    const tagLine = searchParams.get('tag_line')
    const region = searchParams.get('region')

    if (!gameName || !tagLine || !region) {
        return (
            <LiveGameForm
                onSearch={async data => {
                    await searchLiveGame(
                        queryClient,
                        data.region,
                        data.game_name,
                        data.tag_line
                    )
                    setSearchParams({ ...data })
                }}
                regions={[...SUMMONER_REGIONS]}
            />
        )
    }

    return (
        <LiveGamePanel
            emptyMessage="Summoner is not currently in a ranked solo game"
            query={liveGameQuery(region, gameName, tagLine)}
            regionLabel={region}
        />
    )
}

function LiveGameForm({
    onSearch,
    regions,
}: {
    onSearch: (data: LiveGameSearch) => Promise<void>
    regions: (typeof SUMMONER_REGIONS)[number][]
}) {
    const [region, setRegion] = useState<null | string>(null)
    const [submitError, setSubmitError] = useState('')
    const [isSubmitting, setIsSubmitting] = useState(false)

    const onSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
        e.preventDefault()
        setSubmitError('')
        const data = searchFromForm(new FormData(e.currentTarget))
        if (data.game_name && data.tag_line && data.region) {
            setIsSubmitting(true)
            try {
                await onSearch(data)
            } catch (error) {
                setSubmitError(
                    error instanceof Error
                        ? error.message
                        : 'Summoner not found'
                )
            } finally {
                setIsSubmitting(false)
            }
        }
    }

    const regionOptions = useMemo(
        () =>
            regions.map(entry => ({
                imageUrl: `/regions/${entry.code.toUpperCase()}.svg`,
                label: entry.code,
                subtitle: entry.name,
                value: entry.code,
            })),
        [regions]
    )

    return (
        <div className="flex flex-col items-center justify-center min-h-[60vh] w-full max-w-2xl mx-auto gap-8 text-foreground px-4">
            <LiveGameHeading />

            <Form
                className="w-full flex flex-col gap-6"
                onSubmit={event => void onSubmit(event)}
                validationBehavior="native">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full">
                    <TextField
                        className="flex flex-col gap-2"
                        isRequired
                        name="game_name">
                        <Label className="text-white/50 font-black uppercase text-3xs tracking-widest px-1 italic">
                            Game Name
                        </Label>
                        <Input
                            className="bg-pb-graymid border border-white/5 h-10 rounded-xl px-3 text-sm font-bold text-white outline-none focus:border-brand-500/50 transition-all"
                            placeholder="Faker"
                        />
                        <FieldError className="text-pb-redlight text-3xs font-black uppercase italic mt-1 px-1" />
                    </TextField>

                    <TextField
                        className="flex flex-col gap-2"
                        isRequired
                        name="tag_line">
                        <Label className="text-white/50 font-black uppercase text-3xs tracking-widest px-1 italic">
                            Tag Line
                        </Label>
                        <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white/50 text-sm font-bold z-10">
                                #
                            </span>
                            <Input
                                className="bg-pb-graymid border border-white/5 h-10 rounded-xl pl-7 pr-3 text-sm font-bold text-white uppercase outline-none focus:border-brand-500/50 transition-all w-full"
                                placeholder="KR1"
                            />
                        </div>
                        <FieldError className="text-pb-redlight text-3xs font-black uppercase italic mt-1 px-1" />
                    </TextField>

                    <div className="flex flex-col gap-2">
                        <Label className="text-white/50 font-black uppercase text-3xs tracking-widest px-1 italic">
                            Region
                        </Label>
                        <AsyncSelect
                            loadOptions={({ search }) => {
                                const q = search.trim().toLowerCase()
                                return regionOptions.filter(
                                    option =>
                                        !q ||
                                        option.label
                                            .toLowerCase()
                                            .includes(q) ||
                                        option.subtitle
                                            .toLowerCase()
                                            .includes(q)
                                )
                            }}
                            onChange={value => {
                                setRegion(
                                    Array.isArray(value)
                                        ? (value[0] ?? null)
                                        : value
                                )
                            }}
                            placeholder="Select region"
                            queryKey={['options', 'live-game-regions']}
                            startIcon={
                                <Icon
                                    className="w-[18px] h-[18px]"
                                    type="region"
                                />
                            }
                            value={region}
                        />
                        <input
                            name="region"
                            type="hidden"
                            value={region ?? ''}
                        />
                    </div>
                </div>
                {submitError ? (
                    <div
                        className="w-full rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-300"
                        role="alert">
                        {submitError}
                    </div>
                ) : null}
                <Button
                    className="w-full h-10 bg-brand-700 text-white font-black uppercase italic tracking-[0.18em] rounded-xl hover:opacity-95 active:scale-[0.99] transition-all"
                    isDisabled={isSubmitting || !region}
                    type="submit">
                    {isSubmitting ? 'Checking...' : 'Check Live Game'}
                </Button>
            </Form>
        </div>
    )
}

function LiveGameHeading() {
    return (
        <div className="text-center flex flex-col gap-2">
            <h1 className="text-4xl font-black italic text-white uppercase tracking-tighter leading-tight">
                Live Game <span className="text-brand-500">Check</span>
            </h1>
            <p className="text-pb-white/50 font-bold uppercase tracking-widest text-xs">
                Check if a summoner is currently in game
            </p>
        </div>
    )
}

function searchFromForm(form: FormData): LiveGameSearch {
    const field = (name: keyof LiveGameSearch) => {
        const value = form.get(name)
        return typeof value === 'string' ? value : ''
    }
    return {
        game_name: field('game_name'),
        region: field('region'),
        tag_line: field('tag_line'),
    }
}

import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { Button, Form, TextField, Label, Input, FieldError } from '@heroui/react'

import { api } from '@/lib/api.ts'
import { AsyncSelect } from '@/components/async-select.tsx'
import { Icon } from '@/components/icons.tsx'
import { LiveGamePanel } from '@/components/live-game-panel.tsx'

import { SUMMONER_REGIONS } from '@prosbase/types'

export function LiveGamePage() {
    const queryClient = useQueryClient()
    const [searchParams, setSearchParams] = useSearchParams()
    const gameName = searchParams.get('game_name')
    const tagLine = searchParams.get('tag_line')
    const region = searchParams.get('region')

    if (!gameName || !tagLine || !region) {
        return (
            <LiveGameForm
                regions={[...SUMMONER_REGIONS]}
                onSearch={async (data) => {
                    const queryKey = ['live-game', data.region, data.game_name, data.tag_line] as const
                    const result = await api.liveGame(data.region, data.game_name, data.tag_line)
                    queryClient.setQueryData(queryKey, result)
                    setSearchParams(data)
                }}
            />
        )
    }

    return (
        <LiveGamePanel
            queryKey={['live-game', region, gameName, tagLine]}
            queryFn={() => api.liveGame(region, gameName, tagLine)}
            regionLabel={region}
            emptyMessage="Summoner is not currently in a ranked solo game"
        />
    )
}

function LiveGameForm({ regions, onSearch }: { regions: any[]; onSearch: (data: any) => Promise<void> }) {
    const [region, setRegion] = useState<string | null>(null)
    const [submitError, setSubmitError] = useState('')
    const [isSubmitting, setIsSubmitting] = useState(false)

    const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault()
        setSubmitError('')
        const data = Object.fromEntries(new FormData(e.currentTarget))
        if (data.game_name && data.tag_line && data.region) {
            setIsSubmitting(true)
            try {
                await onSearch(data)
            } catch (error) {
                setSubmitError(error instanceof Error ? error.message : 'Summoner not found')
            } finally {
                setIsSubmitting(false)
            }
        }
    }

    const regionOptions = useMemo(
        () =>
            regions.map((entry) => ({
                value: entry.code,
                label: entry.code,
                subtitle: entry.name,
                imageUrl: `/regions/${String(entry.code).toUpperCase()}.svg`,
            })),
        [regions],
    )

    return (
        <div className="flex flex-col items-center justify-center min-h-[60vh] w-full max-w-2xl mx-auto gap-8 text-foreground px-4">
            <div className="text-center flex flex-col gap-2">
                <h1 className="text-4xl font-black italic text-white uppercase tracking-tighter leading-tight">
                    Live Game <span className="text-brand-500">Check</span>
                </h1>
                <p className="text-pb-white/50 font-bold uppercase tracking-widest text-xs">Check if a summoner is currently in game</p>
            </div>

            <Form validationBehavior="native" onSubmit={onSubmit} className="w-full flex flex-col gap-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full">
                    <TextField isRequired name="game_name" className="flex flex-col gap-2">
                        <Label className="text-white/50 font-black uppercase text-[10px] tracking-widest px-1 italic">Game Name</Label>
                        <Input
                            placeholder="Faker"
                            className="bg-pb-graymid border border-white/5 h-10 rounded-xl px-3 text-sm font-bold text-white outline-none focus:border-brand-500/50 transition-all"
                        />
                        <FieldError className="text-pb-redlight text-[10px] font-black uppercase italic mt-1 px-1" />
                    </TextField>

                    <TextField isRequired name="tag_line" className="flex flex-col gap-2">
                        <Label className="text-white/50 font-black uppercase text-[10px] tracking-widest px-1 italic">Tag Line</Label>
                        <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white/50 text-sm font-bold z-10">#</span>
                            <Input
                                placeholder="KR1"
                                className="bg-pb-graymid border border-white/5 h-10 rounded-xl pl-7 pr-3 text-sm font-bold text-white uppercase outline-none focus:border-brand-500/50 transition-all w-full"
                            />
                        </div>
                        <FieldError className="text-pb-redlight text-[10px] font-black uppercase italic mt-1 px-1" />
                    </TextField>

                    <div className="flex flex-col gap-2">
                        <Label className="text-white/50 font-black uppercase text-[10px] tracking-widest px-1 italic">Region</Label>
                        <AsyncSelect
                            queryKey="live-game-regions"
                            placeholder="Select region"
                            value={region}
                            onChange={(value) => setRegion(Array.isArray(value) ? (value[0] ?? null) : value)}
                            startIcon={<Icon type="region" className="w-[18px] h-[18px]" />}
                            loadOptions={async ({ search }) => {
                                const q = search.trim().toLowerCase()
                                return regionOptions.filter(
                                    (option) => !q || option.label.toLowerCase().includes(q) || option.subtitle?.toLowerCase().includes(q),
                                )
                            }}
                        />
                        <input type="hidden" name="region" value={region ?? ''} />
                    </div>
                </div>
                {submitError ? (
                    <div className="w-full rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-300">
                        {submitError}
                    </div>
                ) : null}
                <Button
                    type="submit"
                    isDisabled={isSubmitting || !region}
                    className="w-full h-10 bg-brand-700 text-white font-black uppercase italic tracking-[0.18em] rounded-xl hover:opacity-95 active:scale-[0.99] transition-all"
                >
                    {isSubmitting ? 'Checking...' : 'Check Live Game'}
                </Button>
            </Form>
        </div>
    )
}

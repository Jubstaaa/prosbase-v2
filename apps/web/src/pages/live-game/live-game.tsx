import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Button, Form, TextField, Label, Input, FieldError, Autocomplete, ListBox } from '@heroui/react'

import { api } from '@/lib/api.ts'
import { LiveGamePanel } from '@/components/live-game-panel.tsx'

import { SUMMONER_REGIONS } from '@prosbase/types'

export function LiveGamePage() {
    const [searchParams, setSearchParams] = useSearchParams()
    const gameName = searchParams.get('game_name')
    const tagLine = searchParams.get('tag_line')
    const region = searchParams.get('region')

    if (!gameName || !tagLine || !region) {
        return <LiveGameForm regions={[...SUMMONER_REGIONS]} onSearch={(data) => setSearchParams(data)} />
    }

    return (
        <LiveGamePanel
            queryKey={['live-game', gameName, tagLine, region]}
            queryFn={() => api.liveGame(region, gameName, tagLine)}
            regionLabel={region}
            emptyMessage="Summoner is not currently in a ranked solo game"
        />
    )
}

function LiveGameForm({ regions, onSearch }: { regions: any[], onSearch: (data: any) => void }) {
    const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault()
        const data = Object.fromEntries(new FormData(e.currentTarget))
        if (data.game_name && data.tag_line && data.region) {
            onSearch(data)
        }
    }

    return (
        <div className="flex flex-col items-center justify-center min-h-[60vh] w-full max-w-2xl mx-auto gap-8 text-foreground px-4">
            <div className="text-center flex flex-col gap-2">
                <h1 className="text-4xl font-black italic text-white uppercase tracking-tighter leading-tight">Live Game <span className="text-brand-500">Check</span></h1>
                <p className="text-pb-white/40 font-bold uppercase tracking-widest text-xs">Verify active match status from official servers</p>
            </div>

            <Form validationBehavior="native" onSubmit={onSubmit} className="w-full flex flex-col gap-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full">
                    <TextField isRequired name="game_name" className="flex flex-col gap-2">
                        <Label className="text-white/40 font-black uppercase text-[10px] tracking-widest px-1 italic">Game Name</Label>
                        <Input placeholder="Summoner Name" className="bg-pb-graymid border border-white/5 h-14 rounded-2xl px-4 font-bold text-white outline-none focus:border-brand-500/50 transition-all shadow-xl" />
                        <FieldError className="text-pb-red text-[10px] font-black uppercase italic mt-1 px-1" />
                    </TextField>

                    <TextField isRequired name="tag_line" className="flex flex-col gap-2">
                        <Label className="text-white/40 font-black uppercase text-[10px] tracking-widest px-1 italic">Tag Line</Label>
                        <div className="relative">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-white/20 font-bold z-10">#</span>
                            <Input placeholder="EUW" className="bg-pb-graymid border border-white/5 h-14 rounded-2xl pl-8 pr-4 font-bold text-white uppercase outline-none focus:border-brand-500/50 transition-all shadow-xl w-full" />
                        </div>
                        <FieldError className="text-pb-red text-[10px] font-black uppercase italic mt-1 px-1" />
                    </TextField>

                    <Autocomplete isRequired className="flex flex-col gap-2" name="region">
                        <Label className="text-white/40 font-black uppercase text-[10px] tracking-widest px-1 italic">Region</Label>
                        <Autocomplete.Trigger className="bg-pb-graymid border border-white/5 rounded-2xl h-14 px-4 flex items-center justify-between text-white font-bold shadow-xl">
                            <Autocomplete.Value className="text-white placeholder:text-white/20" />
                            <Autocomplete.Indicator />
                        </Autocomplete.Trigger>
                        <FieldError className="text-pb-red text-[10px] font-black uppercase italic mt-1 px-1" />
                        <Autocomplete.Popover className="bg-pb-graymid border border-white/5 rounded-2xl p-2 shadow-2xl">
                            <Autocomplete.Filter>
                                <ListBox className="flex flex-col gap-1">
                                    {regions.map((r) => (
                                        <ListBox.Item key={r.code} id={r.code} textValue={r.code} className="px-3 py-2 rounded-lg hover:bg-brand-500 cursor-pointer text-sm font-bold text-white transition-colors uppercase italic">{r.name}</ListBox.Item>
                                    ))}
                                </ListBox>
                            </Autocomplete.Filter>
                        </Autocomplete.Popover>
                    </Autocomplete>
                </div>
                <Button type="submit" className="w-full h-14 bg-brand-500 text-white font-black uppercase italic tracking-widest shadow-[0_0_30px_rgba(173,92,255,0.4)] rounded-2xl hover:scale-[1.02] active:scale-95 transition-all">Establish Connection</Button>
            </Form>
        </div>
    )
}

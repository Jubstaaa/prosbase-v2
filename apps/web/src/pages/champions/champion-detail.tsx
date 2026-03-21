import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Spinner, Card } from '@heroui/react'
import { api } from '@/lib/api.ts'
import { getLatestVersion, dd, getChampionIcon, getChampionSplash } from '@/lib/ddragon.ts'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { Icon } from '@/components/icons.tsx'
import { ChampionProbuilds } from '@/components/champion-probuilds.tsx'

export function ChampionDetailPage() {
    const { slug } = useParams()
    
    const { data: version } = useQuery({
        queryKey: ['ddragon-version'],
        queryFn: getLatestVersion,
        staleTime: Infinity,
    })

    const { data: champions } = useQuery({
        queryKey: ['ddragon-champions', version],
        queryFn: async () => {
            const res = await fetch(`https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/champion.json`)
            const json = await res.json()
            return json.data
        },
        enabled: !!version,
        staleTime: Infinity,
    })

    const champion = champions ? champions[slug!] : null

    if (!champion && champions) return <ErrorMessage />
    if (!champions || !version) return <Loading />

    return (
        <div className="flex flex-col gap-10">
            {/* Hero Section */}
            <div className="relative h-[400px] w-full rounded-[40px] overflow-hidden border border-white/[0.05] shadow-2xl bg-pb-graydark">
                <img 
                    src={getChampionSplash(champion.id)} 
                    className="w-full h-full object-cover opacity-40 grayscale-[20%]" 
                    alt={champion.name} 
                />
                <div className="absolute inset-0 bg-gradient-to-t from-pb-graydark via-pb-graydark/40 to-transparent" />
                
                <div className="absolute bottom-12 left-12 flex items-end gap-8">
                    <div className="w-32 h-32 rounded-3xl overflow-hidden border-4 border-brand-500 shadow-[0_0_30px_rgba(173,92,255,0.5)]">
                        <img src={getChampionIcon(champion.id, version)} className="w-full h-full object-cover" alt="" />
                    </div>
                    <div className="flex flex-col gap-2 mb-2">
                        <div className="flex items-center gap-3">
                            <h1 className="text-6xl font-black italic text-white uppercase tracking-tighter leading-none">{champion.name}</h1>
                            <div className="bg-brand-500/20 border border-brand-500/30 px-4 py-1 rounded-xl text-brand-500 text-xs font-black uppercase italic tracking-widest mt-2">
                                {champion.title}
                            </div>
                        </div>
                        <div className="flex gap-4 mt-2">
                            {champion.tags.map((tag: string) => (
                                <span key={tag} className="text-[10px] font-black text-white/40 uppercase tracking-[0.3em] italic">{tag}</span>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-12 gap-8 text-foreground">
                {/* Lore & Stats */}
                <div className="col-span-12 lg:col-span-8 flex flex-col gap-8">
                    <Card className="bg-pb-graymid border border-white/[0.02] p-10 rounded-[40px] shadow-xl text-foreground">
                        <h3 className="text-xs font-black text-brand-500 uppercase tracking-[0.4em] mb-6 italic">The Legend</h3>
                        <p className="text-lg font-medium text-white/70 leading-relaxed italic">"{champion.blurb}"</p>
                    </Card>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        {Object.entries(champion.info).map(([key, value]: [string, any]) => (
                            <Card key={key} className="bg-pb-graymid border border-white/[0.02] p-6 rounded-3xl flex flex-col items-center gap-2 shadow-lg text-foreground">
                                <span className="text-[9px] font-black text-white/20 uppercase tracking-widest">{key}</span>
                                <span className="text-2xl font-black text-white italic">{value}/10</span>
                                <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden mt-2">
                                    <div className="bg-brand-500 h-full shadow-[0_0_10px_rgba(173,92,255,0.5)]" style={{ width: `${value * 10}%` }} />
                                </div>
                            </Card>
                        ))}
                    </div>
                </div>

                {/* Side Info */}
                <div className="col-span-12 lg:col-span-4 flex flex-col gap-6">
                    <Card className="bg-pb-graymid border border-white/[0.02] p-8 rounded-[40px] shadow-xl overflow-hidden relative group text-foreground">
                        <div className="absolute -right-10 -bottom-10 opacity-5 group-hover:opacity-10 transition-opacity">
                            <Icon type="probuilds" className="w-48 h-48" />
                        </div>
                        <h3 className="text-sm font-black text-white uppercase tracking-widest mb-6 italic">Champion Mastery</h3>
                        <div className="flex flex-col gap-4 relative z-10">
                            <div className="flex items-center justify-between p-4 bg-black/20 rounded-2xl border border-white/5">
                                <span className="text-xs font-bold text-white/40 uppercase">Win Rate</span>
                                <span className="text-lg font-black text-pb-green italic">52.4%</span>
                            </div>
                            <div className="flex items-center justify-between p-4 bg-black/20 rounded-2xl border border-white/5">
                                <span className="text-xs font-bold text-white/40 uppercase">Pick Rate</span>
                                <span className="text-lg font-black text-brand-500 italic">8.2%</span>
                            </div>
                            <div className="flex items-center justify-between p-4 bg-black/20 rounded-2xl border border-white/5">
                                <span className="text-xs font-bold text-white/40 uppercase">Ban Rate</span>
                                <span className="text-lg font-black text-pb-red italic">12.1%</span>
                            </div>
                        </div>
                    </Card>
                </div>
            </div>

            {/* Probuilds Section for this champion */}
            <ChampionProbuilds championId={champion.key} />
        </div>
    )
}

import { Navigate, useLocation, useParams } from 'react-router'

import { ErrorMessage } from '@/components/ui/error-message.tsx'
import { Loading } from '@/components/ui/loading.tsx'
import { getChampionSplash } from '@/lib/images.ts'
import { classIcon, type DdragonChampion } from '@/lib/lol/ddragon.ts'
import { useDdragon } from '@/lib/lol/use-ddragon.ts'
import { useChampionDetail, useChampions } from '@/lib/lol/use-ddragon.ts'
import { ChampionProbuilds } from '@/pages/champions/champion-probuilds.tsx'
import { NotFoundPage } from '@/pages/not-found/not-found.tsx'

export function ChampionDetailPage() {
    const ddragon = useDdragon()
    const { slug } = useParams()
    const location = useLocation()

    const { data: champions, isError, isLoading, refetch } = useChampions()
    const champion = findChampion(champions, slug)
    const { data: detail } = useChampionDetail(champion?.id)

    const skills = detail
        ? [
              { icon: ddragon.passive(detail.passive.image.full), key: 'P' },
              ...detail.spells.map((spell, index) => ({
                  icon: ddragon.spell(spell.image.full),
                  key: ['Q', 'W', 'E', 'R'][index] ?? '',
              })),
          ]
        : []

    if (isLoading) return <Loading />
    if (isError) return <ErrorMessage onRetry={() => void refetch()} />
    if (!champion) return <NotFoundPage />
    if (champion.id !== slug)
        return (
            <Navigate
                replace
                to={`/champions/${champion.id}${location.search}${location.hash}`}
            />
        )

    return (
        <div className="flex flex-col gap-10">
            <div className="relative h-[400px] w-full rounded-[40px] overflow-hidden border border-white/[0.05] shadow-2xl bg-pb-graydark">
                <img
                    alt=""
                    className="w-full h-full object-cover opacity-40 grayscale-[20%]"
                    fetchPriority="high"
                    referrerPolicy="no-referrer"
                    src={getChampionSplash(champion.id)}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-pb-graydark via-pb-graydark/40 to-transparent" />

                <div className="absolute bottom-12 left-12 flex items-end gap-8">
                    <div className="w-32 h-32 rounded-3xl overflow-hidden border-4 border-brand-500 shadow-[0_0_30px_rgba(173,92,255,0.5)]">
                        <img
                            alt=""
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                            src={ddragon.champion(champion.image.full)}
                        />
                    </div>
                    <div className="flex flex-col gap-2 mb-2">
                        <div className="flex items-center gap-3">
                            <h1 className="text-6xl font-black italic text-white uppercase tracking-tighter leading-none">
                                {champion.name}
                            </h1>
                            <div className="bg-brand-500/20 border border-brand-500/30 px-4 py-1 rounded-xl text-brand-500 text-xs font-black uppercase italic tracking-widest mt-2">
                                {champion.title}
                            </div>
                        </div>
                        <div className="flex gap-4 mt-2">
                            {champion.tags.map((tag: string) => (
                                <span
                                    className="flex items-center gap-1.5 text-3xs font-black text-white/50 uppercase tracking-[0.3em] italic"
                                    key={tag}>
                                    <img
                                        alt=""
                                        className="w-5 h-5"
                                        referrerPolicy="no-referrer"
                                        src={classIcon(tag)}
                                    />
                                    {tag}
                                </span>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            <div className="flex px-3 py-2 justify-center items-center gap-3 rounded-lg bg-pb-graymid w-fit">
                {skills.map(skill => (
                    <div className="relative" key={skill.key}>
                        <img
                            alt=""
                            className="w-8 h-8 rounded"
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            src={skill.icon}
                        />
                        <div className="absolute bottom-0 right-0 flex justify-center items-center w-5 h-5 bg-pb-graydark opacity-70 text-sm leading-none rounded-tl">
                            {skill.key}
                        </div>
                    </div>
                ))}
            </div>

            <ChampionProbuilds championId={champion.key} />
        </div>
    )
}

function findChampion(
    champions: Record<string, DdragonChampion> | undefined,
    slug: string | undefined
) {
    if (!champions || !slug) return undefined
    const exact = champions[slug]
    if (exact) return exact
    const wanted = slug.toLowerCase()
    return Object.values(champions).find(
        champion => champion.id.toLowerCase() === wanted
    )
}

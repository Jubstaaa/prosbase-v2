import { Navigate, useLocation, useParams } from 'react-router'
import { useChampionDetail, useChampions } from '@/lib/use-ddragon.ts'
import { getChampionIcon, classIcon, spellIcon, passiveIcon, type DdragonChampion } from '@/lib/ddragon.ts'
import { getChampionSplash } from '@/lib/images.ts'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { ChampionProbuilds } from '@/pages/champions/champion-probuilds.tsx'
import { NotFoundPage } from '@/pages/not-found/not-found.tsx'

// Links and the sitemap use Data Dragon's id ("Ahri"), but a typed or shared address may differ in case.
function findChampion(champions: Record<string, DdragonChampion> | undefined, slug: string | undefined) {
    if (!champions || !slug) return undefined
    const exact = champions[slug]
    if (exact) return exact
    const wanted = slug.toLowerCase()
    return Object.values(champions).find((champion) => champion.id.toLowerCase() === wanted)
}

export function ChampionDetailPage() {
    const { slug } = useParams()
    const location = useLocation()

    const { data: champions, isLoading, isError, refetch } = useChampions()
    const champion = findChampion(champions, slug)
    const { data: detail } = useChampionDetail(champion?.id)

    const skills = detail
        ? [
              { key: 'P', icon: passiveIcon(detail.passive.image.full) },
              ...detail.spells.map((spell, index) => ({
                  key: ['Q', 'W', 'E', 'R'][index] ?? '',
                  icon: spellIcon(spell.image.full),
              })),
          ]
        : []

    if (isLoading) return <Loading />
    if (isError) return <ErrorMessage onRetry={() => void refetch()} />
    if (!champion) return <NotFoundPage />
    if (champion.id !== slug) return <Navigate to={`/champions/${champion.id}${location.search}${location.hash}`} replace />

    return (
        <div className="flex flex-col gap-10">
            {/* Hero Section */}
            <div className="relative h-[400px] w-full rounded-[40px] overflow-hidden border border-white/[0.05] shadow-2xl bg-pb-graydark">
                <img
                    referrerPolicy="no-referrer"
                    src={getChampionSplash(champion.id)}
                    fetchPriority="high"
                    className="w-full h-full object-cover opacity-40 grayscale-[20%]"
                    alt=""
                />
                <div className="absolute inset-0 bg-gradient-to-t from-pb-graydark via-pb-graydark/40 to-transparent" />

                <div className="absolute bottom-12 left-12 flex items-end gap-8">
                    <div className="w-32 h-32 rounded-3xl overflow-hidden border-4 border-brand-500 shadow-[0_0_30px_rgba(173,92,255,0.5)]">
                        <img
                            referrerPolicy="no-referrer"
                            src={getChampionIcon(champion.image.full)}
                            className="w-full h-full object-cover"
                            alt=""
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
                                    key={tag}
                                    className="flex items-center gap-1.5 text-3xs font-black text-white/50 uppercase tracking-[0.3em] italic"
                                >
                                    <img referrerPolicy="no-referrer" src={classIcon(tag)} className="w-5 h-5" alt="" />
                                    {tag}
                                </span>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            <div className="flex px-3 py-2 justify-center items-center gap-3 rounded-lg bg-pb-graymid w-fit">
                {skills.map((skill) => (
                    <div key={skill.key} className="relative">
                        <img referrerPolicy="no-referrer" src={skill.icon} className="w-8 h-8 rounded" alt="" loading="lazy" />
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

import { useState, useCallback } from 'react'
import { Button } from '@heroui/react'
import { adminApi } from '@/lib/api.ts'
import { PageContent } from '@/components/page-content.tsx'
import { getProfileIconUrl } from '@/lib/ddragon.ts'
import type { KeyboardEvent } from 'react'

interface FetchedSummoner {
    puuid: string
    gameName: string
    tagLine: string
    profileIcon: number
    summonerLevel: number
    region: string
    rank: string | null
    leaguePoints: number
    wins: number
    losses: number
}

const REGIONS = ['EUW', 'KR', 'NA', 'TR', 'EUNE', 'BR', 'LAN', 'LAS', 'OCE', 'RU', 'JP', 'PH', 'SG', 'TH', 'TW', 'VN']

export function DashboardSummonersPage() {
    const [gameName, setGameName] = useState('')
    const [tagLine, setTagLine] = useState('')
    const [region, setRegion] = useState('EUW')

    const [isFetching, setIsFetching] = useState(false)
    const [isSaving, setIsSaving] = useState(false)
    const [fetchedData, setFetchedData] = useState<FetchedSummoner | null>(null)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')

    const handleFetch = useCallback(async () => {
        if (!gameName || !tagLine) return

        setError('')
        setSuccess('')
        setFetchedData(null)
        setIsFetching(true)

        try {
            const result = await adminApi.fetchSummoner({ gameName, tagLine, region })

            if (result.error) {
                setError(result.error)
                return
            }

            setFetchedData(result)
        } catch {
            setError('Failed to fetch summoner')
        } finally {
            setIsFetching(false)
        }
    }, [gameName, tagLine, region])

    const handleSave = useCallback(async () => {
        if (!fetchedData) return

        setError('')
        setSuccess('')
        setIsSaving(true)

        try {
            const result = await adminApi.createSummoner(fetchedData)

            if (result.error) {
                setError(result.error)
                return
            }

            setSuccess(`Summoner "${fetchedData.gameName}#${fetchedData.tagLine}" added successfully!`)
            setFetchedData(null)
            setGameName('')
            setTagLine('')
        } catch {
            setError('Failed to save summoner')
        } finally {
            setIsSaving(false)
        }
    }, [fetchedData])

    const handleKeyDown = useCallback((e: KeyboardEvent) => {
        if (e.key === 'Enter' && gameName && tagLine) {
            handleFetch()
        }
    }, [gameName, tagLine, handleFetch])

    return (
        <PageContent title="Summoners" subtitle="Fetch and store new summoners from Riot API">
            <div className="max-w-2xl space-y-6">
                <div className="p-6 bg-pb-graymid rounded-xl border border-white/5 space-y-4">
                    <h2 className="font-bold text-white/80">Fetch from Riot API</h2>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <div className="md:col-span-2">
                            <label className="block text-sm text-white/50 mb-1">Game Name</label>
                            <input
                                type="text"
                                placeholder="Hide on bush"
                                className="w-full px-4 py-2.5 bg-pb-graydark rounded-lg border border-white/10 focus:border-brand-500/50 focus:outline-none"
                                value={gameName}
                                onChange={(e) => setGameName(e.target.value)}
                                onKeyDown={handleKeyDown}
                            />
                        </div>

                        <div>
                            <label className="block text-sm text-white/50 mb-1">Tag</label>
                            <input
                                type="text"
                                placeholder="KR1"
                                className="w-full px-4 py-2.5 bg-pb-graydark rounded-lg border border-white/10 focus:border-brand-500/50 focus:outline-none"
                                value={tagLine}
                                onChange={(e) => setTagLine(e.target.value)}
                                onKeyDown={handleKeyDown}
                            />
                        </div>

                        <div>
                            <label className="block text-sm text-white/50 mb-1">Region</label>
                            <select
                                className="w-full px-4 py-2.5 bg-pb-graydark rounded-lg border border-white/10 focus:border-brand-500/50 focus:outline-none"
                                value={region}
                                onChange={(e) => setRegion(e.target.value)}
                            >
                                {REGIONS.map(r => (
                                    <option key={r} value={r}>{r}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <Button
                        onClick={handleFetch}
                        isDisabled={isFetching || !gameName || !tagLine}
                        className="bg-brand-500 text-white"
                    >
                        {isFetching ? 'Fetching...' : 'Fetch from Riot'}
                    </Button>
                </div>

                {error && (
                    <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400">
                        {error}
                    </div>
                )}

                {success && (
                    <div className="p-4 bg-green-500/10 border border-green-500/30 rounded-lg text-green-400">
                        {success}
                    </div>
                )}

                {fetchedData && (
                    <div className="p-6 bg-pb-graymid rounded-xl border border-white/5 space-y-4">
                        <h2 className="font-bold text-white/80">Summoner Data</h2>

                        <div className="flex items-center gap-4">
                            <img referrerPolicy="no-referrer"
                                src={getProfileIconUrl(fetchedData.profileIcon)}
                                alt="Profile Icon"
                                className="w-16 h-16 rounded-lg"
                            />
                            <div>
                                <div className="font-bold text-lg">
                                    {fetchedData.gameName}
                                    <span className="text-white/40">#{fetchedData.tagLine}</span>
                                </div>
                                <div className="text-sm text-white/50">
                                    {fetchedData.region} • Level {fetchedData.summonerLevel}
                                </div>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                            <div className="p-3 bg-pb-graydark rounded-lg">
                                <div className="text-white/50">Rank</div>
                                <div className="font-bold">{fetchedData.rank ?? 'Unranked'}</div>
                            </div>
                            <div className="p-3 bg-pb-graydark rounded-lg">
                                <div className="text-white/50">LP</div>
                                <div className="font-bold">{fetchedData.leaguePoints}</div>
                            </div>
                            <div className="p-3 bg-pb-graydark rounded-lg">
                                <div className="text-white/50">Wins</div>
                                <div className="font-bold text-green-400">{fetchedData.wins}</div>
                            </div>
                            <div className="p-3 bg-pb-graydark rounded-lg">
                                <div className="text-white/50">Losses</div>
                                <div className="font-bold text-red-400">{fetchedData.losses}</div>
                            </div>
                        </div>

                        <div className="flex gap-3">
                            <Button
                                onClick={handleSave}
                                isDisabled={isSaving}
                                className="bg-brand-500 text-white"
                            >
                                {isSaving ? 'Saving...' : 'Save to Database'}
                            </Button>
                            <Button
                                onClick={() => setFetchedData(null)}
                                variant="ghost"
                                className="bg-pb-graydark text-white"
                            >
                                Cancel
                            </Button>
                        </div>
                    </div>
                )}
            </div>
        </PageContent>
    )
}

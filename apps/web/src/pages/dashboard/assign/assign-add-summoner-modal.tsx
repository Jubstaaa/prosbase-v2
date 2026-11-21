import { useCallback, useState } from 'react'
import { Button } from '@heroui/react'
import { adminApi, getErrorMessage, type AdminApiResult } from '@/lib/api.ts'
import { getProfileIconUrl } from '@/lib/ddragon.ts'
import { useDdragonVersion } from '@/lib/use-ddragon.ts'
import { useSummonerMutations } from '@/pages/dashboard/use-dashboard-mutations.ts'
import {
    DashboardError,
    DashboardModal,
    dashboardInputClass,
    dashboardInsetCardClass,
    dashboardLabelClass,
} from '@/components/dashboard-ui.tsx'
import { AsyncSelect } from '@/components/async-select.tsx'
import { loadRegionOptions } from '@/pages/dashboard/assign/assign-region-options.ts'

type FetchedSummoner = AdminApiResult<'fetchSummoner'>

interface AddSummonerModalProps {
    isOpen: boolean
    onClose: () => void
    onSaved: (message: string) => void
}

export function AddSummonerModal({ isOpen, onClose, onSaved }: AddSummonerModalProps) {
    const { data: ddragonVersion } = useDdragonVersion()
    const summonerMutations = useSummonerMutations()
    const [gameName, setGameName] = useState('')
    const [tagLine, setTagLine] = useState('')
    const [region, setRegion] = useState('')
    const [isFetching, setIsFetching] = useState(false)
    const [isSaving, setIsSaving] = useState(false)
    const [fetchedData, setFetchedData] = useState<FetchedSummoner | null>(null)
    const [error, setError] = useState('')

    const resetForm = useCallback(() => {
        setGameName('')
        setTagLine('')
        setRegion('')
        setFetchedData(null)
        setError('')
    }, [])

    const close = useCallback(() => {
        resetForm()
        onClose()
    }, [onClose, resetForm])

    const handleFetch = useCallback(async () => {
        if (!gameName || !tagLine || !region) return

        setError('')
        setFetchedData(null)
        setIsFetching(true)

        try {
            setFetchedData(await adminApi.fetchSummoner({ gameName, tagLine, region }))
        } catch (error) {
            setError(getErrorMessage(error, 'Failed to fetch summoner'))
        } finally {
            setIsFetching(false)
        }
    }, [gameName, tagLine, region])

    const handleSave = useCallback(async () => {
        if (!fetchedData) return

        setError('')
        setIsSaving(true)

        try {
            await summonerMutations.create.mutateAsync(fetchedData)
            resetForm()
            onSaved(`Summoner "${fetchedData.gameName}#${fetchedData.tagLine}" added successfully!`)
        } catch (error) {
            setError(getErrorMessage(error, 'Failed to save summoner'))
        } finally {
            setIsSaving(false)
        }
    }, [fetchedData, onSaved, resetForm, summonerMutations.create])

    return (
        <DashboardModal
            isOpen={isOpen}
            onClose={close}
            size="md"
            title="Add Summoner"
            description="Fetch from Riot API and save the summoner to the database."
            footer={
                fetchedData ? (
                    <>
                        <Button
                            onPress={close}
                            variant="ghost"
                            className="h-10 rounded-xl bg-pb-graydark px-4 text-sm font-semibold text-white"
                        >
                            Cancel
                        </Button>
                        <Button
                            onPress={handleSave}
                            isDisabled={isSaving}
                            className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                        >
                            {isSaving ? 'Saving...' : 'Save to Database'}
                        </Button>
                    </>
                ) : (
                    <Button
                        onPress={handleFetch}
                        isDisabled={isFetching || !gameName || !tagLine || !region}
                        className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                    >
                        {isFetching ? 'Fetching...' : 'Fetch from Riot'}
                    </Button>
                )
            }
        >
            {!fetchedData ? (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                    <div className="md:col-span-2">
                        <label className={dashboardLabelClass} htmlFor="assign-add-summoner-modal-game-name">
                            Game Name
                        </label>
                        <input
                            id="assign-add-summoner-modal-game-name"
                            type="text"
                            placeholder="Hide on bush"
                            className={dashboardInputClass}
                            value={gameName}
                            onChange={(e) => setGameName(e.target.value)}
                        />
                    </div>

                    <div>
                        <label className={dashboardLabelClass} htmlFor="assign-add-summoner-modal-tag">
                            Tag
                        </label>
                        <input
                            id="assign-add-summoner-modal-tag"
                            type="text"
                            placeholder="KR1"
                            className={dashboardInputClass}
                            value={tagLine}
                            onChange={(e) => setTagLine(e.target.value)}
                        />
                    </div>

                    <div>
                        <span className={dashboardLabelClass}>Region</span>
                        <AsyncSelect
                            queryKey={['admin', 'options', 'summoner-regions']}
                            aria-label="Region"
                            placeholder="Select region"
                            value={region || null}
                            onChange={(value) => setRegion(typeof value === 'string' ? value : '')}
                            loadOptions={loadRegionOptions}
                        />
                    </div>
                </div>
            ) : (
                <div className="space-y-4">
                    <div className="flex items-center gap-4">
                        <img
                            referrerPolicy="no-referrer"
                            src={getProfileIconUrl(fetchedData.profileIcon, ddragonVersion)}
                            alt="Profile Icon"
                            className="w-16 h-16 rounded-lg"
                        />
                        <div>
                            <div className="text-lg font-bold">
                                {fetchedData.gameName}
                                <span className="text-white/40">#{fetchedData.tagLine}</span>
                            </div>
                            <div className="text-sm text-white/50">
                                {fetchedData.region} • Level {fetchedData.summonerLevel}
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 text-sm md:grid-cols-4">
                        <div className={`p-3 ${dashboardInsetCardClass}`}>
                            <div className="text-white/50">Rank</div>
                            <div className="font-bold">{fetchedData.rank ?? 'Unranked'}</div>
                        </div>
                        <div className={`p-3 ${dashboardInsetCardClass}`}>
                            <div className="text-white/50">LP</div>
                            <div className="font-bold">{fetchedData.leaguePoints}</div>
                        </div>
                        <div className={`p-3 ${dashboardInsetCardClass}`}>
                            <div className="text-white/50">Wins</div>
                            <div className="font-bold text-green-400">{fetchedData.wins}</div>
                        </div>
                        <div className={`p-3 ${dashboardInsetCardClass}`}>
                            <div className="text-white/50">Losses</div>
                            <div className="font-bold text-red-400">{fetchedData.losses}</div>
                        </div>
                    </div>
                </div>
            )}

            <DashboardError message={error} />
        </DashboardModal>
    )
}

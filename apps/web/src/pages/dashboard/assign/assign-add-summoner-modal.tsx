import { Button } from '@heroui/react'
import { useCallback, useState } from 'react'

import { AsyncSelect } from '@/components/filters/async-select.tsx'
import {
    DashboardError,
    dashboardInputClass,
    dashboardInsetCardClass,
    dashboardLabelClass,
    DashboardModal,
} from '@/features/dashboard/dashboard-ui.tsx'
import { adminApi, type AdminApiResult } from '@/lib/admin-api.ts'
import { getErrorMessage } from '@/lib/api-core.ts'
import { getProfileIconUrl } from '@/lib/lol/ddragon.ts'
import { useDdragonVersion } from '@/lib/lol/use-ddragon.ts'
import { loadRegionOptions } from '@/pages/dashboard/assign/assign-region-options.ts'
import { useSummonerMutations } from '@/pages/dashboard/use-dashboard-mutations.ts'

interface AddSummonerModalProps {
    isOpen: boolean
    onClose: () => void
    onSaved: (message: string) => void
}

type FetchedSummoner = AdminApiResult<'fetchSummoner'>

export function AddSummonerModal({
    isOpen,
    onClose,
    onSaved,
}: AddSummonerModalProps) {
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
            setFetchedData(
                await adminApi.fetchSummoner({ gameName, region, tagLine })
            )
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
            onSaved(
                `Summoner "${fetchedData.gameName}#${fetchedData.tagLine}" added successfully!`
            )
        } catch (error) {
            setError(getErrorMessage(error, 'Failed to save summoner'))
        } finally {
            setIsSaving(false)
        }
    }, [fetchedData, onSaved, resetForm, summonerMutations.create])

    return (
        <DashboardModal
            description="Fetch from Riot API and save the summoner to the database."
            footer={
                <SummonerFooter
                    canFetch={!!gameName && !!tagLine && !!region}
                    close={close}
                    fetchedData={fetchedData}
                    isFetching={isFetching}
                    isSaving={isSaving}
                    onFetch={() => void handleFetch()}
                    onSave={() => void handleSave()}
                />
            }
            isOpen={isOpen}
            onClose={close}
            size="md"
            title="Add Summoner">
            {!fetchedData ? (
                <LookupFields
                    gameName={gameName}
                    region={region}
                    setGameName={setGameName}
                    setRegion={setRegion}
                    setTagLine={setTagLine}
                    tagLine={tagLine}
                />
            ) : (
                <FetchedPreview
                    ddragonVersion={ddragonVersion}
                    fetchedData={fetchedData}
                />
            )}

            <DashboardError message={error} />
        </DashboardModal>
    )
}

function FetchedPreview({
    ddragonVersion,
    fetchedData,
}: {
    ddragonVersion: string | undefined
    fetchedData: FetchedSummoner
}) {
    return (
        <div className="space-y-4">
            <div className="flex items-center gap-4">
                <img
                    alt="Profile Icon"
                    className="w-16 h-16 rounded-lg"
                    referrerPolicy="no-referrer"
                    src={getProfileIconUrl(
                        fetchedData.profileIcon,
                        ddragonVersion
                    )}
                />
                <div>
                    <div className="text-lg font-bold">
                        {fetchedData.gameName}
                        <span className="text-white/40">
                            #{fetchedData.tagLine}
                        </span>
                    </div>
                    <div className="text-sm text-white/50">
                        {fetchedData.region} • Level {fetchedData.summonerLevel}
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-4 text-sm md:grid-cols-4">
                <div className={`p-3 ${dashboardInsetCardClass}`}>
                    <div className="text-white/50">Rank</div>
                    <div className="font-bold">
                        {fetchedData.rank ?? 'Unranked'}
                    </div>
                </div>
                <div className={`p-3 ${dashboardInsetCardClass}`}>
                    <div className="text-white/50">LP</div>
                    <div className="font-bold">{fetchedData.leaguePoints}</div>
                </div>
                <div className={`p-3 ${dashboardInsetCardClass}`}>
                    <div className="text-white/50">Wins</div>
                    <div className="font-bold text-green-400">
                        {fetchedData.wins}
                    </div>
                </div>
                <div className={`p-3 ${dashboardInsetCardClass}`}>
                    <div className="text-white/50">Losses</div>
                    <div className="font-bold text-red-400">
                        {fetchedData.losses}
                    </div>
                </div>
            </div>
        </div>
    )
}

function LookupFields({
    gameName,
    region,
    setGameName,
    setRegion,
    setTagLine,
    tagLine,
}: {
    gameName: string
    region: string
    setGameName: (value: string) => void
    setRegion: (value: string) => void
    setTagLine: (value: string) => void
    tagLine: string
}) {
    return (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <div className="md:col-span-2">
                <label
                    className={dashboardLabelClass}
                    htmlFor="assign-add-summoner-modal-game-name">
                    Game Name
                </label>
                <input
                    className={dashboardInputClass}
                    id="assign-add-summoner-modal-game-name"
                    onChange={e => {
                        setGameName(e.target.value)
                    }}
                    placeholder="Hide on bush"
                    type="text"
                    value={gameName}
                />
            </div>

            <div>
                <label
                    className={dashboardLabelClass}
                    htmlFor="assign-add-summoner-modal-tag">
                    Tag
                </label>
                <input
                    className={dashboardInputClass}
                    id="assign-add-summoner-modal-tag"
                    onChange={e => {
                        setTagLine(e.target.value)
                    }}
                    placeholder="KR1"
                    type="text"
                    value={tagLine}
                />
            </div>

            <div>
                <span className={dashboardLabelClass}>Region</span>
                <AsyncSelect
                    aria-label="Region"
                    loadOptions={loadRegionOptions}
                    onChange={value => {
                        setRegion(typeof value === 'string' ? value : '')
                    }}
                    placeholder="Select region"
                    queryKey={['admin', 'options', 'summoner-regions']}
                    value={region || null}
                />
            </div>
        </div>
    )
}

function SummonerFooter({
    canFetch,
    close,
    fetchedData,
    isFetching,
    isSaving,
    onFetch,
    onSave,
}: {
    canFetch: boolean
    close: () => void
    fetchedData: FetchedSummoner | null
    isFetching: boolean
    isSaving: boolean
    onFetch: () => void
    onSave: () => void
}) {
    return fetchedData ? (
        <>
            <Button
                className="h-10 rounded-xl bg-pb-graydark px-4 text-sm font-semibold text-white"
                onPress={close}
                variant="ghost">
                Cancel
            </Button>
            <Button
                className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                isDisabled={isSaving}
                onPress={onSave}>
                {isSaving ? 'Saving...' : 'Save to Database'}
            </Button>
        </>
    ) : (
        <Button
            className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
            isDisabled={isFetching || !canFetch}
            onPress={onFetch}>
            {isFetching ? 'Fetching...' : 'Fetch from Riot'}
        </Button>
    )
}

import { useState } from 'react'

import type { useSeasonMutations } from '@/pages/dashboard/use-dashboard-mutations.ts'

import { Button } from '@/components/ui/button.tsx'
import {
    DashboardError,
    dashboardInputClass,
    dashboardLabelClass,
    DashboardModal,
} from '@/features/dashboard/dashboard-ui.tsx'

interface CreateSeasonModalProps {
    createSeason: ReturnType<typeof useSeasonMutations>['createSeason']
    isOpen: boolean
    onClose: () => void
}

export function CreateSeasonModal({
    createSeason,
    isOpen,
    onClose,
}: CreateSeasonModalProps) {
    const [name, setName] = useState('')
    const [order, setOrder] = useState('')

    const close = () => {
        onClose()
        createSeason.reset()
    }

    const submit = () => {
        createSeason.mutate(
            { name: name.trim(), order: Number(order) },
            {
                onSuccess: () => {
                    setName('')
                    setOrder('')
                    onClose()
                },
            }
        )
    }

    return (
        <DashboardModal
            description="Add a new season and define its display order."
            footer={
                <>
                    <Button
                        className="h-10 rounded-xl bg-pb-graydark px-4 text-sm font-semibold text-white"
                        onClick={close}
                        type="button"
                        variant="ghost">
                        Cancel
                    </Button>
                    <Button
                        className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                        disabled={
                            !name.trim() || !order || createSeason.isPending
                        }
                        onClick={submit}
                        type="button">
                        Create Season
                    </Button>
                </>
            }
            isOpen={isOpen}
            onClose={close}
            size="sm"
            title="Create Season">
            <div className="space-y-4">
                <div className="space-y-2">
                    <label
                        className={dashboardLabelClass}
                        htmlFor="season-name">
                        Season Name
                    </label>
                    <input
                        className={dashboardInputClass}
                        id="season-name"
                        onChange={e => {
                            setName(e.target.value)
                        }}
                        placeholder="Season 2026"
                        type="text"
                        value={name}
                    />
                </div>

                <div className="space-y-2">
                    <label
                        className={dashboardLabelClass}
                        htmlFor="season-order">
                        Display Order
                    </label>
                    <input
                        className={dashboardInputClass}
                        id="season-order"
                        onChange={e => {
                            setOrder(e.target.value)
                        }}
                        placeholder="1"
                        type="number"
                        value={order}
                    />
                </div>

                <DashboardError message={createSeason.error?.message} />
            </div>
        </DashboardModal>
    )
}

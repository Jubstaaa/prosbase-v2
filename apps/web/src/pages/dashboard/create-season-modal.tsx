import { useState } from 'react'
import { Button } from '@heroui/react'
import { DashboardError, DashboardModal, dashboardInputClass, dashboardLabelClass } from '@/components/dashboard-ui.tsx'
import type { useSeasonMutations } from '@/pages/dashboard/use-dashboard-mutations.ts'

interface CreateSeasonModalProps {
    isOpen: boolean
    onClose: () => void
    createSeason: ReturnType<typeof useSeasonMutations>['createSeason']
}

export function CreateSeasonModal({ isOpen, onClose, createSeason }: CreateSeasonModalProps) {
    const [name, setName] = useState('')
    const [order, setOrder] = useState('')

    const close = () => {
        onClose()
        createSeason.reset()
    }

    const submit = () =>
        createSeason.mutate(
            { name: name.trim(), order: Number(order) },
            {
                onSuccess: () => {
                    setName('')
                    setOrder('')
                    onClose()
                },
            },
        )

    return (
        <DashboardModal
            isOpen={isOpen}
            onClose={close}
            size="sm"
            title="Create Season"
            description="Add a new season and define its display order."
            footer={
                <>
                    <Button
                        variant="ghost"
                        className="h-10 rounded-xl bg-pb-graydark px-4 text-sm font-semibold text-white"
                        onPress={close}
                    >
                        Cancel
                    </Button>
                    <Button
                        className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                        isDisabled={!name.trim() || !order || createSeason.isPending}
                        onPress={submit}
                    >
                        Create Season
                    </Button>
                </>
            }
        >
            <div className="space-y-4">
                <div className="space-y-2">
                    <label className={dashboardLabelClass} htmlFor="season-name">
                        Season Name
                    </label>
                    <input
                        id="season-name"
                        type="text"
                        placeholder="Season 2026"
                        className={dashboardInputClass}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                    />
                </div>

                <div className="space-y-2">
                    <label className={dashboardLabelClass} htmlFor="season-order">
                        Display Order
                    </label>
                    <input
                        id="season-order"
                        type="number"
                        placeholder="1"
                        className={dashboardInputClass}
                        value={order}
                        onChange={(e) => setOrder(e.target.value)}
                    />
                </div>

                <DashboardError message={createSeason.error?.message} />
            </div>
        </DashboardModal>
    )
}

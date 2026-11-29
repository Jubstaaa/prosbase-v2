import { Button } from '@heroui/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy } from 'lucide-react'
import { useState } from 'react'

import type { AdminApiResult, ProfileRequestStatus } from '@/lib/admin-api.ts'

import { adminApi } from '@/lib/admin-api.ts'
import { getErrorMessage } from '@/lib/api-core.ts'
import { adminKeys, adminQueries } from '@/pages/dashboard/dashboard.queries.ts'

type ProfileRequest = AdminApiResult<'getProfileRequests'>['data'][number]
import {
    OptionSelect,
    type SelectOption,
} from '@/components/filters/option-select.tsx'
import { CopyButton } from '@/components/ui/copy-button.tsx'
import { PageContent } from '@/components/ui/page-content.tsx'
import {
    DashboardError,
    dashboardHelperClass,
    dashboardInsetCardClass,
    dashboardLabelClass,
    DashboardListState,
    DashboardSection,
} from '@/features/dashboard/dashboard-ui.tsx'
import { cn } from '@/lib/cn.ts'
import { formatDateTime, roleLabel } from '@/lib/format.ts'
import { pageTotals } from '@/pages/dashboard/page-totals.ts'
import { Pagination } from '@/pages/dashboard/pagination.tsx'

const STATUS_OPTIONS: SelectOption<'' | ProfileRequestStatus>[] = [
    { label: 'All statuses', value: '' },
    { label: 'Pending', value: 'pending' },
    { label: 'Done', value: 'done' },
    { label: 'Rejected', value: 'rejected' },
]

const STATUS_BADGE_CLASS: Record<ProfileRequestStatus, string> = {
    done: 'bg-green-500/20 text-green-400',
    pending: 'bg-yellow-500/20 text-yellow-400',
    rejected: 'bg-red-500/20 text-red-300',
}

export function DashboardProfileRequestsPage() {
    const queryClient = useQueryClient()
    const [status, setStatus] = useState<'' | ProfileRequestStatus>('pending')
    const [page, setPage] = useState(1)

    const updateStatus = useMutation({
        mutationFn: ({
            id,
            status,
        }: {
            id: number
            status: ProfileRequestStatus
        }) => adminApi.updateProfileRequestStatus(id, status),
        onSuccess: () =>
            queryClient.invalidateQueries({
                queryKey: adminKeys.profileRequests,
            }),
    })

    const { data, error, isError, isLoading, refetch } = useQuery(
        adminQueries.profileRequests({
            limit: 20,
            page,
            status: status || undefined,
        })
    )

    const rows: ProfileRequest[] = data?.data ?? []
    const loadError = isError
        ? getErrorMessage(error, 'Failed to load profile requests')
        : null
    const { total, totalPages } = pageTotals(data?.meta)

    return (
        <PageContent
            subtitle="Player profiles submitted from the Create Profile form"
            title="Profile Requests">
            <DashboardSection>
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <OptionSelect
                        className="md:w-48"
                        label="Status"
                        onChange={value => {
                            setStatus(value ?? '')
                            setPage(1)
                        }}
                        options={STATUS_OPTIONS}
                        placeholder="All statuses"
                        value={status}
                    />
                    <span className={dashboardHelperClass}>
                        {total} requests
                    </span>
                </div>

                <DashboardError message={updateStatus.error?.message} />
                <DashboardError
                    message={loadError}
                    onRetry={() => void refetch()}
                />

                <DashboardListState
                    emptyMessage={loadError ? null : 'No profile requests'}
                    isEmpty={rows.length === 0}
                    isLoading={isLoading}>
                    <>
                        <div className="space-y-3">
                            {rows.map(request => {
                                const isUpdating =
                                    updateStatus.isPending &&
                                    updateStatus.variables.id === request.id

                                return (
                                    <div
                                        className={`${dashboardInsetCardClass} space-y-4 p-4`}
                                        key={request.id}>
                                        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                                            <div className="min-w-0 space-y-1">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="text-base font-bold text-white">
                                                        {request.rosterName}
                                                    </span>
                                                    {request.role && (
                                                        <span className="text-xs font-semibold text-white/50">
                                                            {roleLabel(
                                                                request.role
                                                            )}
                                                        </span>
                                                    )}
                                                    <span
                                                        className={cn(
                                                            'inline-flex rounded px-2 py-0.5 text-2xs font-bold uppercase',
                                                            STATUS_BADGE_CLASS[
                                                                request.status
                                                            ]
                                                        )}>
                                                        {request.status}
                                                    </span>
                                                </div>
                                                {request.ghostName && (
                                                    <div className="flex items-center gap-2 text-sm text-white/60">
                                                        <span className="truncate">
                                                            {request.ghostName}
                                                        </span>
                                                        <CopyButton
                                                            className="text-white/40 hover:text-white"
                                                            tooltip="Copy Riot ID"
                                                            value={
                                                                request.ghostName
                                                            }>
                                                            <Copy className="h-4 w-4" />
                                                        </CopyButton>
                                                    </div>
                                                )}
                                                <div className="text-xs text-white/40">
                                                    {formatDateTime(
                                                        request.createdAt
                                                    )}
                                                </div>
                                            </div>
                                            <div className="flex shrink-0 gap-2">
                                                {request.status !== 'done' && (
                                                    <Button
                                                        className="h-9 rounded-xl bg-brand-700 px-3 text-sm font-bold text-white"
                                                        isDisabled={isUpdating}
                                                        onPress={() => {
                                                            updateStatus.mutate(
                                                                {
                                                                    id: request.id,
                                                                    status: 'done',
                                                                }
                                                            )
                                                        }}
                                                        size="sm">
                                                        Mark done
                                                    </Button>
                                                )}
                                                {request.status !==
                                                    'rejected' && (
                                                    <Button
                                                        className="h-9 rounded-xl px-3 text-sm font-semibold"
                                                        isDisabled={isUpdating}
                                                        onPress={() => {
                                                            updateStatus.mutate(
                                                                {
                                                                    id: request.id,
                                                                    status: 'rejected',
                                                                }
                                                            )
                                                        }}
                                                        size="sm"
                                                        variant="danger-soft">
                                                        Reject
                                                    </Button>
                                                )}
                                                {request.status !==
                                                    'pending' && (
                                                    <Button
                                                        className="h-9 rounded-xl px-3 text-sm font-semibold text-white/60"
                                                        isDisabled={isUpdating}
                                                        onPress={() => {
                                                            updateStatus.mutate(
                                                                {
                                                                    id: request.id,
                                                                    status: 'pending',
                                                                }
                                                            )
                                                        }}
                                                        size="sm"
                                                        variant="ghost">
                                                        Reopen
                                                    </Button>
                                                )}
                                            </div>
                                        </div>
                                        <div className="grid gap-4 md:grid-cols-3">
                                            <RequestField
                                                label="Discord"
                                                value={request.discord}
                                            />
                                            <RequestField
                                                label="Social Links"
                                                value={request.socialLinks}
                                            />
                                            <RequestField
                                                label="Note"
                                                value={request.note}
                                            />
                                        </div>
                                    </div>
                                )
                            })}
                        </div>

                        <Pagination
                            onChange={setPage}
                            page={page}
                            totalPages={totalPages}
                        />
                    </>
                </DashboardListState>
            </DashboardSection>
        </PageContent>
    )
}

function RequestField({
    label,
    value,
}: {
    label: string
    value: null | string
}) {
    if (!value) return null
    return (
        <div className="space-y-1">
            <div className={dashboardLabelClass}>{label}</div>
            <div className="whitespace-pre-line break-words text-sm text-white/80">
                {value}
            </div>
        </div>
    )
}

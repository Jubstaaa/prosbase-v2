import { useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@heroui/react'
import { Copy } from 'lucide-react'
import { adminApi, getErrorMessage } from '@/lib/api.ts'
import type { ProfileRequest, ProfileRequestStatus } from '@/lib/api.ts'
import { cn, roleLabel } from '@/lib/utils.ts'
import { PageContent } from '@/components/page-content.tsx'
import { AsyncSelect } from '@/components/async-select.tsx'
import type { AsyncSelectOption } from '@/components/async-select.tsx'
import { CopyButton } from '@/components/copy-button.tsx'
import { Pagination } from '@/components/pagination.tsx'
import {
    DashboardError,
    DashboardSection,
    dashboardHelperClass,
    dashboardInsetCardClass,
    dashboardLabelClass,
} from '@/components/dashboard-ui.tsx'

const STATUS_OPTIONS: AsyncSelectOption[] = [
    { value: 'pending', label: 'Pending' },
    { value: 'done', label: 'Done' },
    { value: 'rejected', label: 'Rejected' },
]

const STATUS_BADGE_CLASS: Record<ProfileRequestStatus, string> = {
    pending: 'bg-yellow-500/20 text-yellow-400',
    done: 'bg-green-500/20 text-green-400',
    rejected: 'bg-red-500/20 text-red-300',
}

function formatDate(value: string) {
    return new Date(value).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    })
}

function RequestField({ label, value }: { label: string; value: string | null }) {
    if (!value) return null
    return (
        <div className="space-y-1">
            <div className={dashboardLabelClass}>{label}</div>
            <div className="whitespace-pre-line break-words text-sm text-white/80">{value}</div>
        </div>
    )
}

export function DashboardProfileRequestsPage() {
    const queryClient = useQueryClient()
    const [status, setStatus] = useState<ProfileRequestStatus | ''>('pending')
    const [page, setPage] = useState(1)

    const updateStatus = useMutation({
        mutationFn: ({ id, status }: { id: number; status: ProfileRequestStatus }) => adminApi.updateProfileRequestStatus(id, status),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ['dashboard-profile-requests'] }),
    })

    const { data, isLoading, isError, error } = useQuery({
        queryKey: ['dashboard-profile-requests', status, page],
        queryFn: () => adminApi.getProfileRequests({ page, limit: 20, status: status || undefined }),
        placeholderData: keepPreviousData,
        staleTime: 30_000,
    })

    const rows: ProfileRequest[] = data?.data ?? []
    const loadError = isError ? getErrorMessage(error, 'Failed to load profile requests') : null
    const total = data?.pagination.total ?? 0
    const totalPages = data?.pagination.totalPages ?? 1

    return (
        <PageContent title="Profile Requests" subtitle="Player profiles submitted from the Create Profile form">
            <DashboardSection>
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <AsyncSelect
                        queryKey="dashboard-profile-request-status"
                        placeholder="All statuses"
                        value={status || null}
                        selectedOptions={STATUS_OPTIONS.filter((option) => option.value === status)}
                        onChange={(value) => {
                            setStatus((typeof value === 'string' ? value : '') as ProfileRequestStatus | '')
                            setPage(1)
                        }}
                        className="md:w-48"
                        loadOptions={async () => ({ data: STATUS_OPTIONS })}
                    />
                    <span className={dashboardHelperClass}>{total} requests</span>
                </div>

                <DashboardError message={updateStatus.error?.message} />
                <DashboardError message={loadError} />

                {isLoading ? (
                    <div className="py-12 text-center text-white/50">Loading...</div>
                ) : rows.length === 0 ? (
                    !loadError && <div className="py-12 text-center text-white/50">No profile requests</div>
                ) : (
                    <>
                        <div className="space-y-3">
                            {rows.map((request) => {
                                const isUpdating = updateStatus.isPending && updateStatus.variables?.id === request.id

                                return (
                                    <div key={request.id} className={`${dashboardInsetCardClass} space-y-4 p-4`}>
                                        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                                            <div className="min-w-0 space-y-1">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="text-base font-bold text-white">{request.rosterName}</span>
                                                    {request.role && (
                                                        <span className="text-xs font-semibold text-white/50">
                                                            {roleLabel(request.role)}
                                                        </span>
                                                    )}
                                                    <span
                                                        className={cn(
                                                            'inline-flex rounded px-2 py-0.5 text-[11px] font-bold uppercase',
                                                            STATUS_BADGE_CLASS[request.status],
                                                        )}
                                                    >
                                                        {request.status}
                                                    </span>
                                                </div>
                                                {request.ghostName && (
                                                    <div className="flex items-center gap-2 text-sm text-white/60">
                                                        <span className="truncate">{request.ghostName}</span>
                                                        <CopyButton
                                                            value={request.ghostName}
                                                            tooltip="Copy Riot ID"
                                                            className="text-white/40 hover:text-white"
                                                        >
                                                            <Copy className="h-4 w-4" />
                                                        </CopyButton>
                                                    </div>
                                                )}
                                                <div className="text-xs text-white/40">{formatDate(request.createdAt)}</div>
                                            </div>
                                            <div className="flex shrink-0 gap-2">
                                                {request.status !== 'done' && (
                                                    <Button
                                                        size="sm"
                                                        className="h-9 rounded-xl bg-brand-700 px-3 text-sm font-bold text-white"
                                                        isDisabled={isUpdating}
                                                        onClick={() => updateStatus.mutate({ id: request.id, status: 'done' })}
                                                    >
                                                        Mark done
                                                    </Button>
                                                )}
                                                {request.status !== 'rejected' && (
                                                    <Button
                                                        size="sm"
                                                        variant="danger-soft"
                                                        className="h-9 rounded-xl px-3 text-sm font-semibold"
                                                        isDisabled={isUpdating}
                                                        onClick={() => updateStatus.mutate({ id: request.id, status: 'rejected' })}
                                                    >
                                                        Reject
                                                    </Button>
                                                )}
                                                {request.status !== 'pending' && (
                                                    <Button
                                                        size="sm"
                                                        variant="ghost"
                                                        className="h-9 rounded-xl px-3 text-sm font-semibold text-white/60"
                                                        isDisabled={isUpdating}
                                                        onClick={() => updateStatus.mutate({ id: request.id, status: 'pending' })}
                                                    >
                                                        Reopen
                                                    </Button>
                                                )}
                                            </div>
                                        </div>
                                        <div className="grid gap-4 md:grid-cols-3">
                                            <RequestField label="Discord" value={request.discord} />
                                            <RequestField label="Social Links" value={request.socialLinks} />
                                            <RequestField label="Note" value={request.note} />
                                        </div>
                                    </div>
                                )
                            })}
                        </div>

                        <Pagination page={page} totalPages={totalPages} onChange={setPage} />
                    </>
                )}
            </DashboardSection>
        </PageContent>
    )
}

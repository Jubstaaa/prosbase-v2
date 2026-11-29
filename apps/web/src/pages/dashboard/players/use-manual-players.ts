import { useQuery } from '@tanstack/react-query'
import { type ChangeEvent, useCallback, useRef, useState } from 'react'

import type { AsyncSelectOption } from '@/components/filters/async-select.tsx'
import type {
    AccountsFilter,
    ManualPlayer,
    SourceFilter,
} from '@/pages/dashboard/players/players.types.ts'

import { useConfirmDialog } from '@/hooks/use-confirm-dialog.ts'
import { adminApi } from '@/lib/admin-api.ts'
import { getErrorMessage } from '@/lib/api-core.ts'
import { adminQueries } from '@/pages/dashboard/dashboard.queries.ts'
import { pageTotals } from '@/pages/dashboard/page-totals.ts'
import {
    createEmptyFormState,
    mapPlayerToFormState,
    type PlayerFormState,
} from '@/pages/dashboard/players/players-form.ts'
import { usePlayerMutations } from '@/pages/dashboard/use-dashboard-mutations.ts'

interface ManualPlayersQuery {
    accounts: AccountsFilter
    page: number
    search: string
    source: SourceFilter
}

export function useManualPlayers({
    accounts,
    page,
    search,
    source,
}: ManualPlayersQuery) {
    const { data, error, isError, isLoading, refetch } = useQuery(
        adminQueries.manualPlayers({
            accounts: accounts || undefined,
            limit: 20,
            page,
            search: search || undefined,
            source,
        })
    )

    const players: ManualPlayer[] = data?.data ?? []
    const loadError = isError
        ? getErrorMessage(error, 'Failed to load players')
        : null
    const { total, totalPages } = pageTotals(data?.meta)

    return { isLoading, loadError, players, refetch, total, totalPages }
}

export function usePlayerActions() {
    const mutations = usePlayerMutations()
    const [isEditorOpen, setIsEditorOpen] = useState(false)
    const [isMergeOpen, setIsMergeOpen] = useState(false)
    const [editingPlayer, setEditingPlayer] = useState<ManualPlayer | null>(
        null
    )
    const [form, setForm] = useState<PlayerFormState>(createEmptyFormState)
    const [isUploading, setIsUploading] = useState(false)
    const [actionError, setActionError] = useState('')
    const [mergeTargetId, setMergeTargetId] = useState<null | string>(null)
    const [mergeTargetOption, setMergeTargetOption] =
        useState<AsyncSelectOption | null>(null)
    const fileInputRef = useRef<HTMLInputElement | null>(null)
    const { confirm, dialogProps: confirmDialogProps } = useConfirmDialog()

    const resetForm = useCallback(() => {
        setEditingPlayer(null)
        setForm(createEmptyFormState())
        setIsEditorOpen(false)
        setActionError('')
    }, [])

    const openCreateModal = useCallback(() => {
        setEditingPlayer(null)
        setForm(createEmptyFormState())
        setActionError('')
        setIsEditorOpen(true)
    }, [])

    const openEditModal = useCallback((player: ManualPlayer) => {
        setEditingPlayer(player)
        setForm(mapPlayerToFormState(player))
        setActionError('')
        setIsEditorOpen(true)
    }, [])

    const openMergeModal = useCallback((player: ManualPlayer) => {
        setEditingPlayer(player)
        setMergeTargetId(null)
        setMergeTargetOption(null)
        setActionError('')
        setIsMergeOpen(true)
    }, [])

    const closeMergeModal = useCallback(() => {
        setIsMergeOpen(false)
        setEditingPlayer(null)
        setMergeTargetId(null)
        setMergeTargetOption(null)
        setActionError('')
    }, [])

    const setField = useCallback(
        <K extends keyof PlayerFormState>(
            key: K,
            value: PlayerFormState[K]
        ) => {
            setForm(prev => ({ ...prev, [key]: value }))
        },
        []
    )

    const savePlayer = useCallback(async () => {
        if (!form.rosterName.trim()) return

        setActionError('')

        try {
            const payload = {
                birthdate: form.birthdate || null,
                nationalities: form.nationalities
                    .split(',')
                    .map(value => value.trim().toUpperCase())
                    .filter(Boolean),
                photo: form.photo.trim() || null,
                puuids: form.puuids,
                realName: form.realName.trim() || null,
                role: form.role.trim() || null,
                rosterName: form.rosterName.trim(),
                socialLinks: form.socialLinks
                    .map(entry => ({
                        link: entry.link.trim(),
                        platform: entry.platform.trim().toUpperCase(),
                    }))
                    .filter(entry => entry.platform && entry.link),
                teamId: form.teamId ? Number(form.teamId) : null,
            }

            await mutations.save.mutateAsync({
                id: editingPlayer?.id ?? null,
                payload,
            })
            resetForm()
        } catch (error) {
            setActionError(getErrorMessage(error, 'Failed to save player'))
        }
    }, [editingPlayer, form, mutations.save, resetForm])

    const deletePlayer = useCallback(
        async (player: ManualPlayer) => {
            const ok = await confirm({
                message: `Delete manual player "${player.rosterName ?? player.slug}"?`,
                title: 'Delete manual player',
            })
            if (!ok) return

            setActionError('')
            try {
                await mutations.remove.mutateAsync(player.id)
            } catch (error) {
                setActionError(
                    getErrorMessage(error, 'Failed to delete player')
                )
            }
        },
        [confirm, mutations.remove]
    )

    const toggleWomenLeague = useCallback(
        async (player: ManualPlayer) => {
            setActionError('')
            try {
                await mutations.setWomenLeague.mutateAsync({
                    id: player.id,
                    womenLeague: !player.womenLeague,
                })
            } catch (error) {
                setActionError(
                    getErrorMessage(error, 'Failed to update player')
                )
            }
        },
        [mutations.setWomenLeague]
    )

    const mergePlayer = useCallback(async () => {
        if (!editingPlayer || !mergeTargetId) return

        setActionError('')
        try {
            await mutations.merge.mutateAsync({
                id: editingPlayer.id,
                targetPlayerId: Number(mergeTargetId),
            })
            closeMergeModal()
        } catch (error) {
            setActionError(getErrorMessage(error, 'Failed to merge player'))
        }
    }, [closeMergeModal, editingPlayer, mergeTargetId, mutations.merge])

    const handleUploadClick = useCallback(() => {
        fileInputRef.current?.click()
    }, [])

    const handleFileChange = useCallback(
        async (event: ChangeEvent<HTMLInputElement>) => {
            const file = event.target.files?.[0]
            if (!file) return

            setIsUploading(true)
            setActionError('')
            try {
                const result = await adminApi.uploadPlayerImage(file)
                setField('photo', result.url)
            } catch (error) {
                setActionError(getErrorMessage(error, 'Failed to upload image'))
            } finally {
                event.target.value = ''
                setIsUploading(false)
            }
        },
        [setField]
    )

    return {
        actionError,
        closeMergeModal,
        confirmDialogProps,
        deletePlayer,
        editingPlayer,
        fileInputRef,
        form,
        handleFileChange,
        handleUploadClick,
        isEditorOpen,
        isMergeOpen,
        isSubmitting: mutations.save.isPending || mutations.merge.isPending,
        isUploading,
        mergePlayer,
        mergeTargetId,
        mergeTargetOption,
        openCreateModal,
        openEditModal,
        openMergeModal,
        resetForm,
        savePlayer,
        setField,
        setMergeTargetId,
        setMergeTargetOption,
        toggleWomenLeague,
    }
}

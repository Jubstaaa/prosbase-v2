import { type ChangeEvent, useCallback, useRef, useState } from 'react'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { adminApi, getErrorMessage } from '@/lib/api.ts'
import type { AsyncSelectOption } from '@/components/async-select.tsx'
import { useConfirmDialog } from '@/components/use-confirm-dialog.ts'
import { createEmptyFormState, mapPlayerToFormState, type PlayerFormState } from '@/pages/dashboard/players-form.ts'
import type { AccountsFilter, ManualPlayer, SourceFilter } from '@/pages/dashboard/players.types.ts'

interface ManualPlayersQuery {
    page: number
    search: string
    source: SourceFilter
    accounts: AccountsFilter
}

export function useManualPlayers({ page, search, source, accounts }: ManualPlayersQuery) {
    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ['dashboard-manual-players', page, search, source, accounts],
        queryFn: () =>
            adminApi.getManualPlayers({
                page,
                limit: 20,
                search: search || undefined,
                source,
                accounts: accounts || undefined,
            }),
        placeholderData: keepPreviousData,
    })

    const players: ManualPlayer[] = data?.data ?? []
    const loadError = isError ? getErrorMessage(error, 'Failed to load players') : null
    const total = data?.pagination?.total ?? 0
    const totalPages = data?.pagination?.totalPages ?? 1

    return { players, loadError, total, totalPages, isLoading, refetch }
}

export function usePlayerActions(refetch: () => Promise<unknown>) {
    const [isEditorOpen, setIsEditorOpen] = useState(false)
    const [isMergeOpen, setIsMergeOpen] = useState(false)
    const [editingPlayer, setEditingPlayer] = useState<ManualPlayer | null>(null)
    const [form, setForm] = useState<PlayerFormState>(createEmptyFormState)
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [isUploading, setIsUploading] = useState(false)
    const [actionError, setActionError] = useState('')
    const [mergeTargetId, setMergeTargetId] = useState<string | null>(null)
    const [mergeTargetOption, setMergeTargetOption] = useState<AsyncSelectOption | null>(null)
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

    const setField = useCallback(<K extends keyof PlayerFormState>(key: K, value: PlayerFormState[K]) => {
        setForm((prev) => ({ ...prev, [key]: value }))
    }, [])

    const savePlayer = useCallback(async () => {
        if (!form.rosterName.trim()) return

        setIsSubmitting(true)
        setActionError('')

        try {
            const payload = {
                rosterName: form.rosterName.trim(),
                realName: form.realName.trim() || null,
                role: form.role.trim() || null,
                birthdate: form.birthdate || null,
                teamId: form.teamId ? Number(form.teamId) : null,
                photo: form.photo.trim() || null,
                nationalities: form.nationalities
                    .split(',')
                    .map((value) => value.trim().toUpperCase())
                    .filter(Boolean),
                summonerIds: form.summonerIds,
                socialLinks: form.socialLinks
                    .map((entry) => ({
                        platform: entry.platform.trim().toUpperCase(),
                        link: entry.link.trim(),
                    }))
                    .filter((entry) => entry.platform && entry.link),
            }

            if (editingPlayer) {
                await adminApi.updateManualPlayer(editingPlayer.id, payload)
            } else {
                await adminApi.createManualPlayer(payload)
            }

            resetForm()
            await refetch()
        } catch (error) {
            setActionError(getErrorMessage(error, 'Failed to save player'))
        } finally {
            setIsSubmitting(false)
        }
    }, [editingPlayer, form, refetch, resetForm])

    const deletePlayer = useCallback(
        async (player: ManualPlayer) => {
            const ok = await confirm({
                title: 'Delete manual player',
                message: `Delete manual player "${player.rosterName ?? player.slug}"?`,
            })
            if (!ok) return

            setActionError('')
            try {
                await adminApi.deleteManualPlayer(player.id)
                await refetch()
            } catch (error) {
                setActionError(getErrorMessage(error, 'Failed to delete player'))
            }
        },
        [confirm, refetch],
    )

    const toggleWomenLeague = useCallback(
        async (player: ManualPlayer) => {
            setActionError('')
            try {
                await adminApi.setPlayerWomenLeague(player.id, !player.womenLeague)
                await refetch()
            } catch (error) {
                setActionError(getErrorMessage(error, 'Failed to update player'))
            }
        },
        [refetch],
    )

    const mergePlayer = useCallback(async () => {
        if (!editingPlayer || !mergeTargetId) return

        setIsSubmitting(true)
        setActionError('')
        try {
            await adminApi.mergeManualPlayer(editingPlayer.id, Number(mergeTargetId))
            closeMergeModal()
            await refetch()
        } catch (error) {
            setActionError(getErrorMessage(error, 'Failed to merge player'))
        } finally {
            setIsSubmitting(false)
        }
    }, [closeMergeModal, editingPlayer, mergeTargetId, refetch])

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
        [setField],
    )

    return {
        isEditorOpen,
        isMergeOpen,
        editingPlayer,
        form,
        isSubmitting,
        isUploading,
        actionError,
        mergeTargetId,
        mergeTargetOption,
        setMergeTargetId,
        setMergeTargetOption,
        fileInputRef,
        resetForm,
        openCreateModal,
        openEditModal,
        openMergeModal,
        closeMergeModal,
        setField,
        savePlayer,
        deletePlayer,
        toggleWomenLeague,
        mergePlayer,
        handleUploadClick,
        handleFileChange,
        confirmDialogProps,
    }
}

import type { ChangeEvent, RefObject } from 'react'

import type {
    PlayerFormState,
    SetPlayerField,
} from '@/pages/dashboard/players/players-form.ts'

import { Button } from '@/components/ui/button.tsx'
import {
    DashboardError,
    DashboardModal,
} from '@/features/dashboard/dashboard-ui.tsx'
import {
    NationalitiesField,
    PhotoField,
    RoleField,
    SummonersField,
    TeamField,
    TextInputField,
} from '@/pages/dashboard/players/players-editor-fields.tsx'
import { PlayerSocialLinksField } from '@/pages/dashboard/players/players-social-links-field.tsx'

interface PlayerEditorModalProps {
    actionError: string
    fileInputRef: RefObject<HTMLInputElement | null>
    form: PlayerFormState
    isEditing: boolean
    isOpen: boolean
    isSubmitting: boolean
    isUploading: boolean
    onClose: () => void
    onFileChange: (event: ChangeEvent<HTMLInputElement>) => void
    onSave: () => Promise<void>
    onUploadClick: () => void
    setField: SetPlayerField
}

export function PlayerEditorModal({
    actionError,
    fileInputRef,
    form,
    isEditing,
    isOpen,
    isSubmitting,
    isUploading,
    onClose,
    onFileChange,
    onSave,
    onUploadClick,
    setField,
}: PlayerEditorModalProps) {
    return (
        <DashboardModal
            description="Manual players are edited here. Leaguepedia records are read-only."
            footer={
                <EditorFooter
                    isEditing={isEditing}
                    isSubmitting={isSubmitting}
                    onClose={onClose}
                />
            }
            isOpen={isOpen}
            onClose={onClose}
            size="xl"
            title={isEditing ? 'Edit Manual Player' : 'Add Manual Player'}>
            <form
                className="space-y-4"
                id="manual-player-form"
                onSubmit={event => {
                    event.preventDefault()

                    void onSave()
                }}>
                <div className="grid gap-4 lg:grid-cols-2">
                    <TextInputField
                        field="rosterName"
                        form={form}
                        label="Roster Name"
                        required
                        setField={setField}
                    />
                    <TextInputField
                        field="realName"
                        form={form}
                        label="Real Name"
                        setField={setField}
                    />
                    <RoleField form={form} setField={setField} />
                    <TextInputField
                        field="birthdate"
                        form={form}
                        label="Birthdate"
                        setField={setField}
                        type="date"
                    />
                </div>

                <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_220px]">
                    <TeamField form={form} setField={setField} />
                    <PhotoField
                        fileInputRef={fileInputRef}
                        form={form}
                        isUploading={isUploading}
                        onFileChange={onFileChange}
                        onUploadClick={onUploadClick}
                        setField={setField}
                    />
                </div>

                <SummonersField form={form} setField={setField} />

                <NationalitiesField form={form} setField={setField} />

                <PlayerSocialLinksField
                    onChange={socialLinks => {
                        setField('socialLinks', socialLinks)
                    }}
                    socialLinks={form.socialLinks}
                />

                <DashboardError message={actionError} />
            </form>
        </DashboardModal>
    )
}

function EditorFooter({
    isEditing,
    isSubmitting,
    onClose,
}: {
    isEditing: boolean
    isSubmitting: boolean
    onClose: () => void
}) {
    return (
        <>
            <Button
                className="h-10 rounded-xl px-4 text-sm font-semibold text-white/60"
                onClick={onClose}
                type="button"
                variant="ghost">
                Cancel
            </Button>
            <Button
                className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                disabled={isSubmitting}
                form="manual-player-form"
                type="submit">
                {isSubmitting
                    ? 'Saving...'
                    : isEditing
                      ? 'Save Changes'
                      : 'Create Player'}
            </Button>
        </>
    )
}

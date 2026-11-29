import { describe, expect, test } from 'bun:test'

import { exclusiveSelection } from './toggle-selection.ts'

const ROLES = ['top', 'mid', 'bot'] as const

describe('exclusiveSelection', () => {
    test('picks the option just pressed, dropping the one before it', () => {
        expect(exclusiveSelection(new Set(['mid', 'top']), ROLES, 'top')).toBe(
            'mid'
        )
        expect(exclusiveSelection(new Set(['bot']), ROLES, null)).toBe('bot')
    })

    test('is nothing when the selected option is pressed again', () => {
        expect(exclusiveSelection(new Set(), ROLES, 'mid')).toBeNull()
    })
})

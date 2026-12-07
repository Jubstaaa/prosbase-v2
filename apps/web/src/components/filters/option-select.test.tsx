import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, mock, test } from 'bun:test'

import { OptionSelect } from './option-select.tsx'

afterEach(cleanup)

const OPTIONS = [
    { label: 'Korea', value: 'KR' },
    { label: 'Europe West', value: 'EUW' },
] as const

describe('OptionSelect', () => {
    test('is a named button showing the placeholder until something is picked', () => {
        render(
            <OptionSelect
                label="Region"
                onChange={() => {}}
                options={OPTIONS}
                placeholder="All Regions"
                value={null}
            />
        )

        expect(
            screen.getByRole('combobox', { name: 'Region' }).textContent
        ).toContain('All Regions')
    })

    test('shows the picked option and reports the typed value of a new pick', async () => {
        const onChange = mock((_value: 'EUW' | 'KR' | null) => {})
        render(
            <OptionSelect
                label="Region"
                onChange={onChange}
                options={OPTIONS}
                placeholder="All Regions"
                value="KR"
            />
        )
        expect(
            screen.getByRole('combobox', { name: 'Region' }).textContent
        ).toContain('Korea')

        fireEvent.click(screen.getByRole('combobox', { name: 'Region' }))
        fireEvent.click(
            await screen.findByRole('option', { name: 'Europe West' })
        )

        expect(onChange).toHaveBeenCalledWith('EUW')
    })
})

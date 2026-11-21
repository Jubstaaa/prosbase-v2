import { afterEach, describe, expect, mock, test } from 'bun:test'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

import { OptionSelect } from './option-select.tsx'

afterEach(cleanup)

const OPTIONS = [
    { value: 'KR', label: 'Korea' },
    { value: 'EUW', label: 'Europe West' },
] as const

describe('OptionSelect', () => {
    test('is a named button showing the placeholder until something is picked', () => {
        render(<OptionSelect label="Region" placeholder="All Regions" options={OPTIONS} value={null} onChange={() => {}} />)

        expect(screen.getByRole('button', { name: /Region/ }).textContent).toContain('All Regions')
    })

    test('shows the picked option and reports the typed value of a new pick', async () => {
        const onChange = mock((_value: 'KR' | 'EUW' | null) => {})
        render(<OptionSelect label="Region" placeholder="All Regions" options={OPTIONS} value="KR" onChange={onChange} />)
        expect(screen.getByRole('button', { name: /Region/ }).textContent).toContain('Korea')

        fireEvent.click(screen.getByRole('button', { name: /Region/ }))
        fireEvent.click(await screen.findByRole('option', { name: 'Europe West' }))

        expect(onChange).toHaveBeenCalledWith('EUW')
    })
})

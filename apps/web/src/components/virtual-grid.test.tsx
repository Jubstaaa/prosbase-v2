import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'

import { InViewport } from '@/test/viewport.tsx'

import { VirtualGrid } from './virtual-grid.tsx'

const initialWidth = window.innerWidth

const { happyDOM } = window as unknown as {
    happyDOM: { setInnerWidth(width: number): void }
}

function resizeTo(width: number) {
    act(() => {
        happyDOM.setInnerWidth(width)
        window.dispatchEvent(new Event('resize'))
    })
}

afterEach(() => {
    happyDOM.setInnerWidth(initialWidth)
    cleanup()
})

function columns() {
    return screen.getByTestId('virtuoso-item-list').style.gridTemplateColumns
}

function renderGrid() {
    return render(
        <InViewport>
            <VirtualGrid
                columns={{ default: 1, md: 2, xl: 3 }}
                estimateRowSize={100}
                items={['Faker', 'Chovy', 'Caps']}
                renderItem={(name, index) => (
                    <span>{`${index + 1}. ${name}`}</span>
                )}
            />
        </InViewport>
    )
}

describe('VirtualGrid', () => {
    test('renders each item with its index', () => {
        renderGrid()

        expect(screen.getByText('1. Faker')).toBeTruthy()
        expect(screen.getByText('3. Caps')).toBeTruthy()
    })

    test('reserves the estimated height of its rows before measuring them, so content below it does not jump down', () => {
        resizeTo(800)
        const names = Array.from(
            { length: 7 },
            (_, index) => `Player ${index + 1}`
        )
        const { container } = render(
            <VirtualGrid
                columns={{ default: 1, md: 2 }}
                estimateRowSize={100}
                gap={12}
                items={names}
                renderItem={name => <span>{name}</span>}
            />
        )

        expect(
            (container.firstElementChild as HTMLElement).style.minHeight
        ).toBe('388px')
    })

    test('drops the reserve once its rows are measured, so an overestimate leaves no gap below them', async () => {
        const names = Array.from(
            { length: 7 },
            (_, index) => `Player ${index + 1}`
        )
        const { container } = render(
            <InViewport>
                <VirtualGrid
                    columns={{ default: 1 }}
                    estimateRowSize={300}
                    items={names}
                    renderItem={name => <span>{name}</span>}
                />
            </InViewport>
        )

        await screen.findByText('Player 1')
        await waitFor(() =>
            expect(
                (container.firstElementChild as HTMLElement).style.minHeight
            ).toBe('')
        )
    })

    test('uses the column count of the widest breakpoint the window reaches, and follows resizes', () => {
        resizeTo(390)
        renderGrid()
        expect(columns()).toBe('repeat(1, minmax(0, 1fr))')

        resizeTo(800)
        expect(columns()).toBe('repeat(2, minmax(0, 1fr))')

        resizeTo(1300)
        expect(columns()).toBe('repeat(3, minmax(0, 1fr))')
    })
})

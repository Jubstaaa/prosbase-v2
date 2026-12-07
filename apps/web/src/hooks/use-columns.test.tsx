import { act } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'
import { hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'

import { useColumns } from './use-columns.ts'

const COLUMNS = { default: 1, lg: 3 }
const initialWidth = window.innerWidth
const { happyDOM } = window as unknown as {
    happyDOM: { setInnerWidth(width: number): void }
}

let root: Root | undefined

afterEach(() => {
    act(() => root?.unmount())
    happyDOM.setInnerWidth(initialWidth)
})

function Columns() {
    return <span>{useColumns(COLUMNS)}</span>
}

describe('useColumns', () => {
    test('renders the default on the server and the window columns once hydrated', () => {
        const container = document.createElement('div')
        container.innerHTML = renderToString(<Columns />)
        expect(container.textContent).toBe('1')

        happyDOM.setInnerWidth(1300)
        act(() => {
            root = hydrateRoot(container, <Columns />)
        })

        expect(container.textContent).toBe('3')
    })
})

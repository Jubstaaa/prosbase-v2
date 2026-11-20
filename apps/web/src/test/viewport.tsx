import type { ReactNode } from 'react'
import { VirtuosoGridMockContext, VirtuosoMockContext } from 'react-virtuoso'

// happy-dom lays nothing out, so virtual lists measure a zero-sized viewport and render no
// rows. react-virtuoso's own mock contexts give them fixed sizes, enough for a few screens.
export function InViewport({ children }: { children: ReactNode }) {
    return (
        <VirtuosoMockContext.Provider value={{ viewportHeight: 2000, itemHeight: 100 }}>
            <VirtuosoGridMockContext.Provider value={{ viewportHeight: 2000, viewportWidth: 1000, itemHeight: 100, itemWidth: 1000 }}>
                {children}
            </VirtuosoGridMockContext.Provider>
        </VirtuosoMockContext.Provider>
    )
}

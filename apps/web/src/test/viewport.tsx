import type { ReactNode } from 'react'

import { VirtuosoGridMockContext, VirtuosoMockContext } from 'react-virtuoso'

export function InViewport({ children }: { children: ReactNode }) {
    return (
        <VirtuosoMockContext.Provider
            value={{ itemHeight: 100, viewportHeight: 2000 }}>
            <VirtuosoGridMockContext.Provider
                value={{
                    itemHeight: 100,
                    itemWidth: 1000,
                    viewportHeight: 2000,
                    viewportWidth: 1000,
                }}>
                {children}
            </VirtuosoGridMockContext.Provider>
        </VirtuosoMockContext.Provider>
    )
}

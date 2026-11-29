import { useEffect, useRef } from 'react'

import { CYCLE_MS, scrollKeyframes } from './auto-scroll.ts'

export function AutoScrollList({ children }: { children: React.ReactNode }) {
    const viewport = useRef<HTMLDivElement>(null)
    const content = useRef<HTMLDivElement>(null)

    useEffect(() => {
        const viewportEl = viewport.current
        const contentEl = content.current
        if (!viewportEl || !contentEl) return

        let animation: Animation | undefined
        const sync = () => {
            animation?.cancel()
            const keyframes = scrollKeyframes(
                contentEl.offsetHeight - viewportEl.clientHeight
            )
            animation = keyframes
                ? contentEl.animate(keyframes, {
                      duration: CYCLE_MS,
                      iterations: Infinity,
                  })
                : undefined
        }

        const observer = new ResizeObserver(sync)
        observer.observe(viewportEl)
        observer.observe(contentEl)
        return () => {
            observer.disconnect()
            animation?.cancel()
        }
    }, [])

    return (
        <div className="h-[216px] max-h-[216px] overflow-hidden" ref={viewport}>
            <div className="flex flex-col gap-1" ref={content}>
                {children}
            </div>
        </div>
    )
}

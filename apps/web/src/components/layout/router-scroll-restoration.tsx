import { useEffect, useEffectEvent } from 'react'
import { NavigationType, useLocation, useNavigationType } from 'react-router'

export function RouterScrollRestoration() {
    const { pathname, hash } = useLocation()
    const navigationType = useNavigationType()

    const scrollToTop = useEffectEvent(() => {
        if (hash) return
        if (navigationType === NavigationType.Pop) return

        const scrollContainer = document.getElementById('scroll-container')

        if (scrollContainer) {
            scrollContainer.scrollTo({ top: 0, left: 0, behavior: 'auto' })
            return
        }

        window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
    })

    // A new page starts at the top; a filter change in the query keeps the reader where they are.
    useEffect(() => {
        scrollToTop()
    }, [pathname, hash])

    return null
}

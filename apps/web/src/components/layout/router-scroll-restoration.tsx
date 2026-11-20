import { useEffect } from 'react'
import { NavigationType, useLocation, useNavigationType } from 'react-router-dom'

export function RouterScrollRestoration() {
    const location = useLocation()
    const navigationType = useNavigationType()

    useEffect(() => {
        if (location.hash) return
        if (navigationType === NavigationType.Pop) return

        const scrollContainer = document.getElementById('scroll-container')

        if (scrollContainer) {
            scrollContainer.scrollTo({ top: 0, left: 0, behavior: 'auto' })
            return
        }

        window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
    }, [location.pathname, location.search, location.hash, navigationType])

    return null
}

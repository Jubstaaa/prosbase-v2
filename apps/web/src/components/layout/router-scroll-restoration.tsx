import { useEffect, useEffectEvent } from 'react'
import { NavigationType, useLocation, useNavigationType } from 'react-router'

export function RouterScrollRestoration() {
    const { hash, pathname } = useLocation()
    const navigationType = useNavigationType()

    const scrollToTop = useEffectEvent(() => {
        if (hash) return
        if (navigationType === NavigationType.Pop) return

        const scrollContainer = document.getElementById('scroll-container')

        if (scrollContainer) {
            scrollContainer.scrollTo({ behavior: 'auto', left: 0, top: 0 })
            return
        }

        window.scrollTo({ behavior: 'auto', left: 0, top: 0 })
    })

    useEffect(() => {
        scrollToTop()
    }, [pathname, hash])

    return null
}

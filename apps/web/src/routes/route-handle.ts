export interface RouteHandle {
    serverRendered?: boolean
}

export const SERVER_RENDERED: RouteHandle = { serverRendered: true }

export function rendersOnServer(handle: unknown): boolean {
    return (handle as RouteHandle | undefined)?.serverRendered === true
}

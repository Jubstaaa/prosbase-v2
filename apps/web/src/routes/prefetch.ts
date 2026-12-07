import type { LoaderFunctionArgs } from 'react-router'

export function prefetch(
    name: string,
    start: (param: string) => Promise<unknown>
) {
    return ({ params }: LoaderFunctionArgs) => {
        const param = params[name]
        if (param) void start(param)
        return null
    }
}

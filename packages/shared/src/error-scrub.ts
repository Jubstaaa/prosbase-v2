import { scrubEvent } from '@jubstaa/glitchtip'

type ScrubbableEvent = Parameters<typeof scrubEvent>[0]

const URL_WITH_QUERY =
    /((?:\bhttps?:\/\/|(?<![\w.])\/)[^\s?#"'<>]*)[?#][^\s"'<>]*/g

export function scrubReport<E extends ScrubbableEvent>(event: E): E {
    return JSON.parse(
        JSON.stringify(scrubEvent(event)),
        (_key, value: unknown) =>
            typeof value === 'string' ? withoutUrlQueries(value) : value
    ) as E
}

export function withoutUrlQueries(text: string): string {
    return text.replaceAll(URL_WITH_QUERY, '$1')
}

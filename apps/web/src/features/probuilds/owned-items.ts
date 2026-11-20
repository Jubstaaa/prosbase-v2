export function ownedItems(items: Array<number | null>) {
    return items.filter((id): id is number => id != null && id > 0)
}

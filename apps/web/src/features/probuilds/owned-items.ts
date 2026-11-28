export function ownedItems(items: (null | number)[]) {
    return items.filter((id): id is number => id != null && id > 0)
}

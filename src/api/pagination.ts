export type CursorPage<TItem> = {
  items: TItem[];
  next_cursor: string | null;
};

export function hasNextPage(
  page: Pick<CursorPage<unknown>, 'next_cursor'>,
): boolean {
  return page.next_cursor !== null;
}

export async function collectCursorPages<
  TItem,
  TPage extends CursorPage<TItem>,
>(fetchPage: (cursor: string | undefined) => Promise<TPage>): Promise<TItem[]> {
  const items: TItem[] = [];
  let cursor: string | undefined;
  while (true) {
    const page = await fetchPage(cursor);
    items.push(...page.items);
    if (page.next_cursor === null) {
      return items;
    }
    cursor = page.next_cursor;
  }
}

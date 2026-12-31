import { collectCursorPages, hasNextPage } from '@/api/pagination';

test('next_cursor が null のページで終了する', async () => {
  const fetchPage = jest
    .fn()
    .mockResolvedValueOnce({ items: ['a', 'b'], next_cursor: 'cursor-2' })
    .mockResolvedValueOnce({ items: ['c'], next_cursor: null });

  const items = await collectCursorPages(fetchPage);

  expect(items).toEqual(['a', 'b', 'c']);
  expect(fetchPage).toHaveBeenNthCalledWith(1, undefined);
  expect(fetchPage).toHaveBeenNthCalledWith(2, 'cursor-2');
  expect(fetchPage).toHaveBeenCalledTimes(2);
  expect(hasNextPage({ next_cursor: 'cursor-2' })).toBe(true);
  expect(hasNextPage({ next_cursor: null })).toBe(false);
});

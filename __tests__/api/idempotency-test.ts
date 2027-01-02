import { ApiClient, type FetchInit } from '@/api/client';

test('送信失敗後の同じ内容の再送では同じ Idempotency-Key を使う', async () => {
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          id: 'ride-1',
          started_at: '2026-09-12T09:00:00+09:00',
          status: 'recording',
          stops: [],
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    );
  const client = new ApiClient({
    serverUrl: 'http://127.0.0.1:8000',
    getAccessToken: () => 'token-123',
    fetchImpl: fetchMock,
  });
  const input = { started_at: '2026-09-12T09:00:00+09:00' };

  const first = await client.startRide(input);
  expect(first.isErr()).toBe(true);
  if (first.isErr()) {
    expect(first.error).toMatchObject({ code: 'network_error' });
  }
  expect((await client.startRide(input)).isOk()).toBe(true);

  const firstKey = fetchMock.mock.calls[0][1].headers['Idempotency-Key'];
  const secondKey = fetchMock.mock.calls[1][1].headers['Idempotency-Key'];
  expect(firstKey).toMatch(
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
  );
  expect(secondKey).toBe(firstKey);
});

test('内容が違う再送と成功後の操作では別の Idempotency-Key を使う', async () => {
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockRejectedValueOnce(new Error('offline'))
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          id: 'ride-1',
          started_at: '2026-09-12T09:00:00+09:00',
          status: 'recording',
          stops: [],
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    )
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          id: 'ride-2',
          started_at: '2026-09-12T10:00:00+09:00',
          status: 'recording',
          stops: [],
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    );
  const client = new ApiClient({
    serverUrl: 'http://127.0.0.1:8000',
    getAccessToken: () => 'token-123',
    fetchImpl: fetchMock,
  });

  const first = await client.startRide({
    started_at: '2026-09-12T09:00:00+09:00',
  });
  expect(first.isErr()).toBe(true);
  if (first.isErr()) {
    expect(first.error).toMatchObject({ code: 'network_error' });
  }
  const second = await client.startRide({
    started_at: '2026-09-12T10:00:00+09:00',
  });
  expect(second.isErr()).toBe(true);
  if (second.isErr()) {
    expect(second.error).toMatchObject({ code: 'network_error' });
  }
  expect(
    (
      await client.startRide({ started_at: '2026-09-12T09:00:00+09:00' })
    ).isOk(),
  ).toBe(true);
  expect(
    (
      await client.startRide({ started_at: '2026-09-12T09:00:00+09:00' })
    ).isOk(),
  ).toBe(true);

  const keys = fetchMock.mock.calls.map(
    (call) => call[1].headers['Idempotency-Key'],
  );
  expect(keys[1]).not.toBe(keys[0]);
  expect(keys[2]).toBe(keys[0]);
  expect(keys[3]).not.toBe(keys[0]);
});

test('createPost でも失敗後の同じ内容の再送で同じ Idempotency-Key を使う', async () => {
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ id: 'post-1', visibility: 'friends' }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  const client = new ApiClient({
    serverUrl: 'http://127.0.0.1:8000',
    getAccessToken: () => 'token-123',
    fetchImpl: fetchMock,
  });
  const input = { text: '海沿いを走ってきました。' };

  const first = await client.createPost(input);
  expect(first.isErr()).toBe(true);
  if (first.isErr()) {
    expect(first.error).toMatchObject({ code: 'network_error' });
  }
  expect((await client.createPost(input)).isOk()).toBe(true);

  const firstKey = fetchMock.mock.calls[0][1].headers['Idempotency-Key'];
  const secondKey = fetchMock.mock.calls[1][1].headers['Idempotency-Key'];
  expect(firstKey).toBeDefined();
  expect(secondKey).toBe(firstKey);
  expect(fetchMock.mock.calls[1][0]).toBe('http://127.0.0.1:8000/v1/posts');
});

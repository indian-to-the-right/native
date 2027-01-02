import { fireEvent, render, screen } from '@testing-library/react-native';
import { errAsync, okAsync } from 'neverthrow';
import { useState } from 'react';

import { parseErrorBody } from '@/api/errors';
import type { Place, Route } from '@/api/generated/types';
import { RoutePlanner, type RoutePreview } from '@/components/map/RoutePlanner';
import type { MapsApi } from '@/maps/maps-api';
import { decodeRoutePolyline } from '@/maps/route-polyline';

const ORIGIN = { latitude: 38.5, longitude: -120.2 };
const PARK: Place = {
  place_id: 'park',
  name: '海辺公園',
  address: '公園通り',
  location: { latitude: 43.252, longitude: -126.453 },
  attributions: [],
};
const CAFE: Place = { ...PARK, place_id: 'cafe', name: '喫茶店' };
const DIRECT: Route = {
  distance_m: 8000,
  duration_s: 600,
  travel_mode: 'DRIVE',
  warnings: [],
  legs: [{ to_place_id: 'park', distance_m: 8000, duration_s: 600 }],
  encoded_polyline: '_p~iF~ps|U_ulLnnqC_mqNvxq`@',
  route_token: 'test-token',
};

function Planner({
  api,
  onPreview,
}: {
  api: MapsApi;
  onPreview: (preview: RoutePreview | null) => void;
}) {
  const [preview, setPreview] = useState<RoutePreview | null>(null);
  return (
    <RoutePlanner
      api={api}
      origin={ORIGIN}
      preview={preview}
      onPreviewChange={(next) => {
        onPreview(next);
        setPreview(next);
      }}
    />
  );
}

test('目的地を選び、寄り道の再検索が失敗しても経路を維持して再試行できる', async () => {
  const api = {
    search: jest.fn(() => okAsync({ items: [PARK] })),
    details: jest.fn(() => okAsync(PARK)),
    compute: jest
      .fn()
      .mockReturnValueOnce(okAsync(DIRECT))
      .mockReturnValueOnce(
        errAsync(
          parseErrorBody(422, {
            code: 'route_not_found',
            message: '経路が見つかりませんでした。',
          }),
        ),
      )
      .mockReturnValueOnce(
        okAsync({
          ...DIRECT,
          distance_m: 10_000,
          duration_s: 840,
        }),
      ),
    detours: jest.fn(() =>
      okAsync({
        items: [{ place: CAFE, distance_from_current_m: 500 }],
      }),
    ),
  };
  const onPreview = jest.fn();
  await render(<Planner api={api} onPreview={onPreview} />);
  await fireEvent.press(screen.getByRole('button', { name: '目的地を探す' }));
  await fireEvent.changeText(screen.getByLabelText('施設名・住所'), '公園');
  await fireEvent.press(screen.getByRole('button', { name: '検索' }));
  expect(api.search).toHaveBeenCalledWith(
    { query: '公園', near: ORIGIN },
    expect.anything(),
  );
  await fireEvent.press(await screen.findByText('海辺公園'));

  await fireEvent.press(
    await screen.findByRole('button', { name: '経路を見る' }),
  );
  expect(await screen.findByText('8.0 km · 10 分')).toBeTruthy();
  expect(onPreview).toHaveBeenLastCalledWith(
    expect.objectContaining({
      points: [ORIGIN, { latitude: 40.7, longitude: -120.95 }, PARK.location],
    }),
  );

  await fireEvent.press(screen.getByRole('button', { name: '寄り道を探す' }));
  await fireEvent.press(screen.getByRole('button', { name: '飲食店' }));
  await fireEvent.press(await screen.findByText('喫茶店'));
  expect(await screen.findByText(/経路が見つかりません/)).toBeTruthy();
  expect(onPreview).toHaveBeenCalledTimes(2);

  await fireEvent.press(screen.getByText('喫茶店'));
  expect(api.compute).toHaveBeenLastCalledWith(
    {
      origin: ORIGIN,
      destination_place_id: 'park',
      stopover_place_ids: ['cafe'],
    },
    expect.anything(),
  );
  expect(await screen.findByText('10.0 km · 14 分')).toBeTruthy();
  expect(screen.getByText('経由地 · 喫茶店')).toBeTruthy();
});

test('途中で切れた経路線を表示しない', () => {
  expect(decodeRoutePolyline(DIRECT.encoded_polyline.slice(0, -1))).toBeNull();
  expect(decodeRoutePolyline('~')).toBeNull();
});

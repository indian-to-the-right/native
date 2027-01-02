import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import type { ApiError } from '@/api/errors';
import type { DetourInput, LatLng, Place, Route } from '@/api/generated/types';
import { type MapsApi, mapsApi } from '@/maps/maps-api';
import { decodeRoutePolyline } from '@/maps/route-polyline';

export type RoutePreview = {
  destination: Place;
  stopover?: Place;
  route?: Route;
  points?: LatLng[];
};

type Candidate = {
  place: Place;
  distance?: number | null;
};

const CATEGORIES: { value: DetourInput['category']; label: string }[] = [
  { value: 'convenience_store', label: 'コンビニ' },
  { value: 'store', label: '店舗' },
  { value: 'restaurant', label: '飲食店' },
  { value: 'gas_station', label: '給油所' },
];

function describeError(error: ApiError): string {
  if (error.reason !== 'http') {
    return error.message;
  }
  switch (error.code) {
    case 'unauthorized':
      return '再度ログインしてください。';
    case 'not_found':
      return '施設が見つかりません。別の候補を選んでください。';
    case 'route_not_found':
      return '経路が見つかりません。目的地か寄り道先を変えてお試しください。';
    case 'maps_timeout':
      return '地図サービスの応答がありません。もう一度お試しください。';
    default:
      return error.message;
  }
}

function formatDistance(metres: number): string {
  return metres < 1_000 ? `${metres} m` : `${(metres / 1_000).toFixed(1)} km`;
}

function MapAction({
  title,
  onPress,
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.action, disabled && styles.disabled]}
    >
      <Text style={styles.actionText}>{title}</Text>
    </Pressable>
  );
}

function PlaceAttributions({ place }: { place: Place }) {
  const attributions = new Map(
    place.attributions.map((item) => [
      JSON.stringify([item.provider, item.uri]),
      item,
    ]),
  );
  return Array.from(attributions, ([key, { provider, uri }]) =>
    uri && /^https?:\/\//i.test(uri) ? (
      <Text
        key={key}
        accessibilityRole="link"
        style={styles.link}
        onPress={() => void Linking.openURL(uri).catch(() => undefined)}
      >
        {provider}
      </Text>
    ) : (
      <Text key={key} style={styles.secondary}>
        {provider}
      </Text>
    ),
  );
}

export function RoutePlanner({
  origin,
  preview,
  onPreviewChange,
  api = mapsApi,
}: {
  origin: LatLng | null;
  preview: RoutePreview | null;
  onPreviewChange: (value: RoutePreview | null) => void;
  api?: MapsApi;
}) {
  const [picker, setPicker] = useState<'destination' | 'detour' | null>(null);
  const [query, setQuery] = useState('');
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  function begin() {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setMessage('');
    return controller.signal;
  }

  function openPicker(value: 'destination' | 'detour') {
    setCandidates(null);
    setMessage('');
    setPicker(value);
  }

  function closePicker() {
    request.current?.abort();
    setBusy(false);
    setMessage('');
    setPicker(null);
  }

  async function searchDestination() {
    if (!query.trim()) {
      return;
    }
    const signal = begin();
    setCandidates(null);
    const result = await api.search(
      { query: query.trim(), ...(origin ? { near: origin } : {}) },
      signal,
    );
    if (signal.aborted) {
      return;
    }
    setBusy(false);
    if (result.isErr()) {
      setMessage(describeError(result.error));
      return;
    }
    setCandidates(result.value.items.map((place) => ({ place })));
  }

  async function selectDestination(place: Place) {
    const signal = begin();
    const result = await api.details(place.place_id, signal);
    if (signal.aborted) {
      return;
    }
    setBusy(false);
    if (result.isErr()) {
      setMessage(describeError(result.error));
      return;
    }
    onPreviewChange({ destination: result.value });
    closePicker();
  }

  async function compute(stopover?: Place) {
    if (!origin || !preview) {
      return;
    }
    const { destination } = preview;
    const signal = begin();
    const result = await api.compute(
      {
        origin,
        destination_place_id: destination.place_id,
        ...(stopover ? { stopover_place_ids: [stopover.place_id] } : {}),
      },
      signal,
    );
    if (signal.aborted) {
      return;
    }
    setBusy(false);
    if (result.isErr()) {
      setMessage(describeError(result.error));
      return;
    }
    const points = decodeRoutePolyline(result.value.encoded_polyline);
    if (!points) {
      setMessage('経路の線を読み取れませんでした。もう一度お試しください。');
      return;
    }
    onPreviewChange({ destination, route: result.value, points, stopover });
    closePicker();
  }

  async function findDetours(category: DetourInput['category']) {
    if (!origin || !preview?.route) {
      return;
    }
    const signal = begin();
    setCandidates(null);
    const result = await api.detours(
      {
        current_location: origin,
        remaining_polyline: preview.route.encoded_polyline,
        category,
      },
      signal,
    );
    if (signal.aborted) {
      return;
    }
    setBusy(false);
    if (result.isErr()) {
      setMessage(describeError(result.error));
      return;
    }
    setCandidates(
      result.value.items
        .filter(({ place }) => place.place_id !== preview.destination.place_id)
        .map(({ place, distance_from_current_m }) => ({
          place,
          distance: distance_from_current_m,
        })),
    );
  }

  const { destination, route, stopover } = preview ?? {};
  return (
    <>
      <View style={styles.controls} pointerEvents="box-none">
        <View style={styles.actions}>
          <MapAction
            title="目的地を探す"
            onPress={() => openPicker('destination')}
            disabled={busy}
          />
          {route ? (
            <MapAction
              title={stopover ? '寄り道を変更' : '寄り道を探す'}
              onPress={() => openPicker('detour')}
              disabled={busy || !origin}
            />
          ) : null}
        </View>
        {destination ? (
          <ScrollView
            style={styles.summary}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.heading}>{destination.name}</Text>
            {destination.address ? (
              <Text style={styles.secondary}>{destination.address}</Text>
            ) : null}
            <PlaceAttributions place={destination} />
            {stopover ? (
              <>
                <Text style={styles.secondary}>経由地 · {stopover.name}</Text>
                <PlaceAttributions place={stopover} />
              </>
            ) : null}
            {route ? (
              <>
                <Text style={styles.heading}>
                  {formatDistance(route.distance_m)} ·{' '}
                  {Math.ceil(route.duration_s / 60)} 分
                </Text>
                <Text style={styles.secondary}>
                  自動車向けの参考経路です。二輪車の通行可否は確認できません。
                </Text>
                {route.warnings.map((warning) => (
                  <Text key={warning} style={styles.secondary}>
                    {warning}
                  </Text>
                ))}
                {stopover ? (
                  <MapAction
                    title="寄り道を外す"
                    onPress={() => void compute()}
                    disabled={busy || !origin}
                  />
                ) : null}
              </>
            ) : (
              <MapAction
                title="経路を見る"
                onPress={() => void compute()}
                disabled={busy || !origin}
              />
            )}
            {!origin ? (
              <Text style={styles.secondary}>
                経路の検索には現在地の取得が必要です。
              </Text>
            ) : null}
            {!picker && busy ? (
              <Text accessibilityLiveRegion="polite">経路を検索中…</Text>
            ) : null}
            {!picker && message ? (
              <Text accessibilityRole="alert">{message}</Text>
            ) : null}
          </ScrollView>
        ) : null}
      </View>

      {picker ? (
        <Modal transparent animationType="slide" onRequestClose={closePicker}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.backdrop}
          >
            <View accessibilityViewIsModal style={styles.sheet}>
              <View style={styles.sheetHeader}>
                <Text accessibilityRole="header" style={styles.heading}>
                  {picker === 'destination'
                    ? '目的地を探す'
                    : '経路沿いの寄り道先'}
                </Text>
                <MapAction title="閉じる" onPress={closePicker} />
              </View>
              {picker === 'destination' ? (
                <View style={styles.actions}>
                  <TextInput
                    style={styles.input}
                    accessibilityLabel="施設名・住所"
                    placeholder="施設名・住所"
                    value={query}
                    maxLength={200}
                    returnKeyType="search"
                    onChangeText={(value) => {
                      request.current?.abort();
                      setBusy(false);
                      setQuery(value);
                      setCandidates(null);
                      setMessage('');
                    }}
                    onSubmitEditing={() => !busy && void searchDestination()}
                  />
                  <MapAction
                    title="検索"
                    onPress={() => void searchDestination()}
                    disabled={busy || !query.trim()}
                  />
                </View>
              ) : (
                <View style={styles.actions}>
                  {CATEGORIES.map(({ value, label }) => (
                    <MapAction
                      key={value}
                      title={label}
                      onPress={() => void findDetours(value)}
                      disabled={busy || !origin}
                    />
                  ))}
                </View>
              )}
              {busy ? (
                <Text accessibilityLiveRegion="polite">取得中…</Text>
              ) : null}
              {message ? (
                <Text accessibilityRole="alert">{message}</Text>
              ) : null}
              {candidates?.length === 0 ? (
                <Text>候補が見つかりませんでした。</Text>
              ) : null}
              {candidates && candidates.length > 0 ? (
                <>
                  <ScrollView
                    keyboardShouldPersistTaps="handled"
                    style={styles.results}
                  >
                    {candidates.map(({ place, distance }) => (
                      <View key={place.place_id} style={styles.result}>
                        <Pressable
                          accessibilityRole="button"
                          disabled={busy || (picker === 'detour' && !origin)}
                          onPress={() =>
                            void (picker === 'destination'
                              ? selectDestination(place)
                              : compute(place))
                          }
                        >
                          <Text style={styles.heading}>{place.name}</Text>
                          {place.address ? (
                            <Text style={styles.secondary}>
                              {place.address}
                            </Text>
                          ) : null}
                          {distance != null ? (
                            <Text style={styles.secondary}>
                              現在地から {formatDistance(distance)}
                            </Text>
                          ) : null}
                        </Pressable>
                        <PlaceAttributions place={place} />
                      </View>
                    ))}
                  </ScrollView>
                  <Text style={styles.secondary}>Google Maps</Text>
                </>
              ) : null}
            </View>
          </KeyboardAvoidingView>
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  controls: { position: 'absolute', top: 12, left: 12, right: 12, gap: 8 },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  action: {
    alignSelf: 'flex-start',
    backgroundColor: '#fff',
    borderColor: '#cbd5e1',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  actionText: { color: '#0f172a', fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.55 },
  summary: {
    maxHeight: 215,
    backgroundColor: '#fff',
    padding: 12,
    borderRadius: 12,
  },
  heading: { fontSize: 17, fontWeight: '700', color: '#0f172a' },
  secondary: { color: '#475569', lineHeight: 21 },
  link: { color: '#1552a1', textDecorationLine: 'underline', lineHeight: 21 },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: '#0f172a66',
  },
  sheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: 16,
    paddingBottom: 36,
    gap: 12,
    maxHeight: '85%',
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#94a3b8',
    borderRadius: 10,
    padding: 10,
    color: '#0f172a',
  },
  results: { flexGrow: 0 },
  result: {
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '#cbd5e1',
  },
});

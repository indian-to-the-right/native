import type {
  DetourInput,
  DetourList,
  Place,
  PlaceList,
  PlaceSearchInput,
  Route,
  RouteInput,
} from '@/api/generated/types';
import { authorizedApiClient } from '@/auth/instance';

export const mapsApi = {
  search(body: PlaceSearchInput, signal: AbortSignal) {
    return authorizedApiClient.request<PlaceList>({
      method: 'POST',
      path: '/places/search',
      body,
      signal,
    });
  },
  details(placeId: string, signal: AbortSignal) {
    return authorizedApiClient.request<Place>({
      method: 'GET',
      path: `/places/${encodeURIComponent(placeId)}`,
      signal,
    });
  },
  compute(body: RouteInput, signal: AbortSignal) {
    return authorizedApiClient.request<Route>({
      method: 'POST',
      path: '/routes/compute',
      body,
      signal,
    });
  },
  detours(body: DetourInput, signal: AbortSignal) {
    return authorizedApiClient.request<DetourList>({
      method: 'POST',
      path: '/routes/detours',
      body,
      signal,
    });
  },
};

export type MapsApi = typeof mapsApi;

import type { LatLng } from '@/api/generated/types';

export function decodeRoutePolyline(encoded: string): LatLng[] | null {
  let cursor = 0;

  function readDelta(): number | null {
    let value = 0;
    for (let shift = 0; shift <= 25 && cursor < encoded.length; shift += 5) {
      const chunk = encoded.charCodeAt(cursor++) - 63;
      if (chunk < 0 || chunk > 63) {
        return null;
      }
      value += (chunk & 31) * 2 ** shift;
      if (chunk < 32) {
        return value % 2 === 0 ? value / 2 : -(value + 1) / 2;
      }
    }
    return null;
  }

  const points: LatLng[] = [];
  let latitude = 0;
  let longitude = 0;
  while (cursor < encoded.length) {
    const dLatitude = readDelta();
    const dLongitude = readDelta();
    if (dLatitude === null || dLongitude === null) {
      return null;
    }
    latitude += dLatitude;
    longitude += dLongitude;
    if (Math.abs(latitude) > 9_000_000 || Math.abs(longitude) > 18_000_000) {
      return null;
    }
    points.push({
      latitude: latitude / 100_000,
      longitude: longitude / 100_000,
    });
  }

  return points.length >= 2 ? points : null;
}

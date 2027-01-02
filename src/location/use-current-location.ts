import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type {
  CurrentLocationState,
  LocationService,
} from '@/location/location-service';

export function useCurrentLocation(locationService: LocationService) {
  const [locationState, setLocationState] = useState<CurrentLocationState>({
    status: 'initializing',
    coordinate: null,
  });
  const locationRequestIdRef = useRef(0);
  const permissionRequestInFlightRef = useRef(false);

  const locateCurrentPosition = useCallback(async () => {
    const requestId = locationRequestIdRef.current + 1;
    locationRequestIdRef.current = requestId;
    setLocationState({ status: 'locating', coordinate: null });
    try {
      const coordinate = await locationService.getCurrentCoordinate();
      if (locationRequestIdRef.current !== requestId) {
        return;
      }
      setLocationState({ status: 'available', coordinate });
    } catch {
      if (locationRequestIdRef.current !== requestId) {
        return;
      }
      setLocationState({ status: 'unavailable', coordinate: null });
    }
  }, [locationService]);

  const refreshLocationAccess = useCallback(async () => {
    const requestId = locationRequestIdRef.current + 1;
    locationRequestIdRef.current = requestId;
    try {
      const servicesEnabled =
        await locationService.areLocationServicesEnabled();
      if (locationRequestIdRef.current !== requestId) {
        return;
      }
      if (!servicesEnabled) {
        setLocationState({ status: 'servicesDisabled', coordinate: null });
        return;
      }
      const permission = await locationService.getForegroundPermission();
      if (locationRequestIdRef.current !== requestId) {
        return;
      }
      if (permission.status === 'denied') {
        setLocationState({
          status: 'permissionDenied',
          coordinate: null,
          canAskAgain: permission.canAskAgain,
        });
        return;
      }
      if (permission.status !== 'granted') {
        setLocationState({ status: 'permissionRequired', coordinate: null });
        return;
      }
      await locateCurrentPosition();
    } catch {
      if (locationRequestIdRef.current !== requestId) {
        return;
      }
      setLocationState({ status: 'unavailable', coordinate: null });
    }
  }, [locationService, locateCurrentPosition]);

  const requestPermissionAndLocate = useCallback(async () => {
    if (permissionRequestInFlightRef.current) {
      return;
    }
    permissionRequestInFlightRef.current = true;
    const requestId = locationRequestIdRef.current + 1;
    locationRequestIdRef.current = requestId;
    try {
      const servicesEnabled =
        await locationService.areLocationServicesEnabled();
      if (locationRequestIdRef.current !== requestId) {
        return;
      }
      if (!servicesEnabled) {
        setLocationState({ status: 'servicesDisabled', coordinate: null });
        return;
      }
      const permission = await locationService.requestForegroundPermission();
      if (locationRequestIdRef.current !== requestId) {
        return;
      }
      if (permission.status === 'granted') {
        await locateCurrentPosition();
        return;
      }
      if (permission.status === 'denied') {
        setLocationState({
          status: 'permissionDenied',
          coordinate: null,
          canAskAgain: permission.canAskAgain,
        });
        return;
      }
      setLocationState({ status: 'permissionRequired', coordinate: null });
    } catch {
      if (locationRequestIdRef.current !== requestId) {
        return;
      }
      setLocationState({ status: 'unavailable', coordinate: null });
    } finally {
      permissionRequestInFlightRef.current = false;
    }
  }, [locationService, locateCurrentPosition]);

  const openAppSettings = useCallback(async () => {
    try {
      await locationService.openAppSettings();
    } catch {
      // Opening Settings can fail without changing location state.
    }
  }, [locationService]);

  const openLocationSettings = useCallback(async () => {
    try {
      await locationService.openLocationSettings();
    } catch {
      // Opening Settings can fail without changing location state.
    }
  }, [locationService]);

  useEffect(() => {
    void refreshLocationAccess();
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && !permissionRequestInFlightRef.current) {
        void refreshLocationAccess();
      }
    });
    return () => {
      locationRequestIdRef.current += 1;
      subscription?.remove();
    };
  }, [refreshLocationAccess]);

  return {
    locationState,
    refreshLocationAccess,
    requestPermissionAndLocate,
    openAppSettings,
    openLocationSettings,
  };
}

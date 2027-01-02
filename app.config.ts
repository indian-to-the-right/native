import type { ConfigContext, ExpoConfig } from 'expo/config';

const googleMapsIosApiKey = process.env.GOOGLE_MAPS_IOS_API_KEY;
const googleMapsAndroidApiKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY;
const serverUrl = process.env.SERVER_URL;
const releaseBuildNumber = process.env.NATIVE_RELEASE_BUILD_NUMBER;

if (releaseBuildNumber !== undefined) {
  if (!/^[1-9]\d{0,8}$/.test(releaseBuildNumber)) {
    throw new Error('NATIVE_RELEASE_BUILD_NUMBER must be a positive integer.');
  }
  if (
    !serverUrl ||
    !URL.canParse(serverUrl) ||
    new URL(serverUrl).protocol !== 'https:'
  ) {
    throw new Error('Set SERVER_URL to the HTTPS API URL for release builds.');
  }
}

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: '道すがら',
  slug: 'michisugara',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  scheme: 'michisugara',
  userInterfaceStyle: 'light',
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'io.github.indiantotheright.michisugara',
    ...(releaseBuildNumber ? { buildNumber: releaseBuildNumber } : {}),
  },
  android: {
    package: 'io.github.indiantotheright.michisugara',
    ...(releaseBuildNumber ? { versionCode: Number(releaseBuildNumber) } : {}),
    adaptiveIcon: {
      backgroundColor: '#E6F4FE',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    'expo-router',
    'expo-status-bar',
    'expo-secure-store',
    'expo-font',
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          '現在地を地図に表示し、走行記録を残すために位置情報を使用します。',
      },
    ],
    [
      'react-native-maps',
      {
        ...(googleMapsIosApiKey
          ? { iosGoogleMapsApiKey: googleMapsIosApiKey }
          : {}),
        ...(googleMapsAndroidApiKey
          ? { androidGoogleMapsApiKey: googleMapsAndroidApiKey }
          : {}),
      },
    ],
    './plugins/with-room-proguard.cjs',
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    ...config.extra,
    serverUrl: serverUrl ?? null,
    googleMapsConfigured: {
      ios: Boolean(googleMapsIosApiKey),
      android: Boolean(googleMapsAndroidApiKey),
    },
  },
});

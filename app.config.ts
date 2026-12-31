import type { ConfigContext, ExpoConfig } from 'expo/config';

const googleMapsIosApiKey = process.env.GOOGLE_MAPS_IOS_API_KEY;
const googleMapsAndroidApiKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY;
const serverUrl = process.env.SERVER_URL;

if (process.env.EAS_BUILD_PROFILE === 'production') {
  if (
    !serverUrl ||
    !URL.canParse(serverUrl) ||
    new URL(serverUrl).protocol !== 'https:'
  ) {
    throw new Error('Set SERVER_URL to the HTTPS API URL in EAS production.');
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
    ...(googleMapsIosApiKey
      ? { config: { googleMapsApiKey: googleMapsIosApiKey } }
      : {}),
  },
  android: {
    package: 'io.github.indiantotheright.michisugara',
    adaptiveIcon: {
      backgroundColor: '#E6F4FE',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    ...(googleMapsAndroidApiKey
      ? { config: { googleMaps: { apiKey: googleMapsAndroidApiKey } } }
      : {}),
  },
  plugins: ['expo-router', 'expo-status-bar'],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    ...config.extra,
    serverUrl: serverUrl ?? null,
  },
});

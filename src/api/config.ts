import Constants from 'expo-constants';

export function getConfiguredServerUrl(): string | null {
  const serverUrl: unknown = Constants.expoConfig?.extra?.serverUrl;
  return typeof serverUrl === 'string' && serverUrl.trim().length > 0
    ? serverUrl
    : null;
}

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  return (
    <>
      <Stack
        screenOptions={{
          headerTintColor: '#0f172a',
          headerBackTitle: '戻る',
          contentStyle: { backgroundColor: '#f8fafc' },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="friends" options={{ title: '友だち' }} />
      </Stack>
      <StatusBar style="dark" />
    </>
  );
}

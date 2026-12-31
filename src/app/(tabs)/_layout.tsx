import { Tabs } from 'expo-router';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerTintColor: '#0f172a',
        sceneStyle: { backgroundColor: '#f8fafc' },
        tabBarActiveTintColor: '#0f172a',
        tabBarInactiveTintColor: '#94a3b8',
        tabBarIcon: () => null,
      }}
    >
      <Tabs.Screen name="index" options={{ title: '地図' }} />
      <Tabs.Screen
        name="timeline"
        options={{ title: 'タイムライン', href: '/timeline/friend' }}
      />
      <Tabs.Screen name="account" options={{ title: 'アカウント' }} />
    </Tabs>
  );
}

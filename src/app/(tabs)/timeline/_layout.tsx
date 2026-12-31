import { TopTabs } from 'expo-router/js-top-tabs';

export const unstable_settings = {
  anchor: 'friend',
};

export default function TimelineLayout() {
  return (
    <TopTabs
      screenOptions={{
        tabBarActiveTintColor: '#0f172a',
        tabBarInactiveTintColor: '#94a3b8',
        tabBarIndicatorStyle: { backgroundColor: '#0f172a' },
        tabBarLabelStyle: { fontSize: 14, fontWeight: '600' },
        tabBarStyle: { backgroundColor: '#ffffff' },
      }}
    >
      <TopTabs.Screen name="friend" options={{ title: '友達' }} />
      <TopTabs.Screen name="public" options={{ title: '一般' }} />
    </TopTabs>
  );
}

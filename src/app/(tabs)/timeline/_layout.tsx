import { TopTabs } from 'expo-router/js-top-tabs';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, fontSize } from '@/theme';

export const unstable_settings = {
  anchor: 'friend',
};

export default function TimelineLayout() {
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <TopTabs
        screenOptions={{
          tabBarActiveTintColor: colors.tabActive,
          tabBarInactiveTintColor: colors.tabInactive,
          tabBarIndicatorStyle: { backgroundColor: colors.tabIndicator },
          tabBarLabelStyle: {
            fontSize: fontSize.xs,
            fontWeight: '600',
          },
          tabBarStyle: { backgroundColor: colors.surface },
        }}
      >
        <TopTabs.Screen name="friend" options={{ title: '友達' }} />
        <TopTabs.Screen name="public" options={{ title: '一般' }} />
      </TopTabs>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
});

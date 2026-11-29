import { Tabs } from 'expo-router';
import { Icon } from '../../src/components/Icon';
import type { IconName } from '../../src/components/Icon';
import { useTheme } from '../../src/theme/ThemeProvider';
import { fonts } from '../../src/theme/tokens';

const TABS: { name: string; title: string; icon: IconName; focusedIcon: IconName }[] = [
  { name: 'index', title: 'الرئيسية', icon: 'home-outline', focusedIcon: 'home' },
  { name: 'history', title: 'السجل', icon: 'list-outline', focusedIcon: 'list' },
  { name: 'reports', title: 'التقارير', icon: 'bar-chart-outline', focusedIcon: 'bar-chart' },
  { name: 'budgets', title: 'الميزانية', icon: 'wallet-outline', focusedIcon: 'wallet' },
  { name: 'settings', title: 'الإعدادات', icon: 'settings-outline', focusedIcon: 'settings' },
];

export default function TabsLayout() {
  const { colors } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 11 },
      }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarIcon: ({ focused, color }) => (
              <Icon name={focused ? tab.focusedIcon : tab.icon} color={color} size={24} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}

import { Redirect, Tabs } from 'expo-router';
import { getDictionary } from '@dukaan-niti/localization';
import { colors } from '@dukaan-niti/ui-tokens';
import { useMerchantSession } from '../../src/context/MerchantSessionContext';

export default function TabsLayout() {
  const { language, authUser, authReady, context, showOnboarding } = useMerchantSession();
  const dict = getDictionary(language);

  if (authReady && (!authUser || showOnboarding || !context?.activeBusiness)) {
    return <Redirect href="/" />;
  }

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.textPrimary,
        tabBarActiveTintColor: colors.brandPrimary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          minHeight: 60,
        },
      }}
    >
      <Tabs.Screen name="index" options={{ title: dict.navHome, tabBarLabel: dict.navHome }} />
      <Tabs.Screen
        name="copilot"
        options={{ title: dict.navCopilot, tabBarLabel: dict.navCopilot }}
      />
      <Tabs.Screen
        name="inventory"
        options={{ title: dict.navInventory, tabBarLabel: dict.navInventory }}
      />
      <Tabs.Screen name="khata" options={{ title: dict.navKhata, tabBarLabel: dict.navKhata }} />
      <Tabs.Screen name="more" options={{ title: dict.navMore, tabBarLabel: dict.navMore }} />
    </Tabs>
  );
}

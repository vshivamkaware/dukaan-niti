import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { colors } from '@dukaan-niti/ui-tokens';
import { MerchantSessionProvider } from '../src/context/MerchantSessionContext';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <MerchantSessionProvider>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.surfaceSubtle },
          }}
        />
      </MerchantSessionProvider>
    </SafeAreaProvider>
  );
}

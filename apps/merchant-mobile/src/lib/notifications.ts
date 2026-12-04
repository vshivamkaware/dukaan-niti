import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { getMobileFirebase } from './firebase';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function registerMobilePushToken(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const existing = await Notifications.getPermissionsAsync();
    let status = existing.status;
    if (status !== 'granted') {
      const req = await Notifications.requestPermissionsAsync();
      status = req.status;
    }
    if (status !== 'granted') return;

    const deviceToken = await Notifications.getDevicePushTokenAsync();
    const rawToken = typeof deviceToken.data === 'string' ? deviceToken.data : '';
    if (!rawToken) return;

    const { api } = getMobileFirebase();
    await api.registerPushToken({
      token: rawToken,
      platform: 'android',
    });
  } catch {
    // Non-fatal on emulators/simulators without Play Services push token.
  }
}

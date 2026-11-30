import { useEffect } from 'react';
import { Platform, View } from 'react-native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold } from '@expo-google-fonts/inter';
import { StatusBar } from 'expo-status-bar';
import { SessionProvider, queryClient, useSession, useNotificationToasts } from '@/lib/session';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Root() {
  const { ready } = useSession();
  useNotificationToasts();
  const [fonts] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold });
  useEffect(() => { if (ready && fonts) SplashScreen.hideAsync().catch(() => {}); }, [ready, fonts]);
  if (!ready || !fonts) return null;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#fff' }, animation: Platform.OS === 'web' ? 'none' : 'default' }} />;
}

export default function Layout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <SessionProvider>
          <StatusBar style="dark" />
          <View style={{ flex: 1, backgroundColor: '#fff' }}><Root /></View>
        </SessionProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

import { useCallback, useState } from 'react';
import { Platform, View } from 'react-native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { Inter_800ExtraBold } from '@expo-google-fonts/inter/800ExtraBold';
import { StatusBar } from 'expo-status-bar';
import { SessionProvider, queryClient, useSession, useNotificationToasts } from '@/lib/session';
import { Intro } from '@/components/Intro';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Root() {
  const { ready } = useSession();
  useNotificationToasts();
  const [fonts] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold });
  const [intro, setIntro] = useState(true);
  const done = useCallback(() => setIntro(false), []);
  if (!ready || !fonts) return null; // natives Startbild bleibt sichtbar
  return <>
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#fff' }, animation: Platform.OS === 'web' ? 'none' : 'default' }} />
    {intro && <Intro onDone={done} />}
    <StatusBar style={intro ? 'light' : 'dark'} />
  </>;
}

export default function Layout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <SessionProvider>
          <View style={{ flex: 1, backgroundColor: '#fff' }}><Root /></View>
        </SessionProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

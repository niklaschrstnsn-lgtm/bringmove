import { Fragment, useCallback, useState, useEffect } from 'react';
import { Platform, View } from 'react-native';
import { Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { InstrumentSans_400Regular } from '@expo-google-fonts/instrument-sans/400Regular';
import { InstrumentSans_500Medium } from '@expo-google-fonts/instrument-sans/500Medium';
import { InstrumentSans_600SemiBold } from '@expo-google-fonts/instrument-sans/600SemiBold';
import { InstrumentSans_700Bold } from '@expo-google-fonts/instrument-sans/700Bold';
import { BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque/700Bold';
import { Montserrat_700Bold } from '@expo-google-fonts/montserrat/700Bold';
import { StatusBar } from 'expo-status-bar';
import { NavigationBar } from 'expo-navigation-bar';
import { SessionProvider, queryClient, useSession, useNotificationToasts } from '@/lib/session';
import { Intro, introNeeded } from '@/components/Intro';
import { AppFrame } from '@/components/AppFrame';
import { GrowHost } from '@/components/Grow';
import { CameraHost } from '@/components/CameraHost';
import { AccountHost } from '@/components/NeedAccount';
import { DeskBar } from '@/components/DeskBar';
import { ContactGate } from '@/components/ContactGate';
import { LivePopups } from '@/components/LivePopups';
import { ShopDoor } from '@/components/ShopDoor';
import { TermsGate } from '@/components/TermsGate';
import { useWebUpdates } from '@/lib/update';
import { useLocationSharing } from '@/lib/location';
import { useEasyLook } from '@/lib/easy';
import { useDesign } from '@/lib/design';
import { ground, isDark } from '@/lib/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Root() {
  const { ready } = useSession();
  useNotificationToasts();
  useWebUpdates();
  useLocationSharing();
  const path = usePathname(), start = path === '/';
  const look = `${useEasyLook()}-${useDesign(path)}`;
  const [fonts] = useFonts({ InstrumentSans_400Regular, InstrumentSans_500Medium, InstrumentSans_600SemiBold, InstrumentSans_700Bold, BricolageGrotesque_700Bold, Montserrat_700Bold });
  const [intro, setIntro] = useState(introNeeded);
  const done = useCallback(() => setIntro(false), []);
  const loaded = ready && fonts;
  useEffect(() => { if (loaded && !intro) SplashScreen.hideAsync().catch(() => {}); }, [loaded, intro]); // ohne Intro blendet sonst niemand das Startbild aus
  if (!loaded) return null; // natives Startbild bleibt sichtbar
  return <><Fragment key={look}>
    <DeskBar />
    {/* eigener Kasten, damit die Leiste am Computer auch über den Sperrseiten stehen bleibt */}
    <View style={{ flex: 1 }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: ground(), animation: Platform.OS === 'web' ? 'none' : 'default' }} />
      <GrowHost />
      <CameraHost />
      <AccountHost />
      {!intro && <LivePopups />}
      <ContactGate />
      <TermsGate />
      <ShopDoor />
    </View>
    <StatusBar style={intro || isDark() ? 'light' : 'dark'} />
    {/* Android: die drei Handy-Tasten unten waren weiß auf weiß; hell nur auf der dunklen Startseite */}
    <NavigationBar style={intro || start || isDark() ? 'light' : 'dark'} />
  </Fragment>
    {/* außerhalb des key: ein Designwechsel in den ersten Sekunden darf das Logo nicht neu starten */}
    {intro && <Intro onDone={done} />}
  </>;
}

export default function Layout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <SessionProvider>
          <AppFrame><Root /></AppFrame>
        </SessionProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

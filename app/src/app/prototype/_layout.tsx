/* Prototyp-Bereich /prototype/* – nur mit EXPO_PUBLIC_PROTOTYPE=1 erreichbar, sonst Umleitung auf die normale App. */
import { Redirect, Stack } from 'expo-router';
import { PROTOTYPE_ENABLED } from '@/prototype/config';
import { PrototypeProvider } from '@/prototype/store';

export default function PrototypeLayout() {
  if (!PROTOTYPE_ENABLED) return <Redirect href="/" />;
  return (
    <PrototypeProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#F5F8FE' } }} />
    </PrototypeProvider>
  );
}

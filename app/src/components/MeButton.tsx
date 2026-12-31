/** Eigenes Bild oben rechts, führt zum Profil. Nur wenn „Profil“ nicht unten steht: Mit Community und Marktplatz
 *  hat die Leiste genau fünf Punkte (Wunsch Eigentümer 31.12.2026), das Profil liegt dann hier und im Menü. */
import { Pressable } from 'react-native';
import { router } from 'expo-router';
import { Avatar } from './ui';
import { C } from '@/lib/theme';
import { useCommunityBar } from '@/lib/groups';
import { useMarketLive } from '@/lib/market';
import { useSession } from '@/lib/session';

export function useProfileOnTop() { const community = useCommunityBar(), market = useMarketLive(); return community && market; }

export function MeButton() {
  const { me } = useSession(), show = useProfileOnTop();
  if (!show || !me) return null;
  return <Pressable onPress={() => router.navigate('/customer/profile')} accessibilityRole="button" accessibilityLabel="Mein Profil" style={({ pressed }) => ({ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
    <Avatar initials={me.initials ?? me.firstName?.[0] ?? ''} size={34} color={C.fill} uri={me.avatarUrl} /></Pressable>;
}

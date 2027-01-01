/* „BringMove aufs Handy holen“ auf den Startseiten: nur im Handy-Browser, nicht in der installierten App, wegtippbar (Ruhe für 30 Tage auf diesem Gerät). */
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { C, line } from '@/lib/theme';
import { storage } from '@/lib/api';
import { Icon } from './Icon';
import { Button, Card, T } from './ui';
import { canGoFull, FullScreenSheet } from './FullScreen';

const DISMISS = 'bringmove.install.prompt', QUIET_MS = 30 * 86400_000;

export function InstallCard() {
  const [hidden, setHidden] = useState(true), [open, setOpen] = useState(false);
  useEffect(() => { if (canGoFull()) void storage.get(DISMISS).then(v => setHidden(Date.now() - Number(v ?? 0) < QUIET_MS)); }, []);
  if (hidden) return null;
  const dismiss = () => { setHidden(true); void storage.set(DISMISS, String(Date.now())); };
  return (<>
    <Card padded style={{ gap: 10, backgroundColor: C.soft, borderColor: line('#D6E0F5') }}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        <Icon name="box" size={24} color={C.blue} />
        <View style={{ flex: 1, gap: 2 }}>
          <T w="bold" size={16} color={C.navy}>BringMove aufs Handy holen</T>
          <T size={14} color={C.muted}>Als Symbol auf deinem Startbildschirm, wie eine normale App. Ohne App-Store.</T>
        </View>
        <Pressable onPress={dismiss} accessibilityRole="button" accessibilityLabel="Hinweis zum Installieren schließen" hitSlop={10}><Icon name="x" size={20} color={C.muted} /></Pressable>
      </View>
      <Button small label="So geht’s" onPress={() => setOpen(true)} />
    </Card>
    <FullScreenSheet visible={open} onClose={() => setOpen(false)} />
  </>);
}

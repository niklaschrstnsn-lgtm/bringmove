/* Push-Mitteilungen in der Web-App einschalten (lib/webpush.ts).
 * variant="settings": immer sichtbar (Benachrichtigungen einstellen), mit Ausschalten.
 * variant="prompt": Hinweis auf Startseite, Postfach, Erfolgs- und Wartebildschirm, nur solange aus, wegtippbar (Ruhe für 30 Tage auf diesem Gerät). */
import { useEffect, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { C, line } from '@/lib/theme';
import { storage } from '@/lib/api';
import { useSession } from '@/lib/session';
import { disableWebPush, enableWebPush, useWebPushKey, webPushState, type WebPushState } from '@/lib/webpush';
import { Icon } from './Icon';
import { Button, Card, T, Toggle } from './ui';

const DISMISS = 'bringmove.push.prompt', QUIET_MS = 30 * 86400_000;
const HINT: Record<'denied' | 'ios-install' | 'unsupported', string> = {
  denied: 'Mitteilungen sind in diesem Browser blockiert. Erlaube sie in den Website-Einstellungen (Schloss-Symbol neben der Adresse) und lade die Seite neu.',
  'ios-install': 'Auf dem iPhone: Tippe unten auf das Teilen-Symbol → „Zum Home-Bildschirm“. Öffne BringMove dann von dort und schalte Mitteilungen hier ein.',
  unsupported: 'Dieser Browser unterstützt keine Mitteilungen. Wir schicken dir ungelesene Meldungen per E-Mail.',
};

export function PushCard({ variant = 'settings', text, noInstall }: { variant?: 'settings' | 'prompt'; text?: string; noInstall?: boolean }) {
  const key = useWebPushKey();
  const { showToast } = useSession();
  const [state, setState] = useState<WebPushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState(variant === 'prompt');
  useEffect(() => {
    if (Platform.OS !== 'web' || !key) return;
    void webPushState().then(setState);
    if (variant === 'prompt') void storage.get(DISMISS).then(v => setHidden(Date.now() - Number(v ?? 0) < QUIET_MS));
  }, [key, variant]);
  if (Platform.OS !== 'web' || !key || !state) return null;

  const on = async () => {
    setBusy(true);
    try { setState(await enableWebPush(key)); }
    catch { setState(await webPushState()); showToast({ title: 'Mitteilungen nicht verfügbar', text: 'Dein Browser lässt gerade keine Mitteilungen zu (z. B. im privaten Fenster). Wir schicken dir Meldungen per E-Mail.' }); }
    finally { setBusy(false); }
  };
  const off = async () => { setBusy(true); try { await disableWebPush(); } finally { setState(await webPushState()); setBusy(false); } };

  if (variant === 'prompt') {
    if (hidden || (state !== 'off' && state !== 'ios-install') || (noInstall && state === 'ios-install')) return null; // noInstall: Die Seite zeigt schon die Installier-Karte
    const dismiss = () => { setHidden(true); void storage.set(DISMISS, String(Date.now())); };
    return (
      <Card padded style={{ gap: 10, backgroundColor: C.soft, borderColor: line('#D6E0F5') }}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
          <Icon name="bell" size={24} color={C.blue} />
          <View style={{ flex: 1, gap: 2 }}>
            <T w="bold" size={16} color={C.navy}>Mitteilungen einschalten</T>
            <T size={14} color={C.muted}>{state === 'ios-install' ? HINT['ios-install'] : text ?? 'Erfahre sofort, wenn sich etwas tut – auch wenn BringMove gerade nicht geöffnet ist.'}</T>
          </View>
          <Pressable onPress={dismiss} accessibilityRole="button" accessibilityLabel="Hinweis schließen" hitSlop={10}><Icon name="x" size={20} color={C.muted} /></Pressable>
        </View>
        {state === 'off' && <Button small label="Mitteilungen einschalten" onPress={on} loading={busy} />}
      </Card>
    );
  }

  return (
    <Card padded style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Icon name="bell" size={22} color={C.blue} />
        <T w="semibold" size={16} style={{ flex: 1 }}>Mitteilungen auf diesem Gerät</T>
        {(state === 'on' || state === 'off') && <Toggle value={state === 'on'} onChange={v => void (v ? on() : off())} label="Mitteilungen auf diesem Gerät" />}
      </View>
      {state === 'on' && <T size={13.5} color={C.muted}>An – du bekommst Meldungen auch, wenn BringMove geschlossen ist.</T>}
      {state === 'off' && <T size={13.5} color={C.muted}>Aus – schalte sie ein, damit du neue Angebote, Aufträge und Nachrichten sofort siehst.</T>}
      {state !== 'on' && state !== 'off' && <T size={13.5} color={C.muted}>{HINT[state]}</T>}
    </Card>
  );
}

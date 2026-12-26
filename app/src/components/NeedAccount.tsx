/* „Dafür brauchst du ein Konto“: Gäste dürfen den Marktplatz ansehen und durchsuchen. Wer schreiben, kaufen, merken oder verkaufen will,
 * bekommt dieses Fenster statt eines Sprungs zur Anmeldung und landet danach wieder an derselben Stelle (lib/weiter.ts). */
import { useEffect, useState, type ComponentType } from 'react';
import { router, usePathname } from 'expo-router';
import { Button, Empty, HeaderSub, Screen, Sheet, T } from '@/components/ui';
import { useSession } from '@/lib/session';

type Ask = { /** Was man tun wollte, als ganzer Satz */ text: string; weiter: string };
let show: ((a: Ask) => void) | null = null;
export const askAccount = (a: Ask) => { if (show) show(a); else router.push({ pathname: '/login', params: { weiter: a.weiter } }); };

const toRegister = (weiter: string) => router.push({ pathname: '/register', params: { role: 'customer', weiter } });
const toLogin = (weiter: string) => router.push({ pathname: '/login', params: { weiter } });
const FREE = 'Das Konto ist kostenlos, danach geht es genau hier weiter.';

/** Einmal im Grundgerüst der App */
export function AccountHost() {
  const [ask, setAsk] = useState<Ask | null>(null), [open, setOpen] = useState(false);
  useEffect(() => { show = a => { setAsk(a); setOpen(true); }; return () => { show = null; }; }, []);
  const go = (fn: (weiter: string) => void) => () => { setOpen(false); if (ask) setTimeout(() => fn(ask.weiter), 50); };
  if (!ask) return null;
  return (
    <Sheet visible={open} onClose={() => setOpen(false)} title="Dafür brauchst du ein Konto"
      actions={<><Button label="Kostenlos registrieren" onPress={go(toRegister)} /><Button label="Anmelden" kind="outline" onPress={go(toLogin)} /><Button label="Weiter ansehen" kind="link" onPress={() => setOpen(false)} /></>}>
      <T size={16}>{ask.text} {FREE}</T>
    </Sheet>
  );
}

/** Seiten, die nur mit Konto Sinn haben (Verkaufen, Mein Marktplatz …): Gäste mit direktem Link sehen eine klare Seite statt einer Fehlermeldung */
export function withAccount(title: string, text: string, Page: ComponentType) {
  return function AccountPage() {
    const { token } = useSession(), path = usePathname();
    if (token) return <Page />;
    return (
      <Screen header={<HeaderSub title={title} />}>
        <Empty icon="user" title="Dafür brauchst du ein Konto" text={`${text} ${FREE}`} />
        <Button label="Kostenlos registrieren" onPress={() => toRegister(path)} />
        <Button label="Anmelden" kind="outline" onPress={() => toLogin(path)} />
        <Button label="Zum Marktplatz" kind="link" onPress={() => router.replace('/market')} />
      </Screen>
    );
  };
}

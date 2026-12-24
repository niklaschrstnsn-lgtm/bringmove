/* Kundenkonto ohne Laden: Läden und Webseiten haben ein eigenes Konto (backend/src/shopaccount.ts) */
import { router } from 'expo-router';
import { Button, Empty, LinkBtn } from './ui';
import { useSession } from '@/lib/session';

export function NeedShopAccount({ what, join }: { what: string; join?: boolean }) {
  const { logout } = useSession();
  return <>
    <Empty icon="store" title="Eigenes Konto für dein Geschäft" text={`Für ${what} legst du ein eigenes Konto an, mit einer anderen E-Mail-Adresse. So bleiben deine privaten Aufträge und dein Geschäft getrennt. Deine Handynummer darf dieselbe sein.`} />
    <Button label="Abmelden und Geschäft registrieren" onPress={async () => { await logout(); router.replace({ pathname: '/register', params: { role: 'shop' } }); }} />
    {join && <LinkBtn label="Du arbeitest in einem Laden mit? Code eingeben" size={14.5} onPress={() => router.push('/shops/more/join' as any)} />}
  </>;
}

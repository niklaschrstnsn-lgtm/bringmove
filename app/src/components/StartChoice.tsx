/* „Was hast du vor?“ für Gäste (Wunsch Eigentümer, 25.12.2026): zeigt vor der Registrierung, was BringMove kann, und führt in den passenden Bereich.
 * Es steht nur da, was gerade eingeschaltet ist (Schalter in der Konsole). Anfrage und Marktplatz lassen sich ohne Konto ansehen, der Rest beginnt mit der Registrierung. */
import { router, type Href } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Sheet } from './ui';
import { Choice } from './TabBar';
import { get } from '@/lib/api';
import { useGroupsLive } from '@/lib/groups';
import { useMarketLive } from '@/lib/market';

export function StartChoice({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const market = useMarketLive(), groups = useGroupsLive();
  const meta = useQuery({ queryKey: ['meta'], queryFn: () => get<{ shopSignup?: boolean }>('/meta'), staleTime: 3600_000 });
  const go = (to: Href) => { onClose(); router.push(to); };
  return (
    <Sheet visible={visible} onClose={onClose} title="Was hast du vor?">
      <Choice icon="truck" main title="Transport anfragen" text="Etwas abholen und bringen lassen. Ein Konto brauchst du erst zum Veröffentlichen." onPress={() => go('/customer/request')} />
      {market && <Choice icon="tag" title="Kaufen und verkaufen" text="Sieh dich auf dem Marktplatz um. Zum Einstellen und Schreiben meldest du dich an." onPress={() => go('/market')} />}
      <Choice icon="car" title="Als Kurier Geld verdienen" text="Du lieferst zu Fuß, mit dem Rad oder mit dem Auto und bestimmst deine Preise selbst." onPress={() => go({ pathname: '/register', params: { role: 'driver' } })} />
      {meta.data?.shopSignup === true && <Choice icon="store" title="Mein Geschäft eintragen" text="Zeig dein Geschäft den Leuten in deiner Region." onPress={() => go({ pathname: '/register', params: { role: 'shop' } })} />}
      {groups && <Choice icon="users" title="Community" text="Gruppen aus deinem Ort: fragen, helfen, verschenken. Mitmachen geht mit Konto." onPress={() => go('/register')} />}
    </Sheet>
  );
}

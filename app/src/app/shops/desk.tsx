/* Reservierungen im eigenen Laden (components/ShopDesk.tsx) */
import { HeaderSub } from '@/components/ui';
import { ShopDesk } from '@/components/ShopDesk';
import { ShopsSoon } from '@/components/ShopParts';
import { shopsLive } from '@/lib/shops';

export default function DeskGate() { return shopsLive() ? <ShopDesk header={<HeaderSub title="Reservierungen" />} /> : <ShopsSoon />; }

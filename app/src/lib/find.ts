/* Suchen in ganz BringMove für den KI-Chat (Wunsch Eigentümer 31.12.2026): Die App fragt die vorhandenen Suchen des Servers ab.
 * Kein Sprachmodell, nichts geht an die KI, und es erscheinen nur echte Treffer aus Bereichen, die gerade offen sind. */
import { get, type MarketCard } from './api';
import type { Group } from './groups';
import type { SiteCard } from './local';
import type { ShopList } from './shops';
import type { Wanted } from './kigespraech';
import { money } from './format';

export type Hit = { key: string; area: 'Marktplatz' | 'Laden' | 'Geschäft' | 'Gruppe'; title: string; sub: string; image: string | null; to: string };
export type Areas = { market: boolean; shops: boolean; sites: boolean; groups: boolean };
const MAX = 3;
const has = (text: string, term: string) => text.toLowerCase().includes(term.toLowerCase());

/** null = keine einzige Suche hat geantwortet (ehrlich sagen, nicht „nichts gefunden“) */
export async function findIn(wanted: Wanted, live: Areas): Promise<Hit[] | null> {
  const q = encodeURIComponent(wanted.item), things = wanted.kind === 'thing', asks: Promise<Hit[]>[] = [];
  if (things && live.market) asks.push(get<{ items: MarketCard[] }>(`/market/items?q=${q}&limit=${MAX}`).then(r => r.items.map(i => ({ key: `i${i.id}`, area: 'Marktplatz' as const, title: i.title,
    sub: `${i.kind === 'wanted' ? 'Gesuch' : i.price ? money(i.price) : 'Zu verschenken'} · ${i.district}`, image: i.image, to: `/market/item/${i.id}` }))));
  if (things && live.shops) asks.push(get<ShopList>(`/shops?q=${q}`).then(r => r.shops.slice(0, MAX).map(s => ({ key: `s${s.id}`, area: 'Laden' as const, title: s.name,
    sub: [s.categoryName, s.city].filter(Boolean).join(' · '), image: s.logo ?? s.cover, to: `/shops/${s.id}` }))));
  if (things && live.sites) asks.push(get<SiteCard[]>(`/local/sites?q=${q}`).then(r => r.slice(0, MAX).map(s => ({ key: `w${s.slug}`, area: 'Geschäft' as const, title: s.name,
    sub: [s.branch, s.city].filter(Boolean).join(' · '), image: s.logo ?? s.image, to: `/site/${s.slug}` }))));
  if (wanted.kind === 'group' && live.groups) asks.push(get<{ groups: Group[] }>('/groups').then(r => {
    const named = wanted.item ? r.groups.filter(g => has(`${g.name} ${g.about}`, wanted.item)) : r.groups;
    return named.slice(0, MAX * 2).map(g => ({ key: `g${g.id}`, area: 'Gruppe' as const, title: g.name, sub: `${g.members} Mitglieder`, image: g.coverUrl, to: `/groups/${g.id}` }));
  }));
  const done = await Promise.allSettled(asks), ok = done.flatMap(d => d.status === 'fulfilled' ? [d.value] : []);
  return asks.length && !ok.length ? null : ok.flat();
}

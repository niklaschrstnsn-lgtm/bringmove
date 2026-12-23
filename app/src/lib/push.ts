/* Knöpfe in Push-Mitteilungen (Kategorien) und was beim Tippen passiert.
 * Die Kategorie-IDs schickt der Server mit (PUSH_CATEGORY in backend/src/messaging.ts).
 * Alle Knöpfe öffnen die App: so geht keine Aktion verloren, auch wenn die App beendet war. */
import { Platform } from 'react-native';
import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { ApiError, post } from './api';

export async function registerPushCategories() {
  if (Platform.OS === 'web') return;
  const open = { opensAppToForeground: true };
  await Promise.all([
    Notifications.setNotificationCategoryAsync('reply', [
      { identifier: 'reply', buttonTitle: 'Antworten', textInput: { submitButtonTitle: 'Senden', placeholder: 'Nachricht schreiben …' }, options: open },
    ]),
    Notifications.setNotificationCategoryAsync('offer', [
      { identifier: 'accept_offer', buttonTitle: 'Annehmen', options: open },
      { identifier: 'open', buttonTitle: 'Alle vergleichen', options: open },
    ]),
    Notifications.setNotificationCategoryAsync('direct', [
      { identifier: 'direct_accept', buttonTitle: 'Bestätigen', options: { ...open, isAuthenticationRequired: true } },
      { identifier: 'open', buttonTitle: 'Ansehen', options: open },
    ]),
    Notifications.setNotificationCategoryAsync('delay', [
      { identifier: 'delay_ok', buttonTitle: 'Passt', options: open },
      { identifier: 'delay_no', buttonTitle: 'Passt nicht', options: { ...open, isDestructive: true } },
    ]),
    Notifications.setNotificationCategoryAsync('code', [
      { identifier: 'open', buttonTitle: 'Code zeigen', options: open },
    ]),
    Notifications.setNotificationCategoryAsync('job', [
      { identifier: 'open', buttonTitle: 'Angebot abgeben', options: open },
    ]),
  ]).catch(() => { /* Knöpfe sind optional */ });
}

type Link = { screen: string; params?: Record<string, string> };
type Data = { link?: Link; orderId?: string | null };

/**
 * Knopf in einer Mitteilung ausführen. Liefert eine Meldung für den Hinweis oder null.
 * Ohne eigenen Knopf (Tippen auf die Mitteilung, „Ansehen“ …) öffnet openLink das Ziel.
 */
export async function runPushAction(action: string, data: Data, userText: string | undefined, openLink: (l?: Link) => void): Promise<{ title: string; text?: string } | null> {
  const p = data.link?.params ?? {};
  const orderId = data.orderId ?? p.id;
  try {
    switch (action) {
      case 'reply': {
        const body = userText?.trim();
        // Transport-Chats haben nur Knöpfe: dort öffnet „Antworten“ den Chat
        if (!body || !p.thread || /^(order|listing):/.test(p.thread)) { openLink(data.link); return null; }
        await post(`/threads/${encodeURIComponent(p.thread)}/messages`, { body });
        openLink(data.link);
        return { title: 'Antwort gesendet' };
      }
      case 'accept_offer':
        // Annehmen ist verbindlich: die App zeigt das Angebot mit Bestätigung, nichts wird ungefragt gebucht
        router.push({ pathname: '/customer/offers/[id]', params: { id: p.id, accept: p.offer ?? '' } });
        return null;
      case 'direct_accept':
        await post(`/orders/${orderId}/direct/accept`);
        router.push('/driver/ride');
        return { title: 'Buchung bestätigt', text: 'Der Kunde wird informiert.' };
      case 'delay_ok':
      case 'delay_no':
        await post(`/orders/${orderId}/delay/respond`, { accept: action === 'delay_ok' });
        openLink({ screen: 'customer/order', params: { id: String(orderId) } });
        return action === 'delay_ok' ? { title: 'Neue Zeit bestätigt' } : { title: 'Neue Zeit abgelehnt', text: 'Es gilt das vereinbarte Zeitfenster.' };
      default:
        openLink(data.link);
        return null;
    }
  } catch (e) {
    openLink(data.link);
    return { title: e instanceof ApiError ? e.message : 'Das hat nicht geklappt. Bitte versuch es in der App.' };
  }
}

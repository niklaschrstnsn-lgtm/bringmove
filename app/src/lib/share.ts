/* Link teilen: am Handy das Teilen-Menü (WhatsApp usw.), am Computer wird der Link kopiert */
import { Platform, Share } from 'react-native';
export async function shareLink(title: string, url: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (Platform.OS !== 'web') { await Share.share({ title, message: `${title}: ${url}` }); return 'shared'; }
    const n = globalThis.navigator;
    if (typeof n.share === 'function') { await n.share({ title, url }); return 'shared'; }
    await n.clipboard.writeText(url); return 'copied';
  } catch (e) { return (e as { name?: string }).name === 'AbortError' ? 'shared' : 'failed'; }
}

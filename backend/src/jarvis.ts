/** Jarvis – persönlicher Sprachassistent des Inhabers in der Support-Konsole (`/console/jarvis.html`).
 * Kein Teil der Kunden-App und keine KI im Produkt: Jarvis liest nur, was die Konsole ohnehin zeigt (Cockpit, Werbung),
 * über den Zugang der angemeldeten Person. Diese Route verrät die Agent-ID bzw. einen signierten Gesprächs-Link
 * nur an Zugänge mit Statistik-Recht (Inhaber, Administration). */
import type { FastifyInstance } from 'fastify';
import { config } from './config.ts';
import { requireStaff, audit } from './staff.ts';
import { fail } from './domain.ts';

export function registerJarvis(app: FastifyInstance) {
  app.get('/api/staff/jarvis/session', async req => {
    const s = requireStaff(req, 'stats.read');
    if (!config.jarvisAgentId) fail(503, 'jarvis_off', 'Jarvis ist nicht eingerichtet.');
    audit(s, 'Jarvis-Gespräch gestartet', null, null);
    if (!config.elevenlabsApiKey) return { agentId: config.jarvisAgentId };
    const r = await fetch(`https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(config.jarvisAgentId)}`,
      { headers: { 'xi-api-key': config.elevenlabsApiKey }, signal: AbortSignal.timeout(8000) }).catch(() => null);
    if (!r || !r.ok) fail(502, 'jarvis_unreachable', 'Jarvis ist gerade nicht erreichbar.');
    const { signed_url } = await r!.json() as { signed_url?: string };
    if (!signed_url) fail(502, 'jarvis_unreachable', 'Jarvis ist gerade nicht erreichbar.');
    return { signedUrl: signed_url };
  });
}

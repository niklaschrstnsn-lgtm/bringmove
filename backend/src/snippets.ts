/* Textbausteine für die Support-Konsole (Antwortvorlagen für Chat und Rückfragen).
 * Platzhalter {vorname} ersetzt die Konsole beim Einfügen durch den Vornamen des Nutzers.
 * Lesen: alle mit chats.read · Anlegen/Ändern/Löschen: ab Administration (snippets.manage), im Audit-Protokoll. */
import { config } from './config.ts';
import type { FastifyInstance } from 'fastify';
import { all, one, run, id, now } from './db.ts';
import { fail, str } from './domain.ts';
import { requireStaff, audit } from './staff.ts';

export const SNIPPET_CATEGORIES = ['Allgemein', 'Auftrag', 'Zahlung', 'Konto', 'Fahrer', 'Abschluss'];

const out = (r: Record<string, any>) => ({ id: r.id, title: r.title, category: r.category, body: r.body, updatedAt: r.updated_at });
function fields(b: Record<string, any>) {
  const title = str(b, 'title', { min: 2, max: 60 });
  const category = str(b, 'category');
  if (!SNIPPET_CATEGORIES.includes(category)) fail(400, 'validation', 'Unbekannte Kategorie.');
  const body = str(b, 'body', { min: 5, max: 1000 });
  return { title, category, body };
}

export function registerSnippetRoutes(app: FastifyInstance) {
  const B = (req: any) => (req.body ?? {}) as Record<string, any>;
  const P = (req: any) => (req.params ?? {}) as Record<string, string>;
  app.get('/api/staff/snippets', async req => {
    requireStaff(req, 'chats.read');
    return { categories: SNIPPET_CATEGORIES, items: all('SELECT * FROM canned_responses ORDER BY category, title').map(out).map(x => config.directPay ? { ...x, body: x.body.replace(' Du bekommst dann den vollen Betrag zurück.', '') } : x) }; // direkt bezahlt: es gibt nichts zu erstatten
  });
  app.post('/api/staff/snippets', async req => {
    const s = requireStaff(req, 'snippets.manage'); const f = fields(B(req)); const sid = id('cr');
    run('INSERT INTO canned_responses (id, title, category, body, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?)', sid, f.title, f.category, f.body, s.userId, now(), now());
    audit(s, 'Textbaustein angelegt', sid, f.title);
    return out(one('SELECT * FROM canned_responses WHERE id = ?', sid)!);
  });
  app.patch('/api/staff/snippets/:sid', async req => {
    const s = requireStaff(req, 'snippets.manage'); const sid = P(req).sid;
    one('SELECT 1 FROM canned_responses WHERE id = ?', sid) ?? fail(404, 'not_found', 'Textbaustein nicht gefunden.');
    const f = fields(B(req));
    run('UPDATE canned_responses SET title = ?, category = ?, body = ?, updated_at = ? WHERE id = ?', f.title, f.category, f.body, now(), sid);
    audit(s, 'Textbaustein geändert', sid, f.title);
    return out(one('SELECT * FROM canned_responses WHERE id = ?', sid)!);
  });
  app.delete('/api/staff/snippets/:sid', async req => {
    const s = requireStaff(req, 'snippets.manage'); const sid = P(req).sid;
    const r = one('SELECT title FROM canned_responses WHERE id = ?', sid) ?? fail(404, 'not_found', 'Textbaustein nicht gefunden.');
    run('DELETE FROM canned_responses WHERE id = ?', sid);
    audit(s, 'Textbaustein gelöscht', sid, r!.title);
    return { ok: true };
  });
}

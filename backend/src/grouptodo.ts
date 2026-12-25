/* Zähler für die Konsole-Kachel „Gruppen“. Eigene Datei, weil staff.ts sie lädt: groups.ts lädt selbst staff.ts und den Marktplatz, das ergäbe einen Kreis */
import { one } from './db.ts';

const LIVE = 'u.deleted_at IS NULL AND u.blocked_at IS NULL';
/** Offene Meldungen und Anfragen in Gruppen ohne Admin (die beantwortet das Team) */
export const groupTodo = () => (one(`SELECT COUNT(DISTINCT target_type || target_id) n FROM reports WHERE status = 'open' AND target_type IN ('grouppost','groupreply')`)!.n as number)
  + (one(`SELECT COUNT(*) n FROM community_members m JOIN users u ON u.id = m.user_id JOIN communities g ON g.id = m.group_id
      WHERE m.status = 'pending' AND g.hidden_at IS NULL AND ${LIVE}
        AND NOT EXISTS (SELECT 1 FROM community_members a JOIN users u ON u.id = a.user_id WHERE a.group_id = m.group_id AND a.status = 'active' AND a.role = 'admin' AND ${LIVE})`)!.n as number);

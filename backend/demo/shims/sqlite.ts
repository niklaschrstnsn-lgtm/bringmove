/* node:sqlite DatabaseSync – nachgebaut auf sql.js (SQLite als reines JavaScript) */
const g = globalThis as any;
const val = (v: any) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v);
export class DatabaseSync {
  db: any;
  constructor(_path: string) {
    const SQL = g.__BM_SQL; const saved: Uint8Array | null = g.__BM_DB_BYTES ?? null;
    this.db = saved ? new SQL.Database(saved) : new SQL.Database();
    g.__BM_DB = this.db;
  }
  exec(sql: string) { this.db.exec(sql); }
  close() { /* im Browser bleibt die Datenbank offen */ }
  prepare(sql: string) {
    const db = this.db;
    const rows = (params: any[]) => {
      const st = db.prepare(sql); const out: any[] = [];
      try { if (params.length) st.bind(params.map(val)); while (st.step()) out.push(st.getAsObject()); } finally { st.free(); }
      return out;
    };
    return {
      all: (...p: any[]) => rows(p),
      get: (...p: any[]) => rows(p)[0],
      run: (...p: any[]) => { const st = db.prepare(sql); try { if (p.length) st.bind(p.map(val)); st.step(); } finally { st.free(); } return { changes: db.getRowsModified() }; },
    };
  }
}

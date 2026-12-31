/* Mini-Ersatz für Fastify: gleiche Routen-API, Anfragen kommen per Funktionsaufruf statt über HTTP */
type Handler = (req: any, reply: any) => any;
type Route = { method: string; re: RegExp; keys: string[]; handler: Handler };
export default function Fastify(_opts?: any) {
  const routes: Route[] = [];
  let onError: (err: any, req: any, reply: any) => any = (e) => { throw e; };
  // Wie bei Fastify darf zwischen Adresse und Funktion ein Optionen-Objekt stehen (hier ohne Wirkung)
  const add = (method: string) => (path: string, a: Handler | object, b?: Handler) => {
    const handler = b ?? a as Handler;
    const keys: string[] = [];
    const re = new RegExp('^' + path.replace(/[.]/g, '\\.').replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
    // Wie bei Fastify: feste Adressen gehen vor Adressen mit Platzhalter (/shops/reservations vor /shops/:sid)
    routes[keys.length ? 'push' : 'unshift']({ method, re, keys, handler });
  };
  const app: any = {
    log: { info() {}, warn() {}, error: (e: any) => console.error(e) },
    register: async () => {}, setErrorHandler(fn: any) { onError = fn; }, setNotFoundHandler() {}, addHook() {}, decorate() {},
    get: add('GET'), post: add('POST'), put: add('PUT'), patch: add('PATCH'), delete: add('DELETE'),
    async handle(method: string, url: string, headers: Record<string, string>, body: any, file?: any) {
      const [path, qs = ''] = url.split('?');
      const query = Object.fromEntries(new URLSearchParams(qs));
      let status = 200, sent: any, didSend = false;
      const reply = { status(c: number) { status = c; return reply; }, code(c: number) { status = c; return reply; }, header() { return reply; }, send(x: any) { sent = x; didSend = true; return reply; } };
      for (const r of routes) {
        if (r.method !== method) continue;
        const m = r.re.exec(path); if (!m) continue;
        const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
        const req = { method, url, params, query, body, headers, file: async () => file };
        try { const res = await r.handler(req, reply); return { status, body: didSend ? sent : res }; }
        catch (e) { await onError(e, req, reply); return { status, body: sent }; }
      }
      return { status: 404, body: { error: 'not_found', message: 'Unbekannte Adresse.' } };
    },
  };
  return app;
}
export const noopPlugin = async () => {};

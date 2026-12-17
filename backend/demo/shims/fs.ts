/* node:fs / node:path / node:url / node:stream – nur was das Backend braucht. Fotos landen im Demo-Dateispeicher. */
const g = globalThis as any;
export const existsSync = () => false;
export const mkdirSync = () => undefined;
export const readFileSync = () => '';
export const writeFileSync = () => undefined;
export const copyFileSync = () => undefined;
export const readdirSync = (): string[] => [];
/** Verschieben zwischen öffentlichem und privatem Ordner: im Demo-Speicher zählt nur der Dateiname → nichts zu tun */
export const renameSync = () => undefined;
export function unlinkSync(path: string) { delete g.__BM_FILES?.[path.split('/').pop()!]; }
export function createWriteStream(path: string) { return { path }; }
export const resolve = (...p: string[]) => p.filter(Boolean).join('/').replace(/\/+/g, '/');
export const dirname = (p: string) => p.split('/').slice(0, -1).join('/') || '.';
export const extname = (p: string) => { const m = /\.[^./]+$/.exec(p); return m ? m[0] : ''; };
export const join = resolve;
export const fileURLToPath = () => '/demo/src/app.ts';
export async function pipeline(src: { dataUrl: string }, dst: { path: string }) { g.__BM_FILES[dst.path.split('/').pop()!] = src.dataUrl; }
export default { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, renameSync, unlinkSync, createWriteStream, readdirSync };

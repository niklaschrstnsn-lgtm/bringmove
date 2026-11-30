/* Browser-Buffer (npm „buffer“) um die Kodierung base64url ergänzt, die das Backend für Tokens nutzt */
// @ts-expect-error – direkter Pfad, damit der Alias „buffer“ nicht auf sich selbst zeigt
import { Buffer } from '../../node_modules/buffer/index.js';
const toStr = Buffer.prototype.toString;
Buffer.prototype.toString = function (enc?: string, ...rest: any[]) {
  if (enc === 'base64url') return toStr.call(this, 'base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return toStr.call(this, enc, ...rest);
};
const from = Buffer.from;
Buffer.from = function (v: any, enc?: any, ...rest: any[]) {
  if (enc === 'base64url' && typeof v === 'string') { v = v.replace(/-/g, '+').replace(/_/g, '/'); while (v.length % 4) v += '='; enc = 'base64'; }
  return from.call(Buffer, v, enc, ...rest);
} as any;
export { Buffer };
export default { Buffer };

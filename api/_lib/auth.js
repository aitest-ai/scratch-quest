import crypto from 'node:crypto';
import {getJson, putJson} from './store.js';
const SECRET = () => process.env.SESSION_SECRET || 'dev-secret-change-me';
const b64 = s => Buffer.from(s).toString('base64url');
export function sign(p, hours = 12) {
  const body = b64(JSON.stringify({...p, e: Date.now() + hours * 3600e3}));
  return body + '.' + crypto.createHmac('sha256', SECRET()).update(body).digest('base64url');
}
export function verify(tok) {
  if (!tok || !String(tok).includes('.')) return null;
  const [body, sig] = String(tok).split('.');
  const want = crypto.createHmac('sha256', SECRET()).update(body).digest('base64url');
  if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
  try { const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); return p.e > Date.now() ? p : null; } catch { return null; }
}
export const who = req => verify(String(req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
export const shareId = (cls, seat, unit) => crypto.createHmac('sha256', SECRET()).update(`share:${cls}:${seat}:${unit}`).digest('hex').slice(0, 16);
export const fileSig = p => crypto.createHmac('sha256', SECRET()).update('file:' + p).digest('hex').slice(0, 20);

const hash = (pw, salt) => crypto.scryptSync(String(pw), salt, 32).toString('hex');
export const mkPw = pw => { const salt = crypto.randomBytes(8).toString('hex'); return {salt, hash: hash(pw, salt)}; };
export const checkPw = (rec, pw) => { if (!rec) return false; const a = Buffer.from(hash(pw, rec.salt)), b = Buffer.from(rec.hash); return a.length === b.length && crypto.timingSafeEqual(a, b); };

export const ACC = 'config/accounts.json', ROSTER = 'config/roster.json', OPEN = 'config/open.json';
export async function accounts() { const a = (await getJson(ACC)) || {}; a.teachers = a.teachers || []; a.classes = a.classes || {}; a.school = a.school || '東新國小'; a.year = a.year || '115'; return a; }
export const saveAccounts = a => putJson(ACC, a);
// 管理員還沒改密碼時，用環境變數的初始密碼
export const adminRec = a => a.admin || (process.env.ADMIN_PASSWORD ? {salt: 'init', hash: hash(process.env.ADMIN_PASSWORD, 'init')} : null);
export async function roster() { const r = (await getJson(ROSTER)) || {}; r.entries = r.entries || []; return r; }
export const saveRoster = r => putJson(ROSTER, r);
export async function openUnits() { return (await getJson(OPEN)) || {}; }
export const DEFAULT_OPEN = ['u1'];
// 老師能管理的班級
export const myClasses = (a, au) => au.r === 'a' ? null : new Set(Object.keys(a.classes).filter(c => a.classes[c] === au.u));

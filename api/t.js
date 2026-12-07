// 老師端 API：管理員發老師帳號，老師管理自己的班級
import {getJson, getBuf, putJson, putBuf} from './_lib/store.js';
import {sign, who, mkPw, checkPw, accounts, saveAccounts, adminRec, roster, saveRoster, openUnits, DEFAULT_OPEN, myClasses, OPEN} from './_lib/auth.js';
import {send, body, q} from './_lib/http.js';
export const config = {api: {bodyParser: {sizeLimit: '2mb'}}};
const TID = /^[a-z0-9_]{2,20}$/;
const UNITS = ['u1', 'u2', 'u3', 'u4'];
const sortCls = (a, b) => a.localeCompare(b, 'zh-Hant', {numeric: true});
const tries = {};

export default async function handler(req, res) {
  const Q = q(req), a = Q.a;
  try {
    const b = req.method === 'POST' ? await body(req) : {};
    if (a === 'login') {
      const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0];
      const t = tries[ip] || {n: 0, at: Date.now()}; if (Date.now() - t.at > 60000) { t.n = 0; t.at = Date.now(); } t.n++; tries[ip] = t;
      if (t.n > 10) return send(res, 429, {error: '試太多次了，等一分鐘再試'});
      const acc = await accounts(), u = String(b.u || '').trim().toLowerCase(), p = String(b.p || '');
      if (u === 'admin') {
        if (!checkPw(adminRec(acc), p)) return send(res, 401, {error: '帳號或密碼不對'});
        return send(res, 200, {token: sign({r: 'a', u: 'admin'}), role: 'admin', name: '系統管理員'});
      }
      const tc = acc.teachers.find(x => x.id === u);
      if (!tc || !checkPw(tc, p)) return send(res, 401, {error: '帳號或密碼不對'});
      return send(res, 200, {token: sign({r: 't', u: tc.id}), role: 'teacher', name: tc.name});
    }
    const au = who(req); if (!au || (au.r !== 'a' && au.r !== 't')) return send(res, 401, {error: '請重新登入'});
    const acc = await accounts(), admin = au.r === 'a';
    if (!admin && !acc.teachers.some(x => x.id === au.u)) return send(res, 401, {error: '帳號已被刪除'});
    const mine = myClasses(acc, au), can = c => admin || mine.has(c);
    const r = await roster();
    const allCls = [...new Set(r.entries.map(e => e.cls))].sort(sortCls);

    if (a === 'me') {
      const me = admin ? {name: '系統管理員', role: 'admin'} : {name: acc.teachers.find(x => x.id === au.u).name, role: 'teacher'};
      return send(res, 200, {...me, school: acc.school, year: acc.year, classes: allCls.filter(can), owners: acc.classes,
        teachers: admin ? acc.teachers.map(x => ({id: x.id, name: x.name})) : undefined, adminDefault: admin && !acc.admin});
    }
    if (a === 'pw') { // 改自己的密碼
      if (String(b.np || '').length < 6) return send(res, 400, {error: '新密碼至少 6 個字'});
      if (admin) { if (!checkPw(adminRec(acc), b.op)) return send(res, 401, {error: '舊密碼不對'}); acc.admin = mkPw(b.np); }
      else { const tc = acc.teachers.find(x => x.id === au.u); if (!checkPw(tc, b.op)) return send(res, 401, {error: '舊密碼不對'}); Object.assign(tc, mkPw(b.np)); }
      await saveAccounts(acc); return send(res, 200, {ok: true});
    }
    if (a === 'teacher') { // 管理員：新增／重設／刪除老師、指定班級
      if (!admin) return send(res, 403, {error: '只有管理員可以'});
      const id = String(b.id || '').trim().toLowerCase();
      if (b.op === 'add') {
        if (!TID.test(id)) return send(res, 400, {error: '帳號只能用英文小寫、數字、底線，2～20 個字'});
        if (acc.teachers.some(x => x.id === id) || id === 'admin') return send(res, 400, {error: '這個帳號已經有人用了'});
        if (String(b.pw || '').length < 6) return send(res, 400, {error: '密碼至少 6 個字'});
        acc.teachers.push({id, name: String(b.name || id).slice(0, 20), ...mkPw(b.pw)});
      } else if (b.op === 'reset') {
        const tc = acc.teachers.find(x => x.id === id); if (!tc) return send(res, 404, {error: '找不到老師'});
        if (String(b.pw || '').length < 6) return send(res, 400, {error: '密碼至少 6 個字'}); Object.assign(tc, mkPw(b.pw));
      } else if (b.op === 'del') {
        acc.teachers = acc.teachers.filter(x => x.id !== id); Object.keys(acc.classes).forEach(c => { if (acc.classes[c] === id) delete acc.classes[c]; });
      } else if (b.op === 'assign') {
        const c = String(b.cls || ''); if (!allCls.includes(c)) return send(res, 404, {error: '沒有這個班級'});
        if (id) { if (!acc.teachers.some(x => x.id === id)) return send(res, 404, {error: '找不到老師'}); acc.classes[c] = id; } else delete acc.classes[c];
      } else return send(res, 400, {error: '不知道要做什麼'});
      await saveAccounts(acc); return send(res, 200, {ok: true});
    }
    if (a === 'roster') {
      if (req.method === 'GET') return send(res, 200, {entries: r.entries.filter(e => can(e.cls)).map(e => ({cls: e.cls, seat: e.seat, name: e.name, sid: e.sid}))});
      // 匯入一個班：整班取代
      const cls = String(b.cls || '').trim().slice(0, 20);
      if (!cls) return send(res, 400, {error: '請填班級名稱'});
      if (allCls.includes(cls) && !can(cls)) return send(res, 403, {error: '這個班級不是你的'});
      const list = (Array.isArray(b.students) ? b.students : []).map(s => ({cls, seat: Number(s.seat) | 0, name: String(s.name || '').trim().slice(0, 12), sid: String(s.sid || '').trim().slice(0, 12)})).filter(s => s.seat > 0 && s.name && s.sid);
      if (b.remove) { r.entries = r.entries.filter(e => e.cls !== cls); if (acc.classes[cls]) { delete acc.classes[cls]; await saveAccounts(acc); } await saveRoster(r); return send(res, 200, {ok: true}); }
      if (!list.length) return send(res, 400, {error: '沒有讀到學生資料'});
      r.entries = r.entries.filter(e => e.cls !== cls).concat(list); await saveRoster(r);
      if (!admin && !acc.classes[cls]) { acc.classes[cls] = au.u; await saveAccounts(acc); }
      return send(res, 200, {ok: true, n: list.length});
    }
    if (a === 'open') {
      const o = await openUnits();
      if (req.method === 'GET') { const out = {}; allCls.filter(can).forEach(c => { out[c] = o[c] || DEFAULT_OPEN; }); return send(res, 200, out); }
      const c = String(b.cls || ''); if (!can(c)) return send(res, 403, {error: '這個班級不是你的'});
      o[c] = (Array.isArray(b.units) ? b.units : []).filter(u => UNITS.includes(u)); await putJson(OPEN, o); return send(res, 200, {ok: true});
    }
    if (a === 'class') {
      const c = String(Q.cls || ''); if (!can(c)) return send(res, 403, {error: '這個班級不是你的'});
      const list = r.entries.filter(e => e.cls === c).sort((x, y) => x.seat - y.seat);
      const progs = await Promise.all(list.map(e => getJson(`prog/${c}/${e.seat}.json`)));
      return send(res, 200, {cls: c, open: (await openUnits())[c] || DEFAULT_OPEN, students: list.map((e, i) => ({seat: e.seat, name: e.name, prog: progs[i] || null}))});
    }
    if (a === 'file') {
      const c = String(Q.cls || ''), seat = Number(Q.seat) | 0, unit = String(Q.unit || '');
      if (!can(c) || !(UNITS.includes(unit) || /^u[1-4]b\d$/.test(unit))) return send(res, 403, {error: '不能看這份作品'});
      const v = Number(Q.v) || 0;
      const buf = await getBuf(v ? `work/${c}/${seat}/hist/${unit}/${v}.sb3` : `work/${c}/${seat}/${unit}.sb3`); if (!buf) return send(res, 404, {error: '還沒有作品'});
      res.statusCode = 200; res.setHeader('Content-Type', 'application/octet-stream'); res.setHeader('Cache-Control', 'no-store'); return res.end(buf);
    }
    // 還原學生作品到之前的某個備份（還原前會先把現在的版本也備份起來）
    if (a === 'restore' && req.method === 'POST') {
      const c = String(b.cls || ''), seat = Number(b.seat) | 0, unit = String(b.unit || ''), v = Number(b.v) || 0;
      if (!can(c) || !(UNITS.includes(unit) || /^u[1-4]b\d$/.test(unit)) || !v) return send(res, 403, {error: '不能還原這份作品'});
      const P = `prog/${c}/${seat}.json`, prog = await getJson(P); if (!prog || !prog.works || !prog.works[unit]) return send(res, 404, {error: '沒有作品'});
      const old = await getBuf(`work/${c}/${seat}/hist/${unit}/${v}.sb3`); if (!old) return send(res, 404, {error: '找不到這個備份'});
      const w = prog.works[unit], cur = await getBuf(`work/${c}/${seat}/${unit}.sb3`), ts = Date.now();
      if (cur) { await putBuf(`work/${c}/${seat}/hist/${unit}/${ts}.sb3`, cur); w.hist = (w.hist || []).concat(ts); }
      await putBuf(`work/${c}/${seat}/${unit}.sb3`, old); w.at = ts; w.restored = v; await putJson(P, prog);
      return send(res, 200, {ok: true});
    }
    send(res, 404, {error: '沒有這個功能'});
  } catch (e) { console.error(e); send(res, 500, {error: '伺服器忙碌，請再試一次'}); }
}

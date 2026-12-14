// 學生端 API
import {getJson, putJson, getBuf, putBuf, del} from './_lib/store.js';
import {sign, who, roster, openUnits, DEFAULT_OPEN, shareId} from './_lib/auth.js';
import {send, body, q, sendBuf} from './_lib/http.js';
export const config = {api: {bodyParser: {sizeLimit: '4.5mb'}}};
const UNITS = ['u1', 'u2', 'u3', 'u4'];
const progPath = (cls, seat) => `prog/${cls}/${seat}.json`;
const blank = () => ({levels: {}, plan: {}, works: {}, seen: {}});
const sortCls = (a, b) => a.localeCompare(b, 'zh-Hant', {numeric: true});
const tries = {};

export default async function handler(req, res) {
  const Q = q(req), a = Q.a;
  try {
    // 學生端的問題回報（寫進伺服器紀錄，方便查載入問題）
    if (a === 'clog') {
      let t = ''; try { t = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || await body(req)); } catch (e) { }
      console.warn('[clog] ' + String(t).slice(0, 1500)); return send(res, 200, {ok: true});
    }
    if (a === 'roster') {
      const r = await roster(), by = {};
      r.entries.forEach(e => { (by[e.cls] = by[e.cls] || []).push({seat: e.seat, name: e.name}); });
      return send(res, 200, {classes: Object.keys(by).sort(sortCls).map(c => ({cls: c, students: by[c].sort((x, y) => x.seat - y.seat)}))});
    }
    if (a === 'login' && req.method === 'POST') {
      const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0];
      const t = tries[ip] || {n: 0, at: Date.now()}; if (Date.now() - t.at > 60000) { t.n = 0; t.at = Date.now(); } t.n++; tries[ip] = t;
      if (t.n > 40) return send(res, 429, {error: '試太多次了，等一分鐘再試'});
      const b = await body(req), r = await roster();
      const e = r.entries.find(x => x.cls === b.cls && String(x.seat) === String(b.seat));
      if (!e) return send(res, 400, {error: '請先選班級和名字'});
      const pw = String(b.pw || '').trim().toLowerCase().replace(/\s/g, '').replace(/^(thes)+/, ''), sid = String(e.sid || '').toLowerCase();
      if (!sid || pw !== sid) return send(res, 401, {error: '密碼不對喔！密碼是 thes 加上你的學號'});
      return send(res, 200, {token: sign({r: 's', cls: e.cls, seat: e.seat, name: e.name}, 24 * 7), name: e.name, cls: e.cls, seat: e.seat});
    }
    const me = who(req); if (!me || me.r !== 's') return send(res, 401, {error: '請重新登入'});
    const P = progPath(me.cls, me.seat);
    if (a === 'me') {
      const prog = Object.assign(blank(), await getJson(P)), open = (await openUnits())[me.cls] || DEFAULT_OPEN;
      return send(res, 200, {name: me.name, cls: me.cls, seat: me.seat, prog, open});
    }
    if (a === 'prog' && req.method === 'POST') {
      const b = await body(req), prog = Object.assign(blank(), await getJson(P));
      if (b.id && /^u\d(l\d+|r|b\d+)$/.test(b.id)) {
        const old = prog.levels[b.id] || {tries: 0};
        const n = {...old, tries: (old.tries || 0) + 1, at: Date.now()};
        const stars = Math.max(0, Math.min(3, b.stars | 0));
        if (stars >= (old.stars || 0)) Object.assign(n, {stars, wrong: b.wrong | 0, hints: b.hints | 0, ms: b.ms | 0});
        if (!old.first) n.first = Date.now();
        if (b.extra && typeof b.extra === 'object') n.extra = JSON.parse(JSON.stringify(b.extra).slice(0, 4000));
        prog.levels[b.id] = n;
      }
      if (b.plan && typeof b.plan === 'object') { const p = {}; Object.keys(b.plan).slice(0, 12).forEach(k => { p[k] = String(b.plan[k]).slice(0, 200); }); prog.plan = p; }
      if (b.seen && typeof b.seen === 'object') Object.assign(prog.seen, b.seen);
      await putJson(P, prog);
      return send(res, 200, {ok: true, prog});
    }
    if (a === 'work') {
      const unit = String(Q.unit || ''); if (!UNITS.includes(unit) && !/^u[1-4]b\d$/.test(unit)) return send(res, 400, {error: '單元不對'});
      const isBonus = !UNITS.includes(unit);
      const fp = `work/${me.cls}/${me.seat}/${unit}.sb3`;
      if (req.method === 'GET') {
        const v = Number(Q.v) || 0;
        const buf = await getBuf(v ? `work/${me.cls}/${me.seat}/hist/${unit}/${v}.sb3` : fp); if (!buf) return send(res, 404, {error: '還沒有作品'});
        return sendBuf(res, buf, Q);
      }
      const b = await body(req);
      // 大作品分段上傳：每段先暫存，最後一段到了再合起來
      let buf;
      if (b.up) {
        const up = String(b.up).replace(/[^0-9a-z]/g, '').slice(0, 24), n = Number(b.n) | 0, i = Number(b.i) | 0;
        if (!up || n < 1 || n > 12 || i < 0 || i >= n || typeof b.chunk !== 'string') return send(res, 400, {error: '上傳資料不對'});
        const tp = k => `tmp/${me.cls}/${me.seat}/${up}/${k}`;
        await putBuf(tp(i), Buffer.from(b.chunk, 'utf8'));
        if (!b.done) return send(res, 200, {ok: true, part: i});
        const parts = await Promise.all(Array.from({length: n}, (_, k) => getBuf(tp(k))));
        if (parts.some(x => !x)) return send(res, 409, {error: '有一段沒傳到，請再存一次'});
        buf = Buffer.from(Buffer.concat(parts).toString('utf8'), 'base64');
        await Promise.all(Array.from({length: n}, (_, k) => del(tp(k)).catch(() => {})));
      } else {
        if (!b.sb3) return send(res, 400, {error: '沒有作品檔'});
        buf = Buffer.from(b.sb3, 'base64');
      }
      if (buf.length > 30_000_000) return send(res, 413, {error: '作品超過 30MB 了，請刪掉一些很大的聲音或圖片'});
      const prog = Object.assign(blank(), await getJson(P)), w = prog.works[unit] || {saves: 0};
      // 備份：蓋掉之前先把舊版留一份（每 3 分鐘最多一份；從起始作品存、或新檔明顯變小時一定留）
      if (w.at) {
        const old = await getBuf(fp), hist = w.hist || [], lastH = hist.length ? hist[hist.length - 1] : 0;
        const risky = (b.base === 'start' && w.base !== 'start') || (old && buf.length < old.length * 0.6);
        if (old && (risky || Date.now() - lastH > 180000)) {
          const ts = Date.now(); await putBuf(`work/${me.cls}/${me.seat}/hist/${unit}/${ts}.sb3`, old);
          hist.push(ts); while (hist.length > 12) { const d = hist.shift(); await del(`work/${me.cls}/${me.seat}/hist/${unit}/${d}.sb3`); }
          w.hist = hist;
        }
      }
      await putBuf(fp, buf);
      w.base = b.base === 'start' ? 'start' : 'own';
      w.saves = (w.saves || 0) + 1; w.at = Date.now(); w.size = buf.length;
      if (b.final && !isBonus) { w.final = Date.now(); w.share = shareId(me.cls, me.seat, unit); await putJson(`share/${w.share}.json`, {cls: me.cls, seat: me.seat, name: me.name, unit, at: Date.now(), title: String(b.title || '').slice(0, 40)}); }
      prog.works[unit] = w; await putJson(P, prog);
      return send(res, 200, {ok: true, work: w});
    }
    send(res, 404, {error: '沒有這個功能'});
  } catch (e) { console.error(e); send(res, 500, {error: '伺服器忙碌，請再試一次'}); }
}

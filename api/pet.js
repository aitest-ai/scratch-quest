// 獎勵區：畫筆海洋世界（自己畫生物，放進自己的水族箱和全班水族館）
// 星星 = 學生在課程拿到的星星總數，花掉的記在 meta.spent。
// 要先交貨過一份作品才開放。
import crypto from 'node:crypto';
import {getJson, putJson, del} from './_lib/store.js';
import {who, accounts, myClasses, roster} from './_lib/auth.js';
import {send, body, q} from './_lib/http.js';
export const config = {api: {bodyParser: {sizeLimit: '1mb'}}};

const KINDS = {aqua: {fish: 0, plant: 1, drift: 2, crawl: 2, turtle: 2, school: 2, jet: 2, puff: 3, glow: 3}, meadow: {walk: 0, plant: 1, fly: 2, cloud: 2}, space: {ship: 0, planet: 1, star: 2}};
const DECOR = {sand_b: 1, sand_c: 1, coral: 1, castle: 2, chest: 2, night: 3, cap1: 2, cap2: 3};
const mk = (c, s) => `pet/${c}/${s}.json`;
const ik = (c, s, id) => `peti/${c}/${s}/${id}.json`;
const ck = c => `pet/${c}/_class.json`;
const cap = b => 4 + (b && b.cap1 ? 2 : 0) + (b && b.cap2 ? 2 : 0);
const blank = () => ({spent: 0, feed: 6, buy: {}, scene: 'aqua', sand: 'a', on: {coral: true, castle: true, chest: true, night: false}, kind: {}, list: [], init: false});
const ID = /^[0-9a-z]{6,16}$/;

async function progOf(cls, seat) { return (await getJson(`prog/${cls}/${seat}.json`)) || {levels: {}, works: {}}; }
const earnedOf = p => Object.values(p.levels || {}).reduce((s, v) => s + Math.min(3, Number(v && v.stars) || 0), 0);
const unlocked = p => Object.values(p.works || {}).some(w => w && w.final);
async function loadMeta(cls, seat) { return Object.assign(blank(), (await getJson(mk(cls, seat))) || {}); }
async function classCfg(cls) { return Object.assign({scenes: ['aqua']}, (await getJson(ck(cls))) || {}); }
// 全班的生物清單（每次存檔時一起更新，讀全班時只要讀一個檔）
async function classIndex(cls) { return (await getJson(`pet/${cls}/_index.json`)) || {}; }
const slim = list => list.map(c => ({id: c.id, sc: c.sc, kid: c.kid, hid: !!c.hid}));
// 很多人同時存檔可能互相蓋掉，所以寫完再讀一次確認，不對就重寫
async function setIndex(cls, seat, list) {
  const want = JSON.stringify(slim(list));
  for (let k = 0; k < 4; k++) {
    const ix = await classIndex(cls); ix[seat] = slim(list); await putJson(`pet/${cls}/_index.json`, ix);
    await new Promise(r => setTimeout(r, 150 + Math.random() * 350));
    const ok = await classIndex(cls); if (JSON.stringify(ok[seat] || []) === want) return;
  }
}
// 老師打開全班水族館時，從每個人的資料重建一次清單（最準）
async function rebuildIndex(cls) {
  const seats = (await roster()).entries.filter(e => e.cls === cls).map(e => String(e.seat));
  const metas = await Promise.all(seats.map(s => getJson(mk(cls, s))));
  const ix = {}; seats.forEach((s, i) => { if (metas[i] && metas[i].list && metas[i].list.length) ix[s] = slim(metas[i].list); });
  await putJson(`pet/${cls}/_index.json`, ix); return ix;
}

export default async function handler(req, res) {
  const Q = q(req);
  try {
    // 圖片：<img> 帶不了登入資訊，用不容易猜的 id 保護
    if (Q.img) {
      const cls = String(Q.cls || ''), seat = String(Q.seat || ''), id = String(Q.img);
      if (!ID.test(id) || !/^\d{1,3}$/.test(seat)) return send(res, 400, {error: 'bad'});
      const o = await getJson(ik(cls, seat, id)); if (!o || !o.img) return send(res, 404, {error: 'none'});
      const m = /^data:image\/png;base64,(.+)$/.exec(o.img); if (!m) return send(res, 404, {error: 'none'});
      res.statusCode = 200; res.setHeader('Content-Type', 'image/png'); res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.end(Buffer.from(m[1], 'base64'));
    }
    const au = who(req); if (!au) return send(res, 401, {error: '請重新登入'});
    let cls, seat = null, teacher = false;
    if (au.r === 's') { cls = au.cls; seat = String(au.seat); }
    else if (au.r === 't' || au.r === 'a') {
      cls = String(Q.cls || (req.method === 'POST' ? (await peek(req)).cls : '') || '');
      const acc = await accounts(); if (au.r === 't' && !myClasses(acc, au).has(cls)) return send(res, 403, {error: '這個班級不是你的'});
      teacher = true;
    } else return send(res, 401, {error: '請重新登入'});

    if (req.method === 'GET') {
      const cfg = await classCfg(cls);
      if (Q.tank) {
        const ix = teacher && Q.fresh ? await rebuildIndex(cls) : await classIndex(cls), items = [];
        Object.entries(ix).forEach(([s, l]) => l.forEach(c => items.push({seat: s, ...c})));
        let names;
        if (teacher) { names = {}; (await roster()).entries.filter(e => e.cls === cls).forEach(e => { names[e.seat] = e.name; }); }
        return send(res, 200, {items: items.filter(i => teacher || !i.hid), scenes: cfg.scenes, names});
      }
      if (teacher) return send(res, 400, {error: 'bad'});
      const p = await progOf(cls, seat), meta = await loadMeta(cls, seat);
      return send(res, 200, {cls, seat, earned: earnedOf(p), unlocked: unlocked(p), meta, scenes: cfg.scenes});
    }

    const b = await body(req), act = b.act;
    if (teacher) {
      if (act === 'cfg') {
        const sc = ['aqua']; if (b.scenes && b.scenes.meadow) sc.push('meadow'); if (b.scenes && b.scenes.space) sc.push('space');
        await putJson(ck(cls), {scenes: sc}); return send(res, 200, {ok: true});
      }
      if (act === 'tdel') {
        const s = String(b.seat || ''), id = String(b.id || ''); if (!/^\d{1,3}$/.test(s)) return send(res, 400, {error: 'bad'});
        const meta = await loadMeta(cls, s); const c = meta.list.find(x => x.id === id); if (!c) return send(res, 404, {error: 'none'});
        c.hid = true; await putJson(mk(cls, s), meta); await setIndex(cls, s, meta.list); return send(res, 200, {ok: true});
      }
      return send(res, 400, {error: 'bad'});
    }

    const p = await progOf(cls, seat);
    if (!unlocked(p)) return send(res, 403, {error: 'locked'});
    const earned = earnedOf(p), meta = await loadMeta(cls, seat);
    if (act === 'sync') {
      const spent = Math.max(0, Math.floor(Number(b.spent)) || 0);
      // 花掉的星星只能變多、不能超過拿到的
      if (spent < meta.spent || spent > earned) return send(res, 409, {error: 'stars', earned, spent: meta.spent});
      const buy = {}; Object.keys(b.buy || {}).forEach(k => { const [sc, kid] = k.split(':'); if ((DECOR[k] !== undefined) || (KINDS[sc] && KINDS[sc][kid] !== undefined)) buy[k] = 1; });
      Object.assign(meta.buy, buy);
      const extra = spent - meta.spent;
      meta.feed = Math.max(0, Math.min(Number(b.feed) | 0, meta.feed + extra * 15 + 0));
      meta.spent = spent;
      if (KINDS[b.scene]) meta.scene = b.scene;
      if (['a', 'b', 'c'].includes(b.sand)) meta.sand = b.sand;
      if (b.on && typeof b.on === 'object') ['coral', 'castle', 'chest', 'night'].forEach(k => { if (k in b.on) meta.on[k] = !!b.on[k]; });
      if (b.kind && typeof b.kind === 'object') Object.keys(KINDS).forEach(sc => { if (KINDS[sc][b.kind[sc]] !== undefined) meta.kind[sc] = b.kind[sc]; });
      meta.init = true; await putJson(mk(cls, seat), meta); return send(res, 200, {ok: true});
    }
    if (act === 'save') {
      const sc = String(b.sc || ''), kid = String(b.kid || '');
      if (!KINDS[sc] || KINDS[sc][kid] === undefined) return send(res, 400, {error: 'kind'});
      if (KINDS[sc][kid] > 0 && !meta.buy[sc + ':' + kid]) return send(res, 403, {error: 'kind'});
      const cfg = await classCfg(cls); if (!cfg.scenes.includes(sc)) return send(res, 403, {error: 'scene'});
      if (meta.list.filter(c => c.sc === sc && !c.hid).length >= cap(meta.buy)) return send(res, 409, {error: 'full'});
      const img = String(b.img || ''); if (!/^data:image\/png;base64,/.test(img) || img.length > 600000) return send(res, 400, {error: 'img'});
      const id = crypto.randomBytes(6).toString('hex');
      await putJson(ik(cls, seat, id), {img, at: Date.now()});
      meta.list.push({id, sc, kid, w: b.w | 0, h: b.h | 0, at: Date.now()});
      meta.init = true; await putJson(mk(cls, seat), meta); await setIndex(cls, seat, meta.list);
      return send(res, 200, {ok: true, id});
    }
    if (act === 'del') {
      const id = String(b.id || ''); const n = meta.list.length; meta.list = meta.list.filter(c => c.id !== id);
      if (meta.list.length !== n) { await putJson(mk(cls, seat), meta); await setIndex(cls, seat, meta.list); await del(ik(cls, seat, id)); }
      return send(res, 200, {ok: true});
    }
    send(res, 400, {error: 'bad'});
  } catch (e) { console.error(e); send(res, 500, {error: '伺服器忙碌，請再試一次'}); }
}
// 老師 POST 時要先知道是哪一班（body 只能讀一次，所以暫存）
async function peek(req) { if (!req.__b) req.__b = await body(req); req.body = req.__b; return req.__b; }

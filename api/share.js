// 公開試玩：用分享碼看作品（只有交件的作品才有分享碼）
import {getJson, getBuf} from './_lib/store.js';
import {send, q, sendBuf} from './_lib/http.js';
export default async function handler(req, res) {
  const Q = q(req), id = String(Q.id || '').replace(/[^0-9a-f]/g, '');
  if (id.length < 12) return send(res, 400, {error: '分享碼不對'});
  const m = await getJson(`share/${id}.json`); if (!m) return send(res, 404, {error: '找不到這份作品'});
  if (Q.f) {
    const buf = await getBuf(`work/${m.cls}/${m.seat}/${m.unit}.sb3`); if (!buf) return send(res, 404, {error: '作品檔不見了'});
    return sendBuf(res, buf, Q);
  }
  send(res, 200, {name: m.name, cls: m.cls, unit: m.unit, at: m.at, title: m.title});
}

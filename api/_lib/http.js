export function send(res, code, obj) { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(obj)); }
export async function body(req, limit = 4_200_000) {
  if (req.body !== undefined && req.body !== null && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } }
  const chunks = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > limit) throw new Error('too large'); chunks.push(c); }
  const s = Buffer.concat(chunks).toString('utf8'); try { return s ? JSON.parse(s) : {}; } catch { return {}; }
}
export const q = req => { const u = new URL(req.url, 'http://x'); return Object.fromEntries(u.searchParams); };

// 傳作品檔：加了 part=N 時一次只傳 3MB 的一段（伺服器回應有 4.5MB 上限），x-parts 告訴前端總共幾段
export const PART = 3_000_000;
export function sendBuf(res, buf, Q) {
  res.setHeader('Content-Type', 'application/octet-stream'); res.setHeader('Cache-Control', 'no-store');
  if (Q && Q.part !== undefined) {
    const n = Math.max(1, Math.ceil(buf.length / PART)), i = Math.min(n - 1, Math.max(0, Number(Q.part) | 0));
    res.setHeader('x-parts', String(n)); res.setHeader('Access-Control-Expose-Headers', 'x-parts');
    res.statusCode = 200; return res.end(buf.subarray(i * PART, (i + 1) * PART));
  }
  res.statusCode = 200; return res.end(buf);
}

import {UNITS, EDITOR_TYPES} from './data.js';
const $ = s => document.querySelector(s);
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) { if (v === null || v === undefined || v === false) continue; if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'html') el.innerHTML = v; else el.setAttribute(k, v === true ? '' : v); }
  kids.flat(9).forEach(c => { if (c === null || c === undefined || c === false) return; el.append(c.nodeType ? c : document.createTextNode(String(c))); });
  return el;
}
function ic(n) { const i = h('img', {class: 'ic', src: `/img/ui/${n}.webp`, alt: ''}); i.onerror = () => i.remove(); return i; }
let tok = localStorage.getItem('sq-ttok'), ME = null, view = 'prog', curCls = localStorage.getItem('sq-tcls') || '', curUnit = 'u1';
async function api(a, {method = 'GET', body, query = ''} = {}) {
  const r = await fetch(`/api/t?a=${a}${query}`, {method, headers: {'Content-Type': 'application/json', ...(tok ? {Authorization: 'Bearer ' + tok} : {})}, body: body ? JSON.stringify(body) : undefined});
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && a !== 'login') { logout(); throw new Error(j.error || '請重新登入'); }
  if (!r.ok) throw new Error(j.error || '連線失敗');
  return j;
}
function logout() { localStorage.removeItem('sq-ttok'); tok = null; login(); }
$('#lo').onclick = logout;

function login() {
  $('#lo').hidden = true; $('#who').textContent = '';
  const u = h('input', {placeholder: '帳號', autocomplete: 'username'}), p = h('input', {type: 'password', placeholder: '密碼', autocomplete: 'current-password'}), err = h('div', {class: 'err'});
  const go = async () => { err.textContent = ''; try { const r = await api('login', {method: 'POST', body: {u: u.value, p: p.value}}); tok = r.token; localStorage.setItem('sq-ttok', tok); start(); } catch (e) { err.textContent = e.message; } };
  p.onkeydown = e => { if (e.key === 'Enter') go(); };
  $('#root').innerHTML = ''; $('#root').append(h('div', {class: 'card lg'}, h('h2', {}, '老師登入'), u, p, err, h('button', {class: 'btn', onclick: go}, '登入'), h('p', {class: 'note'}, '帳號由系統管理員建立。管理員帳號是 admin。')));
}

async function start() {
  try { ME = await api('me'); } catch (e) { return; }
  $('#who').textContent = `${ME.name}・${ME.school} ${ME.year} 學年度`; $('#who').style.display = ''; $('#lo').hidden = false;
  if (!ME.classes.includes(curCls)) curCls = ME.classes[0] || '';
  draw();
}
function draw() {
  const items = [['prog', '學習進度', 'chart'], ['open', '單元開放', 'unlock'], ['pet', '全班水族館', 'trophy'], ['roster', '班級名單', 'students']].concat(ME.role === 'admin' ? [['acc', '老師帳號', 'key']] : []).concat([['pw', '我的密碼', 'gear']]);
  const menu = h('div', {class: 'menu'}, items.map(([k, t, i]) => h('button', {class: view === k ? 'on' : '', onclick: () => { view = k; draw(); }}, ic(i), t)),
    view === 'prog' ? [h('div', {class: 'grp'}, '單元'), UNITS.map(u => h('button', {class: curUnit === u.id ? 'on' : '', onclick: () => { curUnit = u.id; draw(); }}, `${u.no}. ${u.title}`))] : null);
  const main = h('div', {class: 'main'});
  $('#root').innerHTML = ''; $('#root').append(h('div', {class: 'tw'}, menu, main));
  if (ME.adminDefault) main.append(h('div', {class: 'card', style: 'background:#fff3cf;margin-bottom:12px'}, ic('warning'), '管理員還在用初始密碼，請到「我的密碼」改掉。'));
  VIEWS[view](main);
}
function clsPicker(onchange) {
  if (!ME.classes.length) return h('div', {class: 'card'}, '目前沒有班級。請到「班級名單」匯入。');
  const s = h('select', {onchange: () => { curCls = s.value; localStorage.setItem('sq-tcls', curCls); onchange(); }}, ME.classes.map(c => h('option', {value: c}, c))); s.value = curCls;
  return h('label', {style: 'font-weight:700'}, '班級 ', s);
}
const fmtMs = ms => !ms ? '' : ms < 60000 ? Math.round(ms / 1000) + ' 秒' : Math.round(ms / 60000) + ' 分';
const fmtT = t => t ? new Date(t).toLocaleString('zh-TW', {month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false}) : '';
const stars = n => h('span', {class: n ? 'st' : 'st0'}, '★'.repeat(n || 0) + '☆'.repeat(3 - (n || 0)));

const VIEWS = {};
// 獎勵區：全班水族館（即時）
let petFrame = null;
addEventListener('message', e => {
  if (e.origin !== location.origin || !e.data || e.data.t !== 'petready' || !petFrame || e.source !== petFrame.contentWindow) return;
  petFrame.contentWindow.postMessage({t: 'petinit', pin: tok, nm: {}}, location.origin);
});
VIEWS.pet = async main => {
  const box = h('div', {}), msg = h('span', {class: 'note'});
  const cm = h('input', {type: 'checkbox'}), cs = h('input', {type: 'checkbox'});
  main.append(h('h2', {}, '全班水族館'), h('div', {class: 'sum'}, '學生交出第一份作品後，就能進大廳的「獎勵區」畫生物，用課程拿到的星星換飼料和新生物。這裡可以看全班的生物即時游動，在「每位同學」裡移除不適合的作品。'),
    h('div', {class: 'row'}, clsPicker(() => draw()), h('button', {class: 'btn small', onclick: open}, [ic('play'), '開啟全班水族館'])),
    h('div', {class: 'row'}, h('b', {}, '學生可用的主題：'), h('label', {}, '水族世界（固定開啟）'), h('label', {}, cm, ' 草地'), h('label', {}, cs, ' 太空'), h('button', {class: 'btn ghost small', onclick: saveSc}, '儲存'), msg), box);
  if (!curCls) return;
  const H = {Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json'};
  try { const r = await fetch('/api/pet?tank=1&cls=' + encodeURIComponent(curCls), {headers: H, cache: 'no-store'}); const d = await r.json(); cm.checked = (d.scenes || []).includes('meadow'); cs.checked = (d.scenes || []).includes('space'); } catch (e) { }
  async function saveSc() { msg.textContent = '儲存中…'; try { const r = await fetch('/api/pet', {method: 'POST', headers: H, body: JSON.stringify({cls: curCls, act: 'cfg', scenes: {meadow: cm.checked, space: cs.checked}})}); msg.textContent = r.ok ? '已儲存（學生重新整理後生效）' : '儲存失敗'; } catch (e) { msg.textContent = '儲存失敗'; } }
  function open() { box.innerHTML = ''; petFrame = h('iframe', {src: '/pet.html?tv=1&cls=' + encodeURIComponent(curCls), title: '全班水族館', style: 'width:100%;height:calc(100vh - 60px);min-height:600px;border:2px solid #ddd;border-radius:12px;margin-top:10px;background:#e9edf6'}); box.append(petFrame); }
};

VIEWS.prog = async main => {
  const u = UNITS.find(x => x.id === curUnit);
  const box = h('div', {}, '讀取中…');
  main.append(h('h2', {}, `第 ${u.no} 單元：${u.title}`), h('div', {class: 'row'}, clsPicker(() => draw()), h('button', {class: 'btn ghost small', onclick: () => draw()}, '重新整理'), h('button', {class: 'btn ghost small', onclick: () => csv()}, [ic('download'), '下載全部成績 CSV'])), box);
  if (!curCls) return;
  let d; try { d = await api('class', {query: '&cls=' + encodeURIComponent(curCls)}); } catch (e) { box.textContent = e.message; return; }
  window.__cls = d;
  const hasWork = u.levels.some(l => EDITOR_TYPES.includes(l.type) && l.type !== 'debug');
  const doneN = l => d.students.filter(s => s.prog && s.prog.levels[l.id] && s.prog.levels[l.id].stars).length;
  box.innerHTML = '';
  box.append(h('div', {class: 'sum'}, `${d.cls} 共 ${d.students.length} 人。本單元${d.open.includes(u.id) ? '已開放' : '尚未開放'}。滑鼠移到星星上可以看嘗試次數、錯誤、提示和花費時間。`),
    h('div', {class: 'tbl'}, h('table', {},
      h('tr', {}, h('th', {}, '座號'), h('th', {}, '姓名'), u.levels.map(l => h('th', {title: l.title, class: l.bonus ? 'bonus' : null}, tNo(u, l), h('small', {class: 'd'}, l.title))), h('th', {}, '星星'), u.id === 'u4' ? h('th', {}, '企劃') : null, hasWork ? h('th', {}, '作品') : null),
      h('tr', {}, h('th', {}, ''), h('th', {}, '完成人數'), u.levels.map(l => h('th', {}, doneN(l))), h('th', {}), u.id === 'u4' ? h('th', {}) : null, hasWork ? h('th', {}) : null),
      d.students.map(s => {
        const P = s.prog || {levels: {}, works: {}, plan: {}}, w = (P.works || {})[u.id];
        const tot = u.levels.reduce((a, l) => a + ((P.levels[l.id] || {}).stars || 0), 0);
        return h('tr', {}, h('td', {}, s.seat), h('td', {class: 'nm'}, s.name),
          u.levels.map(l => { const r = P.levels[l.id]; return h('td', {title: r ? `嘗試 ${r.tries || 1} 次・錯 ${r.wrong || 0}・提示 ${r.hints || 0}・${fmtMs(r.ms)}・${fmtT(r.at)}${r.extra && r.extra.mods ? '・模組 ' + r.extra.mods.join('、') : ''}${r.extra && r.extra.bug ? '・Bug ' + r.extra.bug : ''}` : '還沒做'}, stars(r && r.stars), l.bonus && (P.works || {})[l.id] ? h('a', {class: 'mini', target: '_blank', title: '試玩這個挑戰的作品', href: `/play.html?cls=${encodeURIComponent(d.cls)}&seat=${s.seat}&unit=${l.id}&n=${encodeURIComponent(s.name)}`}, '▶') : null); }),
          h('td', {}, tot), u.id === 'u4' ? h('td', {style: 'text-align:left;white-space:normal;min-width:160px', title: P.plan ? Object.values(P.plan).join(' / ') : ''}, P.plan && P.plan.name ? `${P.plan.name}（${(P.plan.base || '').split('（')[0]}）` : '') : null,
          hasWork ? h('td', {}, w ? [h('a', {class: 'btn sky small', target: '_blank', href: `/play.html?cls=${encodeURIComponent(d.cls)}&seat=${s.seat}&unit=${u.id}&n=${encodeURIComponent(s.name)}`}, [ic('play'), '試玩']), ' ', w.final ? h('span', {class: 'tag ok'}, '已交 ' + fmtT(w.final)) : h('span', {class: 'tag'}, '存檔 ' + fmtT(w.at)), (w.hist || []).length ? [' ', h('button', {class: 'btn ghost small', onclick: () => histBox(d.cls, s, u, w)}, '備份 ' + w.hist.length)] : null] : '') : null);
      }))));
};
const tNo = (u, l) => l.bonus ? `${u.no}-挑戰${u.levels.filter(x => x.bonus).indexOf(l) + 1}` : `${u.no}-${u.levels.filter(x => !x.bonus).indexOf(l) + 1}`;
// 作品備份：可以試玩以前的版本，或還原回去
function histBox(cls, s, u, w) {
  const play = v => `/play.html?cls=${encodeURIComponent(cls)}&seat=${s.seat}&unit=${u.id}&n=${encodeURIComponent(s.name)}&v=${v}`;
  const ov = h('div', {class: 'overlay', onclick: e => { if (e.target === ov) ov.remove(); }}, h('div', {class: 'card', style: 'max-width:520px;width:92vw;max-height:80vh;overflow:auto'},
    h('h3', {}, `${s.seat} 號 ${s.name}｜${u.title} 的備份`),
    h('div', {class: 'sum'}, '每次存檔前會把舊版留一份（最多 12 份）。先按「試玩」確認是哪一版，再按「還原」。還原前，現在的版本也會先備份起來，不會不見。'),
    [...w.hist].reverse().map(v => h('div', {class: 'row', style: 'justify-content:space-between;border-bottom:1px solid #eee;padding:6px 0'}, h('span', {}, new Date(v).toLocaleString('zh-TW')),
      h('span', {}, h('a', {class: 'btn sky small', target: '_blank', href: play(v)}, [ic('play'), '試玩']), ' ',
        h('button', {class: 'btn small', onclick: async ev => { if (!confirm('確定要把作品還原成 ' + new Date(v).toLocaleString('zh-TW') + ' 的版本嗎？')) return; ev.target.disabled = true; try { await api('restore', {method: 'POST', body: {cls, seat: s.seat, unit: u.id, v}}); alert('已還原。請學生回大廳再進入關卡（或重新整理），就會看到還原的版本。'); ov.remove(); draw(); } catch (e) { alert(e.message); ev.target.disabled = false; } }}, '還原')))),
    h('div', {class: 'actions'}, h('button', {class: 'btn ghost', onclick: () => ov.remove()}, '關閉'))));
  document.body.append(ov);
}
function csv() {
  const d = window.__cls; if (!d) return;
  const lv = UNITS.flatMap(u => u.levels.map(l => ({id: l.id, t: `${tNo(u, l)} ${l.title}`})));
  const rows = [['座號', '姓名', ...lv.map(x => x.t), '總星星']].concat(d.students.map(s => { const P = (s.prog || {}).levels || {}; const st = lv.map(x => (P[x.id] || {}).stars || 0); return [s.seat, s.name, ...st, st.reduce((a, b) => a + b, 0)]; }));
  const blob = new Blob(['﻿' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n')], {type: 'text/csv'});
  const a = h('a', {href: URL.createObjectURL(blob), download: `${d.cls}_Scratch成績.csv`}); document.body.append(a); a.click(); a.remove();
}

VIEWS.open = async main => {
  main.append(h('h2', {}, '單元開放'), h('p', {class: 'note'}, '沒有開放的單元，學生畫面上完全看不到。上課前把要上的單元打勾即可。'));
  let o; try { o = await api('open'); } catch (e) { main.append(e.message); return; }
  Object.keys(o).forEach(c => {
    const box = h('div', {class: 'unitbox'}, UNITS.map(u => { const cb = h('input', {type: 'checkbox'}); cb.checked = o[c].includes(u.id); cb.onchange = save; return h('label', {}, cb, `${u.no}. ${u.title}`); }));
    async function save() { const units = UNITS.filter((u, i) => box.querySelectorAll('input')[i].checked).map(u => u.id); try { await api('open', {method: 'POST', body: {cls: c, units}}); toast(`${c} 已更新`); } catch (e) { toast(e.message); } }
    main.append(h('div', {class: 'card', style: 'margin-bottom:10px'}, h('b', {}, c), box));
  });
  if (!Object.keys(o).length) main.append(h('div', {class: 'card'}, '目前沒有班級。'));
};
function toast(t) { let el = $('#toast'); if (!el) { el = h('div', {id: 'toast'}); document.body.append(el); } el.textContent = t; el.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('show'), 2400); }

VIEWS.roster = async main => {
  main.append(h('h2', {}, '班級名單'));
  let r; try { r = await api('roster'); } catch (e) { main.append(e.message); return; }
  const by = {}; r.entries.forEach(e => { (by[e.cls] = by[e.cls] || []).push(e); });
  const list = h('div', {class: 'card', style: 'margin-bottom:14px'}, h('h3', {style: 'margin-top:0'}, '目前的班級'),
    Object.keys(by).length ? Object.keys(by).sort().map(c => h('div', {class: 'row'}, h('b', {}, c), `${by[c].length} 人`, ME.role === 'admin' ? h('span', {class: 'note'}, '負責老師：' + ((ME.teachers || []).find(t => t.id === ME.owners[c]) || {name: '（管理員）'}).name) : null,
      h('button', {class: 'btn ghost small', onclick: async () => { if (!confirm(`確定刪除 ${c} 的名單？（學生的進度檔會保留）`)) return; await api('roster', {method: 'POST', body: {cls: c, remove: 1}}); ME = await api('me'); draw(); }}, '刪除'))) : '還沒有班級。');
  const cls = h('input', {placeholder: '班級名稱，例如 五年一班'}), ta = h('textarea', {placeholder: '每行一位學生：座號 姓名 學號\n例如：\n1 王小明 112001\n2 李小華 112002'}), file = h('input', {type: 'file', accept: 'application/pdf'});
  const prev = h('div'), err = h('div', {class: 'err'});
  let parsed = [];
  const parse = () => { parsed = parseRoster(ta.value); prev.innerHTML = ''; if (parsed.length) prev.append(h('div', {class: 'sum'}, `讀到 ${parsed.length} 位學生：`), h('div', {class: 'tbl', style: 'max-height:260px'}, h('table', {}, h('tr', {}, h('th', {}, '座號'), h('th', {}, '姓名'), h('th', {}, '學號')), parsed.map(s => h('tr', {}, h('td', {}, s.seat), h('td', {}, s.name), h('td', {}, s.sid)))))); };
  ta.oninput = parse;
  file.onchange = async () => {
    const f = file.files[0]; if (!f) return; err.textContent = '讀取 PDF 中…';
    try { const t = await pdfText(f); ta.value = t; parse(); err.textContent = parsed.length ? '' : 'PDF 裡沒有找到「座號 姓名 學號」，可以直接把名單貼在下面的框框。'; const m = t.match(/[一二三四五六]年[一二三四五六七八九十\d]+班/); if (m && !cls.value) cls.value = m[0]; } catch (e) { err.textContent = 'PDF 讀不出來：' + e.message; }
  };
  main.append(list, h('div', {class: 'card'}, h('h3', {style: 'margin-top:0'}, '匯入一個班（同名班級會整班取代）'),
    h('div', {class: 'row'}, cls, h('label', {}, '學校班級名單 PDF：', file)), h('p', {class: 'note'}, '也可以把名單直接貼進下面的框框。學生登入時選自己的名字，密碼是 thes＋學號。'), ta, prev, err,
    h('div', {class: 'actions'}, h('button', {class: 'btn', onclick: async () => {
      err.textContent = ''; if (!cls.value.trim()) { err.textContent = '請填班級名稱'; return; } if (!parsed.length) { err.textContent = '還沒有讀到學生'; return; }
      try { const j = await api('roster', {method: 'POST', body: {cls: cls.value.trim(), students: parsed}}); toast(`已匯入 ${j.n} 位學生`); ME = await api('me'); draw(); } catch (e) { err.textContent = e.message; }
    }}, '匯入'))));
};
function parseRoster(t) {
  const out = [], seen = new Set();
  t.split(/\n/).forEach(line => {
    const s = line.replace(/[，,\t|]/g, ' ').trim(); if (!s) return;
    let m = s.match(/^(\d{1,2})\s+([一-鿿‧·．・]{2,6})\s+([A-Za-z]?\d{4,10})/) || s.match(/([A-Za-z]?\d{5,10})\s+(\d{1,2})\s+([一-鿿‧·．・]{2,6})/);
    if (!m) return;
    const r = /^\d{1,2}$/.test(m[1]) ? {seat: +m[1], name: m[2], sid: m[3]} : {seat: +m[2], name: m[3], sid: m[1]};
    if (!seen.has(r.seat)) { seen.add(r.seat); out.push(r); }
  });
  return out.sort((a, b) => a.seat - b.seat);
}
async function pdfText(f) {
  const pdfjs = await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument({data: await f.arrayBuffer()}).promise; const lines = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const c = await (await doc.getPage(p)).getTextContent(), rows = {};
    c.items.forEach(it => { const y = Math.round(it.transform[5] / 3); (rows[y] = rows[y] || []).push(it); });
    Object.keys(rows).sort((a, b) => b - a).forEach(y => lines.push(rows[y].sort((a, b) => a.transform[4] - b.transform[4]).map(i => i.str.trim()).filter(Boolean).join(' ')));
  }
  return lines.join('\n');
}

VIEWS.acc = main => {
  main.append(h('h2', {}, '老師帳號'), h('p', {class: 'note'}, '由管理員建立老師帳號，再把班級指定給老師。老師登入後只看得到自己的班級。'));
  const id = h('input', {placeholder: '帳號（英文小寫）'}), nm = h('input', {placeholder: '顯示名稱，例如 王老師'}), pw = h('input', {placeholder: '初始密碼（至少 6 字）'}), err = h('div', {class: 'err'});
  const call = async body => { err.textContent = ''; try { await api('teacher', {method: 'POST', body}); ME = await api('me'); draw(); toast('已更新'); } catch (e) { err.textContent = e.message; } };
  main.append(h('div', {class: 'card', style: 'margin-bottom:14px'}, h('h3', {style: 'margin-top:0'}, '新增老師'), h('div', {class: 'row'}, id, nm, pw, h('button', {class: 'btn small', onclick: () => call({op: 'add', id: id.value, name: nm.value, pw: pw.value})}, '新增')), err));
  main.append(h('div', {class: 'card', style: 'margin-bottom:14px'}, h('h3', {style: 'margin-top:0'}, '老師列表'), (ME.teachers || []).length ? h('table', {}, h('tr', {}, h('th', {}, '帳號'), h('th', {}, '名稱'), h('th', {}, '負責班級'), h('th', {}, '')),
    ME.teachers.map(t => h('tr', {}, h('td', {}, t.id), h('td', {}, t.name), h('td', {}, Object.keys(ME.owners).filter(c => ME.owners[c] === t.id).join('、') || '—'),
      h('td', {}, h('button', {class: 'btn ghost small', onclick: () => { const p = prompt(`${t.name} 的新密碼（至少 6 字）`); if (p) call({op: 'reset', id: t.id, pw: p}); }}, '重設密碼'), ' ', h('button', {class: 'btn ghost small', onclick: () => { if (confirm(`刪除 ${t.name}？`)) call({op: 'del', id: t.id}); }}, '刪除'))))) : '還沒有老師帳號。'));
  main.append(h('div', {class: 'card'}, h('h3', {style: 'margin-top:0'}, '班級指定'), ME.classes.map(c => { const s = h('select', {onchange: () => call({op: 'assign', cls: c, id: s.value})}, h('option', {value: ''}, '（管理員）'), (ME.teachers || []).map(t => h('option', {value: t.id}, t.name))); s.value = ME.owners[c] || ''; return h('div', {class: 'row'}, h('b', {style: 'min-width:100px'}, c), s); })));
};
VIEWS.pw = main => {
  const op = h('input', {type: 'password', placeholder: '舊密碼'}), np = h('input', {type: 'password', placeholder: '新密碼（至少 6 字）'}), err = h('div', {class: 'err'});
  main.append(h('h2', {}, '我的密碼'), h('div', {class: 'card lg', style: 'margin:0'}, op, np, err, h('button', {class: 'btn', onclick: async () => { try { await api('pw', {method: 'POST', body: {op: op.value, np: np.value}}); toast('密碼已更新'); ME = await api('me'); draw(); } catch (e) { err.textContent = e.message; } }}, '更新密碼')));
};

if (tok) start(); else login();

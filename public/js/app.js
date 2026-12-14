import {UNITS, LEVEL, CAST, OPENING, ENDING, UNIT_INTRO, STUDIO, SIX, starsFor, EDITOR_TYPES} from './data.js';
import * as E from './editor.js';
import {demo as runDemo} from './demos.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  kids.flat(9).forEach(c => { if (c === null || c === undefined || c === false) return; el.append(c.nodeType ? c : document.createTextNode(String(c))); });
  return el;
}
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('show'), 2600); }
const put = (el, ...k) => el.append(...k.flat(9).filter(x => x !== null && x !== undefined && x !== false));
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- 圖示與頭像：全部用圖片 ---------- */
function ic(name, cls = '') { const i = h('img', {class: 'ic ' + cls, src: `/img/ui/${name}.webp`, alt: ''}); i.onerror = () => i.remove(); return i; }
const mark = st => h('span', {class: 'm ' + st}, st === 'ok' ? '✓' : st === 'no' ? '✗' : '');
const FLAG_SVG = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M5 3v18" stroke="#3b7a1e" stroke-width="2.2" stroke-linecap="round"/><path d="M6 4c4-2 7 2 12 0v9c-5 2-8-2-12 0z" fill="#4cbf2b" stroke="#3b7a1e" stroke-width="1.4"/></svg>';
const STOP_SVG = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M8 2h8l6 6v8l-6 6H8l-6-6V8z" fill="#ec5959" stroke="#b83838" stroke-width="1.4"/></svg>';
function av(who, cls = '', mood = '') {
  const c = CAST[who] || CAST.boss;
  const el = h('span', {class: 'av ' + cls, title: c.name});
  const img = h('img', {alt: c.name});
  const set = m => { img.onerror = m ? () => { img.onerror = null; img.src = `/img/chars/${c.img}.webp`; } : null; img.src = `/img/chars/${c.img}${m ? '-' + m : ''}.webp`; };
  set(mood); el.append(img);
  // 換表情：答錯擔心、看提示思考，過一下再換回來
  el.mood = (m, ms = 1800) => { clearTimeout(el._t); set(m); if (ms) el._t = setTimeout(() => set(mood), ms); };
  return el;
}
const face = ctx => ctx.face || {mood() { }};
const fill = t => String(t).replace(/\{name\}/g, S.me ? S.me.name : '');
function say(who, text, opt = {}) {
  const a = av(who, opt.size || '', opt.mood); if (opt.ctx) opt.ctx.face = a;
  return h('div', {class: 'say'}, a, h('div', {class: 'bubble'}, h('b', {class: 'nm'}, CAST[who].name), h('span', {html: fill(text)})));
}

/* ---------- 狀態與 API ---------- */
const S = {tok: localStorage.getItem('sq-tok'), me: null, prog: null, open: []};
async function api(a, {method = 'GET', body, query = ''} = {}) {
  // 連線不穩時自動重試（最多 3 次），每次最多等 25 秒
  let r = null, err = null;
  for (let k = 0; k < 3; k++) {
    try {
      const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 25000);
      r = await fetch(`/api/s?a=${a}${query}`, {method, signal: ac.signal, headers: {'Content-Type': 'application/json', ...(S.tok ? {Authorization: 'Bearer ' + S.tok} : {})}, body: body ? JSON.stringify(body) : undefined});
      clearTimeout(tm);
      if (r.status < 500) break;
    } catch (e) { err = e; r = null; }
    await new Promise(ok => setTimeout(ok, 1000 * (k + 1)));
  }
  if (!r) { clog('apifail', {a, err: err && err.message}); throw new Error('網路好像斷了，請再試一次'); }
  if (r.status === 401 && a !== 'login') { logout(); throw new Error('請重新登入'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || '連線失敗，請再試一次');
  return j;
}
function logout() { localStorage.removeItem('sq-tok'); S.tok = null; S.me = null; showLogin(); }
const totalStars = () => Object.values(S.prog.levels).reduce((s, x) => s + (x.stars || 0), 0);
const lvStars = id => (S.prog.levels[id] || {}).stars || 0;
const openUnits = () => UNITS.filter(u => S.open.includes(u.id));

let CUR = null;
function setScreen(cls = '') {
  if (CUR && CUR.cleanup) { CUR.cleanup(); } CUR = null;
  document.body.className = cls;
  E.stopAll();
  // 編輯器不要跟著頁面被清掉，先收起來
  const host = document.getElementById('scratchHost'); if (host) { document.body.append(host); host.style.display = 'none'; }
  const app = $('#app'); app.innerHTML = '';
  return app;
}

/* ================= 登入 ================= */
async function showLogin() {
  const app = setScreen();
  const err = h('div', {class: 'err'}), cls = h('select', {}), stu = h('select', {}), pw = h('input', {value: 'thes', autocomplete: 'off', inputmode: 'latin'});
  const go = h('button', {class: 'btn', onclick: doLogin}, '進入工作室');
  app.append(h('div', {class: 'scene login'}, h('div', {class: 'card loginbox'},
    av('kaka', 'big'),
    h('h1', {class: 'logo'}, STUDIO, h('small', {}, 'Scratch 遊戲設計小學徒')),
    h('label', {}, '班級', cls), h('label', {}, '我的名字', stu), h('label', {}, '密碼（thes＋學號）', pw),
    err, go, h('br'), h('a', {class: 'tlink', href: '/teacher.html'}, '老師後台'))));
  let classes = [];
  try { classes = (await api('roster')).classes; } catch (e) { err.textContent = e.message; }
  if (!classes.length) { err.textContent = err.textContent || '老師還沒有建立班級名單。'; }
  const last = JSON.parse(localStorage.getItem('sq-last') || '{}');
  cls.append(h('option', {value: ''}, '請選班級'), ...classes.map(c => h('option', {value: c.cls}, c.cls)));
  const fillStu = () => { stu.innerHTML = ''; const c = classes.find(x => x.cls === cls.value); stu.append(h('option', {value: ''}, c ? '請選名字' : '先選班級'), ...(c ? c.students.map(s => h('option', {value: s.seat}, s.name)) : [])); };
  cls.onchange = () => { fillStu(); err.textContent = ''; };
  if (last.cls && classes.some(c => c.cls === last.cls)) { cls.value = last.cls; fillStu(); }
  else fillStu();
  pw.onkeydown = e => { if (e.key === 'Enter') doLogin(); };
  pw.onfocus = () => { const v = pw.value; pw.setSelectionRange(v.length, v.length); };
  async function doLogin() {
    err.textContent = ''; if (!cls.value || !stu.value) { err.textContent = '請先選班級和名字'; return; }
    go.disabled = true;
    try {
      const r = await api('login', {method: 'POST', body: {cls: cls.value, seat: stu.value, pw: pw.value}});
      S.tok = r.token; localStorage.setItem('sq-tok', r.token); localStorage.setItem('sq-last', JSON.stringify({cls: cls.value}));
      await boot();
    } catch (e) { err.textContent = e.message; go.disabled = false; pw.classList.add('shake'); setTimeout(() => pw.classList.remove('shake'), 400); }
  }
}

async function boot() {
  try {
    const r = await api('me');
    S.me = {name: r.name, cls: r.cls, seat: r.seat}; S.prog = r.prog; S.open = r.open;
    E.preload();
    const opening = () => showStory(OPENING, async () => { S.prog.seen.opening = 1; api('prog', {method: 'POST', body: {seen: {opening: 1}}}).catch(() => { }); showMap(); }, {intro: true});
    if (!S.prog.seen.opening) opening(); else showMap();
  } catch (e) { if (S.tok) { toast(e.message); } showLogin(); }
}

/* ================= 開場故事（2D 動畫對話） ================= */
// 角色在 16:9 舞台裡的身高（佔舞台高度的比例），讓人物和場景比例一致
const HEIGHT = {boss: 74, mei: 70, cap: 72, kaka: 46, bug: 42};
// 場景背景：Gemini 還沒畫的場景，先用工作室背景
const BG_FALLBACK = 'studio';
function bgUrl(name, el) {
  const img = new Image();
  img.onload = () => { el.style.backgroundImage = `url(/img/bg/${name}.webp)`; };
  img.onerror = () => { if (name !== BG_FALLBACK) el.style.backgroundImage = `url(/img/bg/${BG_FALLBACK}.webp)`; };
  img.src = `/img/bg/${name}.webp`;
}
// 介面示範卡：直接用平臺真正的按鈕樣式示範
const STEP_DEMO = (cur, hint) => h('div', {class: 'step cur'}, h('span', {class: 'i'}, '1'), h('span', {class: 'tx'}, '從「事件」拖出「當綠旗被點擊」。', hint ? h('span', {class: 'h'}, ic('hint'), '事件是黃色的分類，第一塊就是綠旗。') : null,
  h('span', {class: 'stepnav'}, h('span', {class: 'btn ghost small' + (cur === 'hint' ? ' pulse' : '')}, ic('hint'), '提示'), h('span', {class: 'btn small' + (cur === 'next' ? ' pulse' : '')}, '做好了，下一步'))));
const SHOW = {
  units: () => h('div', {class: 'sc-units'}, UNITS.map(u => h('div', {class: 'sc-unit'}, h('img', {src: `/img/rooms/${u.room}.webp`, alt: ''}), h('b', {}, `第 ${u.no} 單元`), h('span', {}, u.title)))),
  types: () => h('div', {class: 'sc-types'}, [['list', '分類任務'], ['check', '小測驗'], ['search', '找一找'], ['sign', '問需求'], ['puzzle', '做做看'], ['bug-icon', '抓 Bug'], ['mod-speed', '追加需求'], ['deliver', '交貨'], ['book', '企劃單']].map(([i, t]) => h('div', {}, ic(i, 'big'), h('span', {}, t)))),
  six: () => h('ol', {class: 'sc-six'}, [['play', '試玩拆解'], ['list', '規則卡'], ['puzzle', '準備素材'], ['steps', '製作'], ['bug-icon', '測試除錯'], ['deliver', '調整交貨']].map(([i, t], k) => h('li', {}, h('i', {}, k + 1), ic(i, 'big'), h('b', {}, t)))),
  bench: () => h('div', {class: 'sc-bench'}, h('div', {class: 'l'}, h('b', {}, '左邊：引導'), h('i'), h('i'), h('i', {class: 'g'})), h('div', {class: 'r'}, h('b', {}, '右邊：真正的 Scratch'), h('img', {src: '/img/rooms/room2.webp', alt: ''}))),
  steps: () => h('div', {}, ruleCardView({say: '玩家點到 Bug 怪，就加 1 分，Bug 怪跳到別的地方。', blocks: ['當角色被點擊', '變數 分數 改變 1', '定位到 隨機 位置']}, 1), STEP_DEMO('next')),
  hint: () => STEP_DEMO('hint', true),
  check: () => h('div', {class: 'checks'}, h('div', {class: 'ck ok'}, mark('ok'), h('span', {}, '卡卡有「當綠旗被點擊」')), h('div', {class: 'ck no'}, mark('no'), h('span', {}, '卡卡會往前移動', h('span', {class: 'fix'}, '「動作」裡的「移動 10 點」，接在綠旗下面。'))), h('div', {class: 'actions'}, h('span', {class: 'btn leaf pulse'}, ic('check'), '檢查作品'))),
  trial: () => h('div', {class: 'checks'}, h('div', {class: 'ck'}, '試跑中……請等 3 秒，先不要動滑鼠和鍵盤。'), h('div', {class: 'ck ok'}, mark('ok'), h('span', {}, '試跑：按方向鍵卡卡會走'))),
  save: () => h('div', {class: 'sc-save'}, h('span', {class: 'btn ghost small dark pulse'}, '← 存檔回大廳'), h('span', {}, '✓ 已存檔 10:42'), h('p', {}, '每分鐘自動存檔一次')),
  stars: () => h('div', {class: 'sc-stars'}, [[3, '一次做對，沒看提示'], [2, '答錯＋看提示 3 次以內'], [1, '其他：完成就有一顆']].map(([n, t]) => h('div', {}, h('span', {class: 'st'}, '★'.repeat(n), h('i', {}, '★'.repeat(3 - n))), h('span', {}, t))), h('p', {}, '可以隨時回來重玩，拿更多星星')),
  badges: () => h('div', {class: 'sc-badges'}, UNITS.map(u => h('div', {}, h('img', {src: `/img/badges/${u.id}.webp`, alt: ''}), h('span', {}, u.title)))),
  deliver: () => h('div', {class: 'sc-deliver'}, h('div', {class: 'selfck'}, ['自己玩一次，每一項都打勾', '交貨後拿到試玩網址'].map(t => h('label', {}, h('input', {type: 'checkbox', checked: true, disabled: true}), h('span', {}, t)))), h('span', {class: 'btn pulse'}, ic('deliver'), '交貨')),
  recap: () => h('ol', {class: 'sc-recap'}, [['steps', '先看步驟'], ['hint', '卡住按提示'], ['check', '做完按檢查'], ['deliver', '離開記得存檔']].map(([i, t]) => h('li', {}, ic(i, 'big'), h('b', {}, t))))
};

function showStory(lines, done, opt = {}) {
  const app = setScreen();
  const stagebox = h('div', {class: 'stagebox'});
  const cardSlot = h('div', {class: 'showcard', hidden: true});
  const nm = h('div', {class: 'nm'}), tx = h('div', {class: 'tx'});
  const dlg = h('div', {class: 'dlg', onclick: next}, nm, tx, h('div', {class: 'nx'}, '▼ 點一下繼續'));
  const prog = h('div', {class: 'sprog'});
  const story = h('div', {class: 'scene story2'}, stagebox, h('div', {class: 'lower'}, cardSlot, dlg), prog, h('button', {class: 'btn ghost small skip', onclick: () => finish()}, '跳過'));
  stagebox.append(cardSlot.cloneNode());
  const onStage = new Map(); // who -> element
  const intro = h('div', {class: 'intro2'}, h('div', {class: 'swirl'}, [1, 2, 3, 4].map(k => h('i', {style: `animation-delay:${k * -0.3}s`}))),
    h('div', {class: 'cart'}, h('b', {}), h('span', {})), h('div', {class: 'itx'}, '咦？這片舊卡帶……在發光？'), h('div', {class: 'flash'}),
    h('button', {class: 'btn ghost small skip', onclick: () => finish()}, '跳過'));
  { const ci = new Image(); ci.onload = () => { const c = intro.querySelector('.cart'); c.innerHTML = ''; c.classList.add('img'); c.append(ci); }; ci.src = '/img/bg/intro-cart.webp'; }
  // 第一幕：插卡帶（有 intro-insert 圖就用，沒有就用教室圖）
  const setIntroBg = n => { const im = new Image(); im.onload = () => { intro.style.backgroundImage = `url(/img/bg/${n}.webp)`; intro.classList.add('hasbg'); }; im.onerror = () => { if (n !== 'intro-classroom') setIntroBg('intro-classroom'); }; im.src = `/img/bg/${n}.webp`; };
  bgUrl(opt.bg || lines[0].bg || BG_FALLBACK, stagebox);
  let i = -1, typing = null, full = '', ended = false, T = [];
  if (opt.intro) {
    app.append(intro); intro.classList.add('first'); setIntroBg('intro-insert');
    const itx = intro.querySelector('.itx'); itx.textContent = '放學後，你在電腦教室撿到一片舊卡帶，好奇地把它插進了電腦……';
    T = [setTimeout(() => { intro.classList.remove('first'); setIntroBg('intro-classroom'); itx.textContent = '咦？這片舊卡帶……在發光？'; }, 3200),
      setTimeout(() => intro.classList.add('pull'), 5000), setTimeout(() => { itx.textContent = '哇啊啊啊——！'; }, 5100),
      setTimeout(() => intro.classList.add('white'), 6500), setTimeout(() => { intro.remove(); app.append(story); setTimeout(next, 500); }, 7100)];
  } else { app.append(story); setTimeout(next, 400); }
  function finish() { if (ended) return; ended = true; T.forEach(clearTimeout); clearInterval(typing); done(); }

  function actorEl(who) {
    const c = CAST[who], el = h('div', {class: 'actor2', style: `--h:${HEIGHT[who] || 60}%`});
    const img = h('img', {alt: c.name});
    el.pose = p => { img.onerror = p ? () => { img.onerror = null; img.src = `/img/chars/${c.img}-full.webp`; } : null; img.src = `/img/chars/${c.img}-full${p ? '-' + p : ''}.webp`; };
    el.pose(''); el.append(h('i', {class: 'shadow'}), img);
    return el;
  }
  // 依照場上人數和有沒有示範卡，排好每個人站的位置
  function layout(hasCard) {
    const who = [...onStage.keys()], n = who.length;
    const wide = matchMedia('(min-aspect-ratio: 1/1)').matches && hasCard;
    const pos = wide ? [[24], [16, 34], [12, 25, 38]][n - 1] : [[50], [33, 67], [22, 50, 78]][n - 1];
    who.forEach((w, k) => { onStage.get(w).style.left = (pos ? pos[k] : 50) + '%'; });
  }
  function next() {
    if (typing) { clearInterval(typing); typing = null; tx.textContent = full; return; }
    i++; if (i >= lines.length) return finish();
    const l = lines[i];
    prog.textContent = `${i + 1} / ${lines.length}`;
    if (l.bg && i > 0) {
      stagebox.classList.add('fade'); setTimeout(() => { bgUrl(l.bg, stagebox); onStage.forEach(el => el.remove()); onStage.clear(); speak(l); setTimeout(() => stagebox.classList.remove('fade'), 60); }, 350);
    } else speak(l);
  }
  function speak(l) {
    full = fill(l.t);
    const me = l.who === 'me';
    nm.textContent = me ? '你' : CAST[l.who].name; dlg.classList.toggle('mine', me);
    tx.textContent = '';
    // 示範卡
    const card = l.show && SHOW[l.show] ? SHOW[l.show]() : null;
    const inStage = stagebox.querySelector('.showcard');
    [cardSlot, inStage].forEach(slot => { slot.innerHTML = ''; slot.hidden = !card; });
    if (card) { cardSlot.append(card); inStage.append(card.cloneNode(true)); }
    if (!me) {
      let el = onStage.get(l.who);
      if (!el) { el = actorEl(l.who); el.style.left = (onStage.size % 2 ? 115 : -15) + '%'; stagebox.append(el); onStage.set(l.who, el); void el.offsetWidth; }
      el.pose(l.pose || '');
      onStage.forEach((e, w) => e.classList.toggle('on', w === l.who));
      layout(!!card);
      if (l.exit) setTimeout(() => { el.style.left = '120%'; setTimeout(() => { el.remove(); onStage.delete(l.who); }, 900); }, 1600);
    } else { onStage.forEach(e => e.classList.remove('on')); layout(!!card); }
    let k = 0; typing = setInterval(() => { tx.textContent = full.slice(0, ++k); if (k >= full.length) { clearInterval(typing); typing = null; } }, 32);
  }
}
const replayOpening = () => showStory(OPENING, showMap, {intro: true});
const playEnding = () => showStory(ENDING, showMap, {bg: 'ending'});

/* ================= 工作室大廳（單元地圖） ================= */
const ROOM_COLOR = {u1: ['#ffd08a', '#ff9e6b'], u2: ['#bfe9a8', '#5fc48a'], u3: ['#9fb2ff', '#4b3f9e'], u4: ['#ffc2dc', '#c86fd1']};
const mainLv = u => u.levels.filter(l => !l.bonus), bonusLv = u => u.levels.filter(l => l.bonus);
const unitDoneOf = u => mainLv(u).every(l => lvStars(l.id));
// 獎勵要交貨之後才開放
const delivered = uid => !!(S.prog.works[uid] && S.prog.works[uid].final);
const anyDelivered = () => Object.keys(S.prog.works || {}).some(delivered);
function nextLevel() { for (const u of openUnits()) for (const l of mainLv(u)) if (!lvStars(l.id)) return {u, l}; return null; }
function showMap() {
  const app = setScreen();
  const nx = nextLevel();
  app.append(h('div', {class: 'hall'},
    h('div', {class: 'top'}, h('span', {class: 'brand'}, ic('logo', 'lg'), STUDIO), h('span', {class: 'chip'}, `${S.me.cls} ${S.me.name}`), h('span', {class: 'chip stars'}, `★ ${totalStars()}`), h('button', {class: 'btn ghost small', onclick: replayOpening}, [ic('replay'), '重看開場']), h('button', {class: 'btn ghost small', onclick: logout}, '登出')),
    h('div', {class: 'hallin'},
      h('div', {class: 'guide'}, av('kaka'), h('div', {class: 'bubble'}, h('b', {class: 'nm'}, '卡卡'),
        nx ? h('span', {}, `${S.me.name}，下一關是「${nx.u.title}」的〈${nx.l.title}〉，我們出發吧！ `, h('button', {class: 'btn small', onclick: () => openLevel(nx.l.id)}, '開始'))
          : h('span', {}, '目前開放的關卡你都完成了！想拿更多星星，可以回去重玩。'))),
      h('div', {class: 'reward' + (anyDelivered() ? '' : ' locked'), onclick: () => anyDelivered() ? showPet() : toast('交出第一份作品（單元最後的「交貨」）就會開放')},
        h('img', {class: 'rimg', src: '/img/rooms/reward.webp', alt: '', onerror: e => e.target.remove()}),
        h('div', {}, h('b', {}, '獎勵區：畫筆海洋世界'), h('div', {class: 'k'}, anyDelivered() ? `畫一隻自己的魚放進水族箱，全班都看得到！用你的 ★ ${totalStars()} 顆星星換飼料和新生物。` : '交出第一份作品之後開放：自己畫魚、布置水族箱，還能看全班的水族館。')),
        h('span', {class: 'btn small' + (anyDelivered() ? '' : ' ghost')}, anyDelivered() ? [ic('play'), '進去看看'] : [ic('key'), '交貨後開放'])),
      h('div', {class: 'rooms'}, openUnits().map((u, ui) => {
        const got = mainLv(u).reduce((s, l) => s + lvStars(l.id), 0), max = mainLv(u).length * 3;
        const lvBtn = (l, label) => { const st = lvStars(l.id);
          return h('button', {class: 'lv' + (st ? ' done' : '') + (l.bonus ? ' bonus' : '') + (nx && nx.l.id === l.id ? ' next' : ''), onclick: () => openLevel(l.id)},
            h('span', {class: 'n' + (String(label).length > 3 ? ' long' : '')}, st ? '✓' : label), h('span', {class: 't'}, l.title, h('span', {class: 'k'}, l.bonus ? '加分挑戰・自由選做' : `步驟 ${l.step + 1}・${SIX[l.step]}`)),
            h('span', {class: 's', html: [1, 2, 3].map(n => n <= st ? '<b>★</b>' : '★').join('')})); };
        const bl = bonusLv(u), bdone = bl.filter(l => lvStars(l.id)).length;
        const img = h('img', {src: `/img/rooms/${u.room}.webp`, alt: ''}); img.onerror = () => img.remove();
        const [c1, c2] = ROOM_COLOR[u.id];
        return h('section', {class: 'room', style: `--c1:${c1};--c2:${c2};animation-delay:${ui * 80}ms`},
          h('div', {class: 'pic'}, img, h('span', {class: 'no'}, `第 ${u.no} 單元`), h('span', {class: 'cust'}, av(u.who, 'sm')), unitDoneOf(u) ? h('img', {class: 'badge', src: `/img/badges/${u.id}.webp`, alt: '完成徽章', title: '單元完成！'}) : null),
          h('div', {class: 'body'}, h('h2', {}, u.title), h('div', {class: 'sub'}, u.sub),
            h('div', {class: 'bar'}, h('i', {style: `width:${Math.round(got / max * 100)}%`})),
            h('div', {class: 'lvs'}, mainLv(u).map((l, i) => lvBtn(l, `${u.no}-${i + 1}`))),
            bl.length ? (delivered(u.id) ? h('details', {class: 'bonusbox', open: ''},
              h('summary', {}, ic('trophy'), `加分挑戰區（${bdone}/${bl.length}）`, h('span', {class: 'k'}, '交貨完成，挑戰開放了！不做也不影響徽章')),
              h('div', {class: 'lvs'}, bl.map((l, i) => lvBtn(l, `★${i + 1}`))))
              : h('div', {class: 'bonusbox locked'}, h('div', {class: 'sum'}, ic('key'), `加分挑戰區（${bl.length} 個挑戰）`), h('span', {class: 'k'}, '完成這個單元的「交貨」就會開放'))) : null));
      })),
      !openUnits().length ? h('div', {class: 'card'}, '老師還沒有開放單元，請等老師開放。') : null)));
}
const TYPE_LABEL = {demo: '試玩拆解', rules: '規則卡', myrules: '規則卡', assets: '準備素材', sort: '分類任務', quiz: '小測驗', map: '找一找', code: '做做看', ask: '問需求', debug: '抓 Bug', power: '追加需求', deliver: '交貨', plan: '企劃單', free: '自由創作', test: '試玩檢查'};

/* ================= 關卡共用 ================= */
// 上方的六步驟進度條
function sixStrip(step) { return h('span', {class: 'six'}, SIX.map((t, i) => h('i', {class: i < step ? 'past' : i === step ? 'cur' : ''}, i + 1, h('b', {}, t)))); }
// 規則卡上的積木名稱，依分類上色
// 積木分類：顏色和 Scratch 左邊的分類名稱
const CATS = {mo: ['動作', '藍色'], lk: ['外觀', '紫色'], snd: ['音效', '粉紫色'], ev: ['事件', '黃色'], ctl: ['控制', '橘黃色'], se: ['偵測', '淺藍色'], op: ['運算', '綠色'], var: ['變數', '橘色']};
function blockCat(t) {
  return /^（/.test(t) ? 'note' : /^當/.test(t) ? 'ev' : /^廣播/.test(t) ? 'ev' : /^(重複|如果|等待|停止|建立分身|分身)/.test(t) ? 'ctl' : /^(變數|建立一個變數)/.test(t) ? 'var'
    : /^(隨機取數|字串組合|.*除以|.*[<>=]\s*.*〉?$)/.test(t) ? 'op' : /^(碰到|計時器|詢問|答案|.*鍵被按下|滑鼠|鼠標)/.test(t) ? 'se'
    : /^(說出|想著|造型|背景|尺寸|下一個|隱藏|顯示|圖像效果|移到)/.test(t) ? 'lk' : /^(播放|音量|停播)/.test(t) ? 'snd' : 'mo';
}
// 積木圖：直接複製 Scratch 編輯器裡真正的積木（和學生看到的一模一樣），找不到才用文字積木
const REAL = [
  [/^當.*綠旗/, /^當被點擊$/], [/^當角色被點擊/, /^當角色被點擊$/], [/^當收到訊息/, /^當收到訊息/], [/^當背景換成/, /^當背景換成/], [/^當分身產生/, /^當分身產生$/], [/^當.*鍵被按下/, /^當.*鍵被按下$/],
  [/^廣播.*並等待/, /廣播訊息並等待$/], [/^廣播/, /廣播訊息$/],
  [/^重複無限次/, /^重複無限次$/], [/^重複直到/, /^重複直到$/], [/^重複/, /重複次$/], [/^如果.*否則/, /^如果那麼否則$/], [/^如果/, /^如果那麼$/],
  [/^等待直到/, /^等待直到$/], [/^等待/, /等待秒$/], [/^停止/, /^停止/], [/^建立.*分身/, /的分身$/], [/^分身刪除/, /^分身刪除$/],
  [/^變數.*設為/, /^\d*變數.*設為$/], [/^變數.*改變/, /^\d*變數.*改變$/],
  [/^定位到\s*隨機/, /定位到位置$/], [/^定位到/, /定位到x:y:$/], [/^滑行.*x/, /滑行秒到x:y:$/], [/^滑行/, /滑行秒到位置$/], [/^移動/, /移動點$/], [/^面朝/, /面朝度$/],
  [/^x\s*改變/, /^[-\d]*x改變$/], [/^x\s*設為/, /^[-\d]*x設為$/], [/^y\s*改變/, /^[-\d]*y改變$/], [/^y\s*設為/, /^[-\d]*y設為$/], [/^y\s*座標/, /^y座標$/], [/^x\s*座標/, /^x座標$/],
  [/^說出.*持續/, /說出持續秒$/], [/^說出/, /說出$/], [/^(下一個造型|造型換成\s*下一個)/, /^造型換成下一個$/], [/^造型換成/, /[^一個]造型換成$/],
  [/^(下一個背景|背景換成\s*下一個)/, /^背景換成下一個$/], [/^背景換成/, /[^一個]背景換成$/], [/^尺寸設為/, /尺寸設為%$/], [/^隱藏$/, /^隱藏$/], [/^顯示$/, /^顯示$/],
  [/^圖像效果清除/, /^圖像效果清除$/], [/^圖像效果.*改變/, /圖像效果顏色改變$/], [/^圖像效果.*設為/, /圖像效果顏色設為$/],
  [/^播放音效.*直到/, /^播放音效直到結束$/], [/^播放音效/, /^播放音效$/], [/^音量設為/, /音量設為%$/],
  [/^碰到顏色/, /^碰到顏色？$/], [/^碰到/, /碰到？$/], [/鍵被按下？/, /^空白鍵被按下？$/], [/^計時器重置/, /^計時器重置$/], [/^計時器$/, /^計時器$/],
  [/^詢問/, /詢問並等待$/], [/^答案$/, /^詢問的答案$/], [/^隨機取數/, /隨機取數到$/], [/^字串組合/, /字串組合$/], [/除以.*餘數/, /^除以的餘數$/],
  [/^〈?[^〉]*\s>\s[^〉]*〉?$/, /^\d*>$/], [/^〈?[^〉]*\s<\s[^〉]*〉?$/, /^\d*<$/], [/^〈?[^〉]*\s=\s[^〉]*〉?$/, /^\d*=$/]
];
function realBlock(t) {
  const host = document.getElementById('scratchHost'); if (!host || !host.offsetParent) return null;
  const m = REAL.find(r => r[0].test(String(t).trim())); if (!m) return null;
  const g = [...host.querySelectorAll('.blocklyFlyout .blocklyBlockCanvas > g')].find(x => m[1].test(x.textContent.replace(/\s+/g, '')));
  if (!g) return null;
  let bb; try { bb = g.getBBox(); } catch (e) { return null; } if (!bb || !bb.width) return null;
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), c = g.cloneNode(true);
  c.removeAttribute('transform');
  // 文字顏色和字型是靠編輯器的樣式表，複製出來要直接寫在積木上
  const ot = g.querySelectorAll('*'), ct = c.querySelectorAll('*');
  ot.forEach((o, i) => { const cs = getComputedStyle(o), d = ct[i]; if (!d) return;
    let st = `fill:${cs.fill};stroke:${cs.stroke};stroke-width:${cs.strokeWidth};fill-opacity:${cs.fillOpacity};opacity:${cs.opacity};display:${cs.display === 'none' ? 'none' : 'inline'};visibility:${cs.visibility}`;
    if (o.tagName === 'text' || o.tagName === 'tspan') st += `;font-family:${cs.fontFamily};font-size:${cs.fontSize};font-weight:${cs.fontWeight}`;
    d.setAttribute('style', st); }); svg.setAttribute('viewBox', `${bb.x - 2} ${bb.y - 2} ${bb.width + 4} ${bb.height + 4}`);
  svg.setAttribute('width', Math.round((bb.width + 4) * 0.8)); svg.setAttribute('height', Math.round((bb.height + 4) * 0.8));
  svg.setAttribute('class', 'realblk'); svg.append(c);
  return h('span', {class: 'realwrap', title: t}, svg);
}
function blockChip(t) { return h('span', {class: 'blk ' + blockCat(t)}, t); }
const hintBlock = t => realBlock(t) || blockChip(t);
// 編輯器打開後，把畫面上的文字積木換成真正的 Scratch 積木
function upgradeChips(root) { root.querySelectorAll('.blk').forEach(el => { if (el.closest('.realwrap')) return; const r = realBlock(el.textContent); if (r) el.replaceWith(r); }); }
// 幫學生打開 Scratch 左邊的分類，並閃一下
function openCat(name) {
  const it = [...document.querySelectorAll('#scratchHost .scratchCategoryMenuItem, #scratchHost .blocklyToolboxCategory')].find(e => e.textContent.trim() === name);
  if (!it) return toast('左邊的積木分類找「' + name + '」');
  // Scratch 的分類要用「按下、放開」才會切換
  const r = it.getBoundingClientRect(), o = {bubbles: true, cancelable: true, view: window, button: 0, buttons: 1, pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2};
  const tg = document.elementFromPoint(o.clientX, o.clientY) || it;
  ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(k => tg.dispatchEvent(new (k.startsWith('pointer') ? PointerEvent : MouseEvent)(k, o)));
  it.classList.add('sqflash'); setTimeout(() => it.classList.remove('sqflash'), 4000);
}
// 「積木在哪裡」提示：每塊積木在哪個分類，按一下直接打開
function whereBox(bl) {
  const seen = new Set();
  return h('div', {class: 'where'}, h('b', {}, '找不到積木嗎？它們在這裡：'),
    bl.map(t => { const c = blockCat(t); if (c === 'note' || !CATS[c]) return null;
      return h('div', {class: 'wrow'}, hintBlock(t), h('span', {}, ` 在「${CATS[c][0]}」分類（${CATS[c][1]}）`),
        seen.has(c) ? null : (seen.add(c), h('button', {class: 'btn ghost small', onclick: () => openCat(CATS[c][0])}, '幫我打開'))); }));
}
function ruleCardsOf(u) { const r = u.levels.find(x => x.type === 'rules'); return r ? r.rules : []; }
function ruleCardView(r, i) { return h('div', {class: 'rcard'}, h('b', {}, `規則卡 ${i + 1}`), h('p', {}, r.say), h('div', {class: 'blks'}, r.blocks.map(blockChip))); }
function showPet() {
  const app = setScreen('inpet');
  app.append(h('div', {class: 'petscr'}, h('div', {class: 'lvtop'}, h('button', {class: 'btn ghost small', onclick: showMap}, '← 回大廳'), h('span', {class: 'title'}, '獎勵區：畫筆海洋世界'), h('span', {class: 'chip'}, '★ ' + totalStars())),
    h('iframe', {src: '/pet.html?embed=1', title: '畫筆海洋世界', class: 'petfr'})));
}
const lvNo = (u, l) => l.bonus ? '★' + (bonusLv(u).indexOf(l) + 1) : `${u.no}-${mainLv(u).indexOf(l) + 1}`;
function openLevel(id) {
  const f = LEVEL(id); if (!f || !S.open.includes(f.u.id)) return showMap();
  if (f.l.bonus && !delivered(f.u.id)) { toast('完成這個單元的「交貨」，加分挑戰才會開放'); return showMap(); }
  const key = 'intro_' + f.u.id;
  if (UNIT_INTRO[f.u.id] && !S.prog.seen[key]) {
    S.prog.seen[key] = 1; api('prog', {method: 'POST', body: {seen: {[key]: 1}}}).catch(() => { });
    return showStory(UNIT_INTRO[f.u.id], () => openLevel(id));
  }
  const ctx = {u: f.u, l: f.l, t0: Date.now(), wrong: 0, hints: 0, hinted: new Set()};
  if (EDITOR_TYPES.includes(f.l.type)) return bench(ctx);
  const app = setScreen('inlevel');
  app.append(h('div', {class: 'lvtop'}, h('button', {class: 'btn ghost small', onclick: showMap}, '← 回大廳'), h('span', {class: 'title'}, `${lvNo(f.u, f.l)} ${f.l.title}`), sixStrip(f.l.step), h('span', {class: 'chip'}, '★ ' + totalStars())));
  const stage = h('div', {class: 'stage'}); app.append(stage);
  stage.append(say(f.l.who, f.l.ask, {size: 'big', ctx}));
  const box = h('div', {class: 'card task'}); stage.append(box);
  RUN[f.l.type](ctx, box, stage); CUR = ctx;
}

async function finish(ctx, extra) {
  const stars = starsFor(ctx), id = ctx.l.id, before = lvStars(id);
  const body = {id, stars, wrong: ctx.wrong, hints: ctx.hints, ms: Date.now() - ctx.t0, extra};
  try { const r = await api('prog', {method: 'POST', body}); S.prog = r.prog; }
  catch (e) { toast('成績沒有存到：' + e.message); S.prog.levels[id] = {...(S.prog.levels[id] || {}), stars: Math.max(stars, before)}; }
  winScreen(ctx, stars, extra);
}
function winScreen(ctx, stars, extra) {
  const {u, l} = ctx, grp = l.bonus ? bonusLv(u) : mainLv(u), i = grp.indexOf(l);
  const nx = l.bonus ? grp.slice(i + 1).find(x => !lvStars(x.id)) || grp.find(x => !lvStars(x.id)) : grp[i + 1];
  const firstBonus = !l.bonus && !nx ? bonusLv(u).find(x => !lvStars(x.id)) : null;
  for (let k = 0; k < 40; k++) document.body.append(h('i', {class: 'confetti', style: `left:${Math.random() * 100}vw;background:${['#ffc83d', '#ff6b9d', '#5bb8ff', '#4cc38a', '#ff8a3d'][k % 5]};animation-duration:${1.6 + Math.random() * 1.6}s;animation-delay:${Math.random() * .5}s`}));
  setTimeout(() => document.querySelectorAll('.confetti').forEach(x => x.remove()), 4000);
  const msg = stars === 3 ? '一次就做對，太厲害了！' : stars === 2 ? '做得很好！少看幾次提示就能拿滿三顆星。' : '完成就是進步！想拿更多星星可以再挑戰一次。';
  const unitDone = unitDoneOf(u);
  const isLast = u.id === 'u4' && l === grp[grp.length - 1] && !l.bonus;
  const ov = h('div', {class: 'overlay'}, h('div', {class: 'card win'},
    h('h2', {}, ic('trophy', 'big'), '過關！'),
    h('div', {class: 'bigstars'}, h('img', {class: 'burst', src: '/img/ui/stars-burst.webp', alt: ''}), [1, 2, 3].map(n => h('span', {class: n <= stars ? 'on' : '', style: `animation-delay:${n * 180}ms`}, '★'))),
    unitDone && !nx && !l.bonus ? h('div', {class: 'gotbadge'}, h('img', {src: `/img/badges/${u.id}.webp`, alt: ''}), h('b', {}, `完成「${u.title}」，拿到單元徽章！`)) : null,
    h('div', {style: 'color:var(--mut)'}, msg),
    say(l.who, l.done, {mood: 'happy'}),
    extra && extra.share ? h('div', {class: 'share'}, [ic('play'), '你的作品試玩網址：'], h('a', {href: '/play.html?id=' + extra.share, target: '_blank'}, location.origin + '/play.html?id=' + extra.share)) : null,
    h('div', {class: 'actions', style: 'justify-content:center'},
      h('button', {class: 'btn ghost', onclick: () => { ov.remove(); showMap(); }}, '回大廳'),
      nx ? h('button', {class: 'btn', onclick: () => { ov.remove(); openLevel(nx.id); }}, l.bonus ? '下一個挑戰' : '下一關') : null,
      firstBonus ? h('button', {class: 'btn ghost', onclick: () => { ov.remove(); openLevel(firstBonus.id); }}, [ic('trophy'), '去加分挑戰區']) : null,
      isLast ? h('button', {class: 'btn', onclick: () => { ov.remove(); playEnding(); }}, '看結局') : null)));
  document.body.append(ov);
}

/* ================= 非編輯器關卡 ================= */
const RUN = {};

RUN.sort = (ctx, box) => {
  const {l} = ctx; let r = 0;
  function round() {
    box.innerHTML = '';
    const R = l.rounds[r]; let sel = null, left = R.cards.length;
    const pool = h('div', {class: 'pool'});
    const bins = l.bins.map((b, bi) => h('div', {class: 'bin', onclick: () => drop(bi)}, h('h4', {}, b)));
    box.append(h('div', {class: 'prog'}, l.rounds.map((_, k) => h('i', {class: k < r ? 'ok' : k === r ? 'on' : ''}))),
      h('div', {class: 'game'}, R.game), h('p', {style: 'text-align:center;margin:0 0 8px;color:var(--mut)'}, '先點一張卡片，再點它屬於的格子。'), pool, h('div', {class: 'bins'}, bins));
    shuffle(R.cards).forEach(([t, ans], k) => {
      const c = h('button', {class: 'cardx', style: `animation-delay:${k * 70}ms`, onclick: () => { pool.querySelectorAll('.cardx').forEach(x => x.classList.remove('sel')); c.classList.add('sel'); sel = {c, t, ans}; bins.forEach(b => b.classList.add('armed')); }}, t);
      pool.append(c);
    });
    function drop(bi) {
      if (!sel) return toast('先點上面的一張卡片');
      if (sel.ans === bi) {
        bins[bi].append(h('div', {class: 'cardx ok'}, '✓ ' + sel.t)); sel.c.remove(); sel = null; left--;
        bins.forEach(b => b.classList.remove('armed'));
        if (!left) setTimeout(() => { r++; if (r < l.rounds.length) round(); else finish(ctx); }, 600);
      } else { ctx.wrong++; face(ctx).mood('worried'); bins[bi].classList.add('shake'); setTimeout(() => bins[bi].classList.remove('shake'), 400); toast('再想想看，這張卡片在說哪一件事？'); }
    }
  }
  round();
};

RUN.quiz = (ctx, box) => {
  const {l} = ctx; let i = 0;
  function q() {
    box.innerHTML = '';
    const Q = l.qs[i]; let tried = false;
    const why = h('div');
    const opts = Q.a.map((a, k) => h('button', {class: 'opt', onclick: () => pick(k, opts[k])}, a));
    box.append(h('div', {class: 'prog'}, l.qs.map((_, k) => h('i', {class: k < i ? 'ok' : k === i ? 'on' : ''}))), h('div', {class: 'qbox'}, `第 ${i + 1} 題：${Q.q}`), Q.blocks ? h('div', {class: 'qblocks'}, Q.blocks.map(blockChip)) : null, h('div', {class: 'opts'}, opts), why);
    function pick(k, b) {
      if (b.classList.contains('right')) return;
      if (k !== Q.c) { b.classList.add('wrong', 'shake'); face(ctx).mood('worried'); if (!tried) ctx.wrong++; tried = true; return; }
      b.classList.add('right'); opts.forEach(o => o.disabled = true);
      why.replaceWith(h('div', {class: 'why'}, ic('hint'), Q.why, h('div', {class: 'actions'}, h('button', {class: 'btn', onclick: () => { i++; if (i < l.qs.length) q(); else finish(ctx); }}, i + 1 < l.qs.length ? '下一題' : '完成 ✓'))));
    }
  }
  q();
};

RUN.demo = (ctx, box, stage) => {
  const {l} = ctx;
  const cv = h('canvas', {class: 'democv', tabindex: 0});
  const qbox = h('div', {class: 'card task'}, h('div', {class: 'intro'}, ic('play'), '先玩一次範例。玩完之後，這裡會出現拆解題。'));
  let stopDemo = null, played = false;
  const go = h('button', {class: 'btn', onclick: start}, [ic('play'), '開始試玩']);
  const tip = {bug: '用滑鼠點 Bug 怪', fruit: '用鍵盤 ← → 移動籃子（手機可以用手指拖）', maze: '用鍵盤方向鍵開太空船'}[l.game];
  box.append(h('div', {class: 'demowrap'}, cv, h('div', {class: 'demobar'}, h('span', {}, tip), go)));
  stage.append(qbox);
  const unlock = () => { if (played) return; played = true; qbox.innerHTML = ''; RUN.quiz(ctx, qbox); };
  function start() { if (stopDemo) stopDemo(); cv.focus(); stopDemo = runDemo(cv, l.game, () => { go.textContent = '再玩一次'; unlock(); }); setTimeout(unlock, 25000); }
  const c = cv.getContext('2d'); cv.width = 480; cv.height = 360; c.fillStyle = '#2b2247'; c.fillRect(0, 0, 480, 360); c.fillStyle = '#fff'; c.font = 'bold 26px sans-serif'; c.textAlign = 'center'; c.fillText('按「開始試玩」', 240, 185);
  ctx.cleanup = () => stopDemo && stopDemo();
};

RUN.rules = (ctx, box) => {
  const {l} = ctx; let i = 0;
  const SLOT = [['when', '什麼時候'], ['cond', '在什麼情況（如果／重複）'], ['act', '做什麼']];
  function card() {
    box.innerHTML = '';
    const R = l.rules[i], pick = {};
    const fb = h('div');
    box.append(h('div', {class: 'prog'}, l.rules.map((_, k) => h('i', {class: k < i ? 'ok' : k === i ? 'on' : ''}))),
      h('div', {class: 'rsay'}, h('b', {}, `玩法第 ${i + 1} 句`), R.say),
      h('div', {class: 'slots'}, SLOT.map(([k, t]) => h('div', {class: 'slot', 'data-k': k}, h('h4', {}, t), h('div', {class: 'chips'}, R[k].o.map((o, j) => h('button', {class: 'chip2', onclick: e => { pick[k] = j; e.currentTarget.parentNode.querySelectorAll('.chip2').forEach(x => x.classList.remove('sel')); e.currentTarget.classList.add('sel'); e.currentTarget.closest('.slot').classList.remove('bad'); }}, o)))))),
      h('div', {class: 'actions'}, h('button', {class: 'btn leaf', onclick: check}, [ic('check'), '這張規則卡完成了'])), fb);
    function check() {
      const miss = SLOT.filter(([k]) => pick[k] === undefined);
      if (miss.length) return toast(`「${miss[0][1]}」還沒選`);
      const bad = SLOT.filter(([k]) => pick[k] !== R[k].c);
      box.querySelectorAll('.slot').forEach(el => el.classList.toggle('bad', bad.some(([k]) => k === el.dataset.k)));
      if (bad.length) { ctx.wrong++; face(ctx).mood('worried'); toast('有打紅框的地方再想想看'); return; }
      box.querySelectorAll('.chip2').forEach(x => x.disabled = true);
      fb.replaceWith(h('div', {class: 'why'}, h('b', {}, '翻成 Scratch 積木就是：'), h('div', {class: 'blks'}, R.blocks.map(blockChip)), R.mem ? h('p', {}, ic('hint'), R.mem) : null,
        h('div', {class: 'actions'}, h('button', {class: 'btn', onclick: () => { i++; if (i < l.rules.length) card(); else finish(ctx); }}, i + 1 < l.rules.length ? '下一張規則卡' : '完成 ✓'))));
    }
  }
  card();
};

RUN.myrules = (ctx, box) => {
  const {l} = ctx, plan = S.prog.plan || {}, rows = [];
  const list = h('div', {class: 'myrules'}), err = h('div', {class: 'err'});
  const sel = (opts, v) => { const el = h('select', {}, h('option', {value: ''}, '請選擇'), opts.map(o => h('option', {value: o}, o))); if (v) el.value = v; return el; };
  function addRow(v = []) {
    if (rows.length >= 6) return toast('最多六張');
    const r = {when: sel(l.vocab.when, v[0]), cond: sel(l.vocab.cond, v[1]), act: sel(l.vocab.act, v[2]), say: h('input', {placeholder: '這張卡在遊戲裡是什麼意思？例如：拍到蚊子就加分', maxlength: 60, value: v[3] || ''})};
    rows.push(r);
    list.append(h('div', {class: 'myrule'}, h('b', {}, `規則卡 ${rows.length}`), r.say, h('div', {class: 'myslots'}, h('label', {}, '什麼時候', r.when), h('label', {}, '在什麼情況', r.cond), h('label', {}, '做什麼', r.act))));
  }
  const old = Object.keys(plan).filter(k => /^r\d$/.test(k)).sort().map(k => plan[k].split('｜'));
  (old.length ? old : [[], [], []]).forEach(addRow);
  box.append(plan.name ? h('div', {class: 'sheet'}, h('h3', {}, ic('list'), '我的企劃：' + plan.name), h('div', {}, h('span', {class: 'tag'}, '新規則'), plan.rule || '')) : null,
    list, err, h('div', {class: 'actions'}, h('button', {class: 'btn ghost', onclick: () => addRow()}, '＋ 再加一張'), h('button', {class: 'btn leaf', onclick: submit}, [ic('send'), '完成我的規則卡'])));
  async function submit() {
    const done = rows.filter(r => r.when.value && r.cond.value && r.act.value && r.say.value.trim().length >= 2);
    if (done.length < l.need) { ctx.wrong++; err.textContent = `至少要完整寫好 ${l.need} 張（三個選項都要選，也要寫它在遊戲裡的意思）。`; return; }
    const p = {}; ['base', 'name', 'theme', 'player', 'rule', 'end'].forEach(k => { if (plan[k]) p[k] = plan[k]; });
    done.slice(0, 6).forEach((r, i) => { p['r' + (i + 1)] = [r.when.value, r.cond.value, r.act.value, r.say.value.trim()].join('｜'); });
    try { const j = await api('prog', {method: 'POST', body: {plan: p}}); S.prog = j.prog; } catch (e) { err.textContent = e.message; return; }
    finish(ctx, {rules: done.length});
  }
};

RUN.map = (ctx, box) => {
  const {l} = ctx; let i = 0;
  const qd = h('div', {class: 'qbox'}); let why = h('div');
  const A = {};
  const ui = h('div', {class: 'ui'},
    h('div', {class: 'bar'}, 'Scratch 工作台'),
    A.tools = h('div', {class: 'tools'}, A.flag = h('span', {'data-k': 'flag', html: FLAG_SVG}), A.stop = h('span', {'data-k': 'stop', html: STOP_SVG})),
    A.cats = h('div', {class: 'cats', 'data-k': 'cats'}, ['#4c97ff', '#9966ff', '#cf63cf', '#ffbf00', '#ffab19', '#5cb1d6', '#59c059', '#ff8c1a'].map(c => h('i', {style: 'background:' + c}))),
    A.blocks = h('div', {class: 'blocks', 'data-k': 'blocks'}, [90, 120, 70, 110, 100, 80].map((w, k) => h('i', {style: `width:${w}px;background:${['#4c97ff', '#4c97ff', '#9966ff', '#ffbf00', '#ffab19', '#59c059'][k]}`}))),
    A.code = h('div', {class: 'code', 'data-k': 'code'}, ''),
    A.stage = h('div', {class: 'stg', 'data-k': 'stage'}, ''),
    A.sprites = h('div', {class: 'spr', 'data-k': 'sprites'}, ''));
  ui.addEventListener('click', e => {
    const t = e.target.closest('[data-k]'); if (!t) return;
    const S0 = l.spots[i]; if (!S0) return;
    if (t.dataset.k === S0.k) {
      t.classList.add('hit'); t.textContent = t.textContent || ''; if (!t.querySelector('i') && !['flag', 'stop'].includes(S0.k)) t.textContent = NAMES[S0.k];
      why.replaceWith(why = h('div', {class: 'why'}, '✓ ' + S0.why)); i++;
      if (i < l.spots.length) setTimeout(() => { qd.textContent = `${i + 1}/${l.spots.length}　${l.spots[i].q}`; }, 300);
      else { qd.textContent = '全部找到了！'; setTimeout(() => finish(ctx), 900); }
    } else { ctx.wrong++; face(ctx).mood('worried'); t.classList.add('miss'); setTimeout(() => t.classList.remove('miss'), 400); }
  });
  const NAMES = {stage: '舞台', sprites: '角色區', code: '程式區'};
  qd.textContent = `1/${l.spots.length}　${l.spots[0].q}`;
  box.append(qd, ui, why);
};

RUN.ask = (ctx, box) => {
  const {l, u} = ctx;
  const sheet = h('div', {class: 'sheet'}, h('h3', {}, ic('list'), '需求單'));
  const talk = h('div');
  const asked = new Set();
  const sign = h('button', {class: 'btn leaf', disabled: true, onclick: () => finish(ctx, {asked: [...asked]})}, [ic('sign'), '需求問清楚了，簽約！']);
  const qs = l.qs.map((Q, k) => h('button', {class: 'qbtn', onclick: e => ask(k, e.currentTarget)}, Q.q));
  box.append(say('boss', l.boss, {size: 'sm'}), h('div', {class: 'askwrap', style: 'margin-top:12px'}, h('div', {}, h('h3', {style: 'margin:0 0 8px'}, '你想問什麼？'), h('div', {class: 'qs'}, qs), talk), h('div', {}, sheet, h('div', {class: 'actions'}, sign))));
  function ask(k, b) {
    const Q = l.qs[k]; if (asked.has(k)) return;
    asked.add(k); b.classList.add('asked');
    talk.innerHTML = ''; talk.append(h('div', {style: 'margin-top:10px'}, say(u.who, Q.a, {size: 'sm'})));
    if (Q.bad) { ctx.wrong++; face(ctx).mood('worried'); talk.append(h('div', {style: 'margin-top:8px'}, say('boss', Q.boss, {size: 'sm'}))); return; }
    sheet.append(h('div', {class: 'row'}, h('span', {class: 'tag'}, Q.tag), Q.a));
    const need = l.qs.filter(x => x.must).length, got = l.qs.filter((x, j) => x.must && asked.has(j)).length;
    sign.disabled = got < need; sign.textContent = got < need ? `還有 ${need - got} 件重要的事沒問` : '需求問清楚了，簽約！';
  }
  sign.textContent = `還有 ${l.qs.filter(x => x.must).length} 件重要的事沒問`;
};

RUN.plan = (ctx, box) => {
  const {l} = ctx, old = S.prog.plan || {}, inp = {};
  const err = h('div', {class: 'err'});
  box.append(h('div', {class: 'plan'}, l.fields.map(f => {
    const el = f.opts ? h('select', {}, f.opts.map(o => h('option', {value: o}, o))) : h('input', {placeholder: f.ph, maxlength: 60});
    if (old[f.k]) el.value = old[f.k]; inp[f.k] = el;
    return h('label', {}, f.t, el);
  })), err, h('div', {class: 'actions'}, h('button', {class: 'btn leaf', onclick: submit}, [ic('send'), '交出企劃單'])));
  async function submit() {
    const plan = {}; for (const f of l.fields) plan[f.k] = inp[f.k].value.trim();
    Object.keys(S.prog.plan || {}).filter(k => /^r\d$/.test(k)).forEach(k => { plan[k] = S.prog.plan[k]; });
    const miss = l.fields.filter(f => !f.opts && plan[f.k].length < 2);
    if (miss.length) { ctx.wrong++; face(ctx).mood('think'); err.textContent = `「${miss[0].t}」還沒寫喔！`; inp[miss[0].k].focus(); return; }
    try { const r = await api('prog', {method: 'POST', body: {plan}}); S.prog = r.prog; } catch (e) { err.textContent = e.message; return; }
    finish(ctx, {plan: plan.name});
  }
};

/* ================= 工作台：左引導＋右 Scratch ================= */
// 問題回報：載入失敗、等太久、網頁錯誤，送到伺服器紀錄
function clog(kind, data) {
  try {
    const me = S && S.me ? {cls: S.me.cls, seat: S.me.seat} : {};
    const lv = BENCH && BENCH.ctx ? BENCH.ctx.l.id : '';
    navigator.sendBeacon('/api/s?a=clog', new Blob([JSON.stringify({kind, ...me, lv, data, ua: navigator.userAgent.slice(0, 120), mem: navigator.deviceMemory || '', net: (navigator.connection || {}).effectiveType || '', t: Date.now()})], {type: 'text/plain'}));
  } catch (e) { }
}
addEventListener('error', e => clog('jserr', String(e.message || '').slice(0, 300) + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno));
addEventListener('unhandledrejection', e => clog('reject', String(e.reason && (e.reason.message || e.reason)).slice(0, 300)));
let BENCH = null;
async function bench(ctx) {
  const {u, l} = ctx;
  const app = setScreen('inbench');
  const savedEl = h('span', {class: 'saved'});
  const side = h('div', {class: 'side'}), wrap = h('div', {class: 'edwrap'}), load = h('div', {class: 'edload'}, h('div', {class: 'spin'}), h('div', {}, '工作台準備中…第一次會慢一點'));
  wrap.append(load);
  app.append(h('div', {class: 'bench'},
    h('div', {class: 'lvtop'}, h('button', {class: 'btn ghost small', onclick: leave}, '← 存檔回大廳'), h('span', {class: 'title'}, `${lvNo(u, l)} ${l.title}｜${u.projectName}`), sixStrip(l.step), savedEl, h('span', {class: 'chip'}, '★ ' + totalStars())),
    h('div', {class: 'benchin'}, side, wrap)));
  // 加分挑戰每一題各存一份（第一次進來時從主線作品複製）
  const unit = l.type === 'debug' ? null : l.bonus ? l.id : u.id;
  BENCH = {ctx, unit, dirty: false, savedEl, timer: null, ready: false};
  const t0 = performance.now(); let tMount = 0; const myB = BENCH;
  side.append(say(l.who, l.ask, {size: 'sm', ctx}));
  const body = h('div'); side.append(body);
  const host = document.getElementById('scratchHost'); if (host) host.style.display = '';
  const dog = setTimeout(() => { clog('slow', {stage: tMount ? 'project' : 'editor', s: Math.round((performance.now() - t0) / 1000)}); if (load.isConnected && !load.querySelector('.loaderr')) load.append(h('div', {class: 'loaderr'}, h('div', {}, '等太久了嗎？網路可能比較慢。'), h('button', {class: 'btn small', onclick: () => location.reload()}, [ic('replay'), '重新載入']))); }, 30000);
  try { await E.mount(wrap); }
  catch (e) {
    clog('mountfail', e.message); clearTimeout(dog); myB.unit = null; if (BENCH !== myB) return;
    load.innerHTML = ''; load.append(h('div', {class: 'loaderr'}, h('b', {}, 'Scratch 編輯器沒有打開'), h('div', {}, e.message), h('div', {}, '作品都還在，請按「重新載入」再試一次。'),
      h('div', {class: 'actions', style: 'justify-content:center'}, h('button', {class: 'btn', onclick: () => location.reload()}, [ic('replay'), '重新載入']), h('button', {class: 'btn ghost', onclick: () => { stopBench(); showMap(); }}, '回大廳'))));
    return;
  }
  if (BENCH !== myB) { clearTimeout(dog); return; } // 學生已經離開這一關了
  tMount = performance.now();
  document.getElementById('scratchHost').style.display = '';
  try { await loadProject(ctx); }
  catch (e) {
    clog('loadfail', {msg: e.message, s: Math.round((performance.now() - t0) / 1000)});
    // 載入失敗：停止存檔，避免把錯的內容存回去
    myB.unit = null; clearTimeout(dog); if (BENCH !== myB) return;
    load.innerHTML = ''; load.append(h('div', {class: 'loaderr'}, h('b', {}, '作品沒有載入成功'), h('div', {}, e.message), h('div', {}, '你的作品還在伺服器上，沒有被改到。請按下面的按鈕重新載入。'),
      h('div', {class: 'actions', style: 'justify-content:center'}, h('button', {class: 'btn', onclick: () => location.reload()}, [ic('replay'), '重新載入']), h('button', {class: 'btn ghost', onclick: () => { stopBench(); showMap(); }}, '回大廳')),
      e.canFresh ? h('div', {class: 'k'}, '重新載入好幾次都不行的話，可以請老師確認後按：', h('br'), h('button', {class: 'btn ghost small', onclick: () => { if (!confirm('要從老師準備的起始作品重新開始嗎？\n舊的作品會留在備份裡，老師可以幫你找回來。')) return; sessionStorage.setItem('sq-fresh-' + ctx.u.id, '1'); location.reload(); }}, '從起始作品重新開始')) : null));
    return;
  }
  clearTimeout(dog); if (BENCH !== myB) return; // 載入期間學生離開了：什麼都不做，也不存
  load.remove(); BENCH.ready = true;
  const tot = (performance.now() - t0) / 1000; if (tot > 15) clog('slowok', {mount: Math.round((tMount - t0) / 1000), total: Math.round(tot)});
  if (!E.editor.vm.__sqHook) { E.editor.vm.__sqHook = 1; E.editor.vm.on('PROJECT_CHANGED', () => { if (BENCH) BENCH.dirty = true; }); }
  setTimeout(() => { if (BENCH) BENCH.dirty = false; }, 800);
  clearInterval(BENCH.timer); BENCH.timer = setInterval(() => autosave(false), 60000);
  PANEL[l.type](ctx, body);
}
async function leave() { await autosave(true); stopBench(); showMap(); }
function stopBench() { if (BENCH) clearInterval(BENCH.timer); BENCH = null; }
async function autosave(force, final = false, title = '') {
  // 作品還沒載好之前絕對不存（不然會把上一關或空白的內容存進去）
  const B = BENCH;
  if (!B || !B.unit || !B.ready || !E.editor.vm) return null;
  if (!force && !B.dirty) return null;
  const unit = B.unit;
  try {
    B.savedEl.textContent = '存檔中…';
    const blob = await E.saveBlob();
    const b64 = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
    const meta = {final, title, base: B.ctx.fromOwn ? 'own' : 'start'};
    let j;
    if (b64.length <= 3_000_000) j = await api('work', {method: 'POST', query: '&unit=' + unit, body: {sb3: b64, ...meta}});
    else {
      // 大作品分段傳（每段 3MB 以內）
      const CH = 3_000_000, n = Math.ceil(b64.length / CH), up = Math.random().toString(36).slice(2, 12);
      if (n > 12) throw new Error('作品超過 30MB 了，請刪掉一些很大的聲音或圖片');
      for (let i = 0; i < n; i++) {
        B.savedEl.textContent = `存檔中…${i + 1}/${n}`;
        j = await api('work', {method: 'POST', query: '&unit=' + unit, body: {up, n, i, chunk: b64.slice(i * CH, (i + 1) * CH), done: i === n - 1, ...meta}});
      }
    }
    B.ctx.fromOwn = true;
    S.prog.works[unit] = j.work; B.dirty = false; B.savedEl.textContent = '✓ 已存檔 ' + new Date().toLocaleTimeString('zh-TW', {hour: '2-digit', minute: '2-digit'});
    return j.work;
  } catch (e) { clog('savefail', {unit, msg: e.message}); B.savedEl.textContent = '沒存到！'; toast('存檔失敗：' + e.message); return null; }
}
window.addEventListener('beforeunload', () => { if (BENCH && BENCH.dirty) autosave(true); });

function bugVariant(l) {
  const k = 'sq-bug-' + (S.me && S.me.cls) + '-' + (S.me && S.me.seat) + '-' + l.id;
  let v = localStorage.getItem(k); const keys = Object.keys(l.bugs);
  if (!keys.includes(v)) { v = keys[Math.random() * keys.length | 0]; localStorage.setItem(k, v); }
  return v;
}
// 分段下載作品（大作品會分成好幾段）
async function fetchParts(url, opt) {
  const r0 = await fetch(url + '&part=0', opt); if (!r0.ok) return {ok: false, status: r0.status};
  const n = Number(r0.headers.get('x-parts')) || 1, parts = [await r0.blob()];
  for (let i = 1; i < n; i++) { const r = await fetch(url + '&part=' + i, opt); if (!r.ok) return {ok: false, status: r.status}; parts.push(await r.blob()); }
  return {ok: true, status: 200, blob: new Blob(parts)};
}
// 讀自己的作品：連線不穩時重試，真的讀不到就丟錯（絕對不能換成起始作品再存回去，會蓋掉學生的作品）
async function ownWork(unit, v) {
  if (!S.prog.works[unit]) return null;
  let last = null;
  for (let k = 0; k < 4; k++) {
    try {
      const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 60000);
      const r = await fetchParts('/api/s?a=work&unit=' + unit + (v ? '&v=' + v : ''), {headers: {Authorization: 'Bearer ' + S.tok}, cache: 'no-store', signal: ac.signal});
      clearTimeout(tm);
      if (r.status === 404) return null;
      if (r.ok) { const b = r.blob; if (b.size > 100) return b; }
      last = new Error('伺服器回應 ' + r.status);
    } catch (e) { last = e; }
    await new Promise(r => setTimeout(r, 1200 * (k + 1)));
  }
  throw new Error('讀不到你的作品（' + (last && last.message || '連線問題') + '）');
}
function startFile(ctx) {
  const {u, l} = ctx;
  if (u.id === 'u4') { const src = u4Base(); return src ? src + '_done' : 'u4_blank'; }
  return l.start || u.project;
}
const baseKey = () => 'sq-u4base-' + S.me.cls + '-' + S.me.seat;
function u4Base() { const b = (S.prog.plan || {}).base || ''; return b.includes('Bug') ? 'u1' : b.includes('接水果') ? 'u2' : b.includes('迷宮') ? 'u3' : null; }
async function loadProject(ctx) {
  if (ctx.u.id === 'u4') E.loadBaseline(baseKey());
  const {u, l} = ctx;
  if (l.type === 'debug') {
    if (!ctx.bugs) { const v = bugVariant(l), ks = Object.keys(l.bugs), k0 = ks.indexOf(v); ctx.bugs = ks.slice(k0).concat(ks.slice(0, k0)).slice(0, l.need || 1); ctx.bi = 0; }
    ctx.bug = ctx.bugs[ctx.bi]; return E.loadFromUrl(`/projects/${l.bugs[ctx.bug].start}.sb3`);
  }
  if (l.bonus) {
    const mineB = await ownWork(l.id);
    if (mineB) { ctx.fromOwn = true; return E.loadFromBlob(mineB); }
    const base = await ownWork(u.id);
    if (base) { ctx.fromOwn = true; await E.loadFromBlob(base); BENCH.dirty = true; return; }
  }
  // 學生選了「從起始作品重新開始」：舊作品伺服器會先備份
  const freshKey = 'sq-fresh-' + u.id;
  if (sessionStorage.getItem(freshKey)) { sessionStorage.removeItem(freshKey); ctx.fromOwn = false; BENCH.dirty = true; return E.loadFromUrl(`/projects/${startFile(ctx)}.sb3`); }
  let mine = null, firstErr = null;
  try { mine = await ownWork(u.id); } catch (e) { firstErr = e; }
  if (mine) { try { ctx.fromOwn = true; await E.loadFromBlob(mine); if (E.editor.lastRepair) { clog('repaired', {err: E.editor.lastRepair, size: mine.size}); BENCH && (BENCH.dirty = true); } return; } catch (e) { clog('openfail', {err: E.errText(e), size: mine.size}); firstErr = new Error('作品檔案打不開（' + E.errText(e) + '）'); } }
  if (firstErr) {
    // 原本的檔案讀不到或打不開：自動找最近的備份
    const hist = ((S.prog.works[u.id] || {}).hist || []).slice().reverse();
    for (const v of hist) {
      try { const b = await ownWork(u.id, v); if (b) { await E.loadFromBlob(b); ctx.fromOwn = true; BENCH.dirty = true; toast('原本的檔案打不開，已經幫你找回 ' + new Date(v).toLocaleTimeString('zh-TW', {hour: '2-digit', minute: '2-digit'}) + ' 的備份'); return; } } catch (e) { }
    }
    firstErr.canFresh = true; throw firstErr;
  }
  // 第四單元：從自己做過的遊戲改
  if (u.id === 'u4') {
    const src = u4Base();
    const prev = src && await ownWork(src);
    if (prev) { ctx.fromOwn = true; await E.loadFromBlob(prev); } else await E.loadFromUrl(`/projects/${startFile(ctx)}.sb3`);
    E.setBaseline(baseKey()); return;
  }
  return E.loadFromUrl(`/projects/${startFile(ctx)}.sb3`);
}
async function resetToStart(ctx) {
  if (!confirm('要換成老師準備的起始作品嗎？\n你現在的作品會被蓋掉。')) return;
  const B = BENCH; if (B) B.ready = false;
  try { await E.loadFromUrl(`/projects/${startFile(ctx)}.sb3`); } finally { if (B) B.ready = true; }
  if (ctx.u.id === 'u4') E.setBaseline(baseKey()); if (B) B.dirty = true; toast('已換成起始作品（舊的作品老師那邊有備份）');
}

// 第二層提示：從步驟文字裡抓出「積木名稱」，排成積木
const BLK_RE = /^(當|重複|如果|等待|停止|變數|定位|x |y |說出|造型換成|背景換成|下一個背景|尺寸|碰到|廣播|播放|隨機取數|滑行|隱藏|顯示|計時器|詢問|圖像效果|音量)|^[^「」]{1,8}\s[<>=]\s[^「」]{1,8}$/;
function stepBlocks(s) { if (s.blocks) return s.blocks; return [...s.t.matchAll(/「([^「」]+)」/g)].map(m => m[1]).filter(t => BLK_RE.test(t)); }
// 引導步驟：一次專心做一步
function stepsBox(ctx, steps) {
  let cur = 0, stuckT = null;
  const box = h('div', {class: 'steps'});
  function draw() {
    box.innerHTML = '';
    // 同一步卡太久（1 分鐘），自動告訴他積木在哪個分類（不扣星星）
    clearTimeout(stuckT);
    const bl0 = steps[cur] ? stepBlocks(steps[cur]) : [];
    if (bl0.length) stuckT = setTimeout(() => {
      const curEl = box.querySelector('.step.cur .tx'); if (!box.isConnected || !curEl || curEl.querySelector('.where')) return;
      curEl.append(whereBox(bl0)); face(ctx).mood('think'); clog('stuck', {step: cur});
    }, 60000);
    steps.forEach((s, i) => {
      const hintEl = h('span');
      const el = h('div', {class: 'step' + (i === cur ? ' cur' : i < cur ? ' past' : '')}, h('span', {class: 'i'}, i < cur ? '✓' : i + 1),
        h('span', {class: 'tx'}, s.t, hintEl,
          i === cur ? h('span', {class: 'stepnav'},
            s.hint ? h('button', {class: 'btn ghost small', onclick: ev => { const k = ctx.l.id + ':' + i; face(ctx).mood('think'); if (!ctx.hinted.has(k)) { ctx.hinted.add(k); ctx.hints++; }
              const bl = stepBlocks(s); const hb = h('span', {class: 'h'}, ic('hint'), s.hint);
              hintEl.replaceWith(hb); ev.currentTarget.remove();
              if (bl.length) hb.after(h('button', {class: 'btn ghost small seeblk', onclick: e2 => { const k2 = k + ':b'; if (!ctx.hinted.has(k2)) { ctx.hinted.add(k2); ctx.hints++; } const tx = e2.currentTarget.closest('.tx'); e2.currentTarget.remove(); if (!tx.querySelector('.where')) tx.append(whereBox(bl)); }}, [ic('puzzle'), '還是不會？看積木']));
            }}, [ic('hint'), '提示']) : null,
            i < steps.length - 1 ? h('button', {class: 'btn small', onclick: () => { cur++; draw(); }}, '做好了，下一步') : null) : null));
      el.onclick = e => { if (e.target.closest('button')) return; if (i !== cur) { cur = i; draw(); } };
      box.append(el);
    });
  }
  draw(); return box;
}

function checkList(items, S0) {
  return h('div', {class: 'checks'}, items.map(it => {
    let ok = false, bad = null; try { ok = !!it.ok(S0); } catch (e) { ok = false; } try { bad = it.bad ? it.bad(S0) : null; } catch (e) { bad = null; }
    return h('div', {class: 'ck ' + (S0 ? (ok ? 'ok' : 'no') : '')}, mark(S0 ? (ok ? 'ok' : 'no') : ''), h('span', {}, it.t, S0 && !ok ? h('span', {class: 'fix'}, bad || it.hint) : null));
  }));
}
// 沒過關時，列出作品現在的樣子，方便學生和老師對照
function nowBox(S0) {
  let I; try { I = S0.info(); } catch (e) { return null; }
  return h('details', {class: 'nowbox'}, h('summary', {}, '看看我的作品現在有什麼'),
    h('div', {}, '角色：', I.sprites.map(x => h('span', {class: 'tag'}, `${x.name}（${x.scripts} 串程式）`))),
    h('div', {}, '變數（適用於所有角色）：', I.gvars.length ? I.gvars.join('、') : '沒有'),
    I.sprites.some(x => x.vars.length) ? h('div', {}, '變數（僅適用當前角色）：', I.sprites.filter(x => x.vars.length).map(x => `${x.name}：${x.vars.join('、')}`).join('；')) : null,
    I.stageScripts ? h('div', {}, `舞台上有 ${I.stageScripts} 串程式（這一關的程式要放在角色上，不是舞台）`) : null);
}
const allOk = (items, S0) => items.every(it => { try { return !!it.ok(S0); } catch (e) { return false; } });

async function runTrial(ctx, trial, out) {
  out.innerHTML = ''; out.append(h('div', {class: 'ck'}, '試跑中……請等 ' + Math.ceil(trial.ms / 1000) + ' 秒，先不要動滑鼠和鍵盤。'));
  const T = await E.trial(trial);
  let ok = false; try { ok = trial.ok(T); } catch (e) { ok = false; }
  const hint = typeof trial.hint === 'function' ? trial.hint(T) : trial.hint;
  out.innerHTML = ''; out.append(h('div', {class: 'ck ' + (ok ? 'ok' : 'no')}, mark(ok ? 'ok' : 'no'), h('span', {}, trial.t, !ok ? h('span', {class: 'fix'}, hint) : null)));
  return ok;
}

const PANEL = {};
PANEL.code = (ctx, body) => {
  const {l} = ctx;
  const ckBox = h('div', {}, checkList(l.items, null)), trialBox = h('div', {style: 'margin-top:6px'});
  const btn = h('button', {class: 'btn leaf', onclick: check}, [ic('check'), '檢查作品']);
  const cards = (l.cards || []).map(i => ruleCardView(ruleCardsOf(ctx.u)[i], i));
  put(body, cards.length ? [h('h3', {}, ic('list'), '這一關要做的規則卡'), cards] : null, l.intro ? h('div', {class: 'intro'}, ic('book'), l.intro) : null,
    h('h3', {}, ic('steps'), '步驟'), stepsBox(ctx, l.steps),
    h('h3', {}, ic('list'), '驗收清單'), ckBox, trialBox,
    h('div', {class: 'actions'}, btn, h('button', {class: 'btn ghost small', onclick: () => resetToStart(ctx)}, '↺ 用起始作品')),
    h('div', {class: 'note'}, ctx.fromOwn ? '目前載入的是你自己的作品（會自動存檔）。如果跳關、作品不完整，可以按「用起始作品」。' : '作品每分鐘自動存檔，離開時也會存。'));
  async function check() {
    btn.disabled = true;
    const S0 = E.scan(); ckBox.innerHTML = ''; ckBox.append(checkList(l.items, S0)); trialBox.innerHTML = '';
    let ok = allOk(l.items, S0);
    if (ok && l.trial) ok = await runTrial(ctx, l.trial, trialBox);
    btn.disabled = false;
    if (!ok) { ctx.wrong++; face(ctx).mood('worried', 2500); toast('還差一點！看看清單上打叉的地方'); trialBox.append(nowBox(S0)); return; }
    await autosave(true); stopBench(); finish(ctx);
  }
};

PANEL.assets = (ctx, body) => PANEL.code(ctx, body);

PANEL.debug = (ctx, body) => {
  const {l} = ctx, B0 = l.bugs[ctx.bug];
  let shown = 0;
  const hintBox = h('div', {class: 'steps'});
  const more = h('button', {class: 'btn ghost small', onclick: () => { if (shown >= B0.steps.length) return; ctx.hints++; shown++; face(ctx).mood('think'); draw(); }}, [ic('hint'), '給我一個提示']);
  const res = h('div');
  function draw() { hintBox.innerHTML = ''; B0.steps.slice(0, shown).forEach((s, i) => hintBox.append(h('div', {class: 'step cur'}, h('span', {class: 'i'}, i + 1), h('span', {class: 'tx'}, s)))); more.disabled = shown >= B0.steps.length; }
  const btn = h('button', {class: 'btn leaf', onclick: check}, [ic('check'), '修好了，檢查看看']);
  const bugFace = av('bug', 'sm');
  const nBug = (ctx.bugs || [ctx.bug]).length, bi = ctx.bi || 0;
  put(body, nBug > 1 ? h('div', {class: 'prog'}, ctx.bugs.map((_, k) => h('i', {class: k < bi ? 'ok' : k === bi ? 'on' : ''})), h('span', {class: 'k'}, ` 第 ${bi + 1} / ${nBug} 份壞掉的作品`)) : null,
    h('div', {class: 'bug'}, bugFace, h('div', {}, h('b', {}, '客人回報的問題：'), h('div', {}, B0.sym))),
    h('div', {class: 'intro'}, '先按綠旗玩玩看，找出問題在哪裡。自己找到最厲害；真的找不到再看提示。'),
    h('h3', {}, ic('search'), '提示'), hintBox, h('div', {class: 'actions'}, more), h('h3', {}, ic('list'), '驗收'), res, h('div', {class: 'actions'}, btn));
  draw();
  function check() {
    const S0 = E.scan(); let ok = false; try { ok = B0.fixed(S0); } catch (e) { }
    res.innerHTML = ''; res.append(h('div', {class: 'ck ' + (ok ? 'ok' : 'no')}, mark(ok ? 'ok' : 'no'), h('span', {}, ok ? '問題修好了！原因是：' + B0.why : '問題好像還在。再按綠旗玩一次，對照客人說的問題。')));
    if (!ok) { ctx.wrong++; face(ctx).mood('worried'); return; }
    bugFace.mood('defeated', 0); btn.disabled = true;
    if (bi + 1 < nBug) {
      btn.remove();
      res.append(h('div', {class: 'actions'}, h('button', {class: 'btn', onclick: async () => {
        ctx.bi = bi + 1; body.innerHTML = ''; body.append(h('div', {class: 'ck'}, '載入下一份作品中…'));
        if (BENCH) BENCH.ready = false; try { await loadProject(ctx); } catch (e) { toast('作品載入失敗：' + e.message); } if (BENCH) BENCH.ready = true;
        body.innerHTML = ''; PANEL.debug(ctx, body);
      }}, '修好一份了！下一份 →')));
      return;
    }
    stopBench(); setTimeout(() => finish(ctx, {bug: ctx.bugs ? ctx.bugs.join(',') : ctx.bug}), 1400);
  }
};

PANEL.power = (ctx, body) => {
  const {l} = ctx; let openK = null, S0 = null;
  const list = h('div', {class: 'mods'});
  const btn = h('button', {class: 'btn leaf', onclick: check}, [ic('check'), '檢查強化模組']);
  function draw() {
    list.innerHTML = '';
    l.mods.forEach(m => {
      let ok = false; try { ok = S0 ? m.ok(S0) : false; } catch (e) { }
      const el = h('div', {class: 'mod' + (openK === m.k ? ' open' : '') + (ok ? ' ok' : ''), onclick: () => { openK = openK === m.k ? null : m.k; if (openK) { const k = l.id + ':' + m.k; if (!ctx.hinted.has(k)) ctx.hinted.add(k); } draw(); }},
        h('b', {}, ic('mod-' + m.k), m.t, ok ? mark('ok') : null), h('p', {}, m.d),
        openK === m.k ? h('ol', {}, m.steps.map(s => h('li', {}, s))) : h('p', {style: 'color:var(--sky2)'}, '點我看做法 ▾'));
      list.append(el);
    });
  }
  put(body, say('boss', l.boss, {size: 'sm'}), h('h3', {}, ic('puzzle'), '強化模組（挑一個以上）'), list, h('div', {class: 'actions'}, btn, h('button', {class: 'btn ghost small', onclick: () => resetToStart(ctx)}, '↺ 用起始作品')),
    h('div', {class: 'note'}, '起始作品是完成版的接水果，你可以直接在上面加功能。'));
  draw();
  async function check() {
    S0 = E.scan(); draw();
    const got = l.mods.filter(m => { try { return m.ok(S0); } catch (e) { return false; } }).map(m => m.k);
    if (!got.length) { ctx.wrong++; face(ctx).mood('worried', 2500); toast('還沒有偵測到完成的模組，打開模組看看做法'); return; }
    await autosave(true); stopBench(); finish(ctx, {mods: got});
  }
};

PANEL.free = (ctx, body) => {
  const {l} = ctx, plan = S.prog.plan || {};
  const ckBox = h('div', {}, checkList(l.items, null));
  const btn = h('button', {class: 'btn leaf', onclick: check}, [ic('check'), '檢查我的遊戲']);
  const mine = Object.keys(plan).filter(k => /^r\d$/.test(k)).sort().map(k => plan[k].split('｜'));
  put(body, plan.name ? h('div', {class: 'sheet'}, h('h3', {}, ic('list'), '我的企劃：' + plan.name), ['theme', 'player', 'rule', 'end'].map((k, i) => h('div', {}, h('span', {class: 'tag'}, ['主題', '玩家', '新規則', '輸贏'][i]), plan[k] || ''))) : h('div', {class: 'intro'}, '還沒寫企劃，建議先回第一關寫好。'),
    mine.length ? [h('h3', {}, ic('list'), '我的規則卡'), mine.map((r, i) => h('div', {class: 'rcard'}, h('b', {}, `規則卡 ${i + 1}：${r[3] || ''}`), h('div', {class: 'blks'}, r.slice(0, 3).filter(x => x && x !== '不需要條件').map(blockChip))))] : null,
    h('h3', {}, ic('list'), `自動檢查（至少完成 ${l.need} 項）`), ckBox, h('div', {class: 'actions'}, btn, h('button', {class: 'btn ghost small', onclick: () => resetToStart(ctx)}, '↺ 重新開始')));
  async function check() {
    const S0 = E.scan(); ckBox.innerHTML = ''; ckBox.append(checkList(l.items, S0));
    const n = l.items.filter(it => { try { return it.ok(S0); } catch (e) { return false; } }).length;
    if (n < l.need) { ctx.wrong++; face(ctx).mood('worried', 2500); toast(`目前完成 ${n} 項，再做 ${l.need - n} 項就能過關`); return; }
    const mustMiss = l.items.find(it => { try { return it.must && !it.ok(S0); } catch (e) { return it.must; } });
    if (mustMiss) { ctx.wrong++; face(ctx).mood('worried', 2500); toast(`「${mustMiss.t}」一定要完成`); return; }
    await autosave(true); stopBench(); finish(ctx, {done: n});
  }
};

function selfBox(list) { const box = h('div', {class: 'selfck'}, list.map(t => h('label', {}, h('input', {type: 'checkbox'}), h('span', {}, t)))); box.allChecked = () => [...box.querySelectorAll('input')].every(x => x.checked); return box; }
PANEL.test = (ctx, body) => {
  const {l} = ctx, sb = selfBox(l.self), ckBox = h('div', {}, checkList(l.items, null));
  put(body, h('h3', {}, ic('play'), '自己試玩，確認後打勾'), sb, h('h3', {}, ic('kaka-ic'), '卡卡幫你檢查'), ckBox, h('div', {class: 'actions'}, h('button', {class: 'btn leaf', onclick: check}, [ic('check'), '試玩完成'])));
  async function check() {
    const S0 = E.scan(); ckBox.innerHTML = ''; ckBox.append(checkList(l.items, S0));
    if (!sb.allChecked()) { toast('每一項都要自己試玩確認，再打勾'); return; }
    if (!allOk(l.items, S0)) { ctx.wrong++; face(ctx).mood('worried', 2500); toast('卡卡發現還有問題，看看打叉的地方'); return; }
    await autosave(true); stopBench(); finish(ctx);
  }
};
PANEL.deliver = (ctx, body) => {
  const {l, u} = ctx, sb = selfBox(l.self);
  const btn = h('button', {class: 'btn', onclick: go}, ic('deliver'), '交貨');
  put(body, h('h3', {}, ic('check'), '交貨前自我檢查'), sb, h('div', {class: 'actions'}, btn), h('div', {class: 'note'}, '交貨後老師就看得到你的作品，你也會拿到一個試玩網址。交貨之後還是可以繼續改，再交一次就會更新。'));
  async function go() {
    if (!sb.allChecked()) { toast('先自己玩一次，每一項都打勾'); return; }
    const S0 = E.scan();
    if (S0.loose() + S0.cnt('event_whenflagclicked') === 0) { toast('作品裡好像沒有程式，確定是你的遊戲嗎？'); return; }
    btn.disabled = true; btn.textContent = '交貨中…';
    const title = u.id === 'u4' ? ((S.prog.plan || {}).name || '我的遊戲') : u.projectName;
    const w = await autosave(true, true, title);
    if (!w) { btn.disabled = false; btn.textContent = '再交一次'; return; }
    stopBench(); finish(ctx, {share: w.share});
  }
};

/* ================= 開始 ================= */
if (S.tok) boot(); else showLogin();

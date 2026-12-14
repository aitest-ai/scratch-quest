import {md5} from './vendor/md5.js';
// 內嵌的真 Scratch 編輯器：載入、存檔、掃描積木、試跑。
const ed = {vm: null, ready: null, host: null, lastRepair: ''};
export const editor = ed;

// 起始作品裡的造型名稱；學生新增或畫過的造型，用來判斷「有沒有換上自己的美術」
const STARTER_NAMES = new Set(['kaka', 'star', 'basket', '蘋果', '香蕉', '葡萄', '炸彈', 'apple', 'bomb', 'ship', 'meteor', 'back_room', 'back_sky', 'back_space', 'back_over', 'Bug怪', '被抓到', '籃子', '太空船', '終點', '空白', '迷宮1', '迷宮2', '恭喜過關']);
// 載入起始作品時記下每個造型原本的編號；之後編號變了，代表學生改畫過
let seenIds = {}; try { seenIds = JSON.parse(localStorage.getItem('sq-art') || '{}'); } catch (e) { seenIds = {}; }
function rememberStarter() {
  ed.vm.runtime.targets.filter(t => t.isOriginal).forEach(t => t.getCostumes().forEach(c => { (seenIds[c.name] = seenIds[c.name] || []); if (!seenIds[c.name].includes(c.assetId)) seenIds[c.name].push(c.assetId); }));
  try { localStorage.setItem('sq-art', JSON.stringify(seenIds)); } catch (e) { }
}

function loadScript(src) {
  // 網路不穩時重試 3 次（每次換一個網址參數，避免拿到壞掉的快取）
  const once = k => new Promise((res, rej) => {
    if (window.GUI) return res();
    const s = document.createElement('script'); s.src = src + (k ? '?r=' + k : ''); s.onload = res; s.onerror = () => { s.remove(); rej(new Error('編輯器下載失敗')); };
    document.head.append(s);
  });
  return (async () => { let e; for (let k = 0; k < 3; k++) { try { return await once(k); } catch (x) { e = x; await new Promise(r => setTimeout(r, 1500 * (k + 1))); } } throw new Error('Scratch 編輯器下載失敗（網路不穩），請重新整理網頁'); })();
}
export function preload() { loadScript('/editor/scratch-gui-standalone.js').catch(() => { }); }

// 編輯器只建立一次，之後搬到要用的位置
export function mount(slot) {
  if (!ed.host) { ed.host = document.createElement('div'); ed.host.id = 'scratchHost'; }
  slot.append(ed.host);
  if (ed.ready) return ed.ready;
  ed.ready = loadScript('/editor/scratch-gui-standalone.js').then(() => new Promise(resolve => {
    GUI.setAppElement(ed.host);
    const state = new GUI.EditorState({locale: 'zh-tw'});
    const root = GUI.createStandaloneRoot(state, ed.host);
    root.render({menuBarHidden: true, canSave: false, canEditTitle: false, backpackVisible: false, onVmInit: vm => { ed.vm = vm; window.__vm = vm; }});
    state.store.dispatch(GUI.setProjectId(String(GUI.defaultProjectId)));
    const t = setInterval(() => { if (ed.vm && ed.vm.editingTarget) { clearInterval(t); setTimeout(resolve, 300); } }, 200);
  })).catch(e => { ed.ready = null; throw e; });
  return ed.ready;
}

export async function loadFromUrl(url) {
  let buf = null;
  for (let k = 0; k < 3 && !buf; k++) { try { const r = await fetch(url, {cache: 'no-store'}); if (r.ok) buf = await r.arrayBuffer(); } catch (e) { } if (!buf) await new Promise(r => setTimeout(r, 1500)); }
  if (!buf) throw new Error('起始作品下載失敗（網路不穩）');
  ed.vm.stopAll();
  await ed.vm.loadProject(buf);
  if (url.startsWith('/projects/')) rememberStarter();
  // 第一個角色當作編輯中的角色，學生比較不會迷路
  const sp = ed.vm.runtime.targets.find(t => !t.isStage && t.isOriginal);
  if (sp) ed.vm.setEditingTarget(sp.id);
}
// 舊版起始作品的圖片中心點算錯（背景會偏到右下）：載入前直接修正作品檔
const OUR_ART = {"4324831602d3d57a469d6c8fee4b0510": [36.0, 31.0], "58eb050d3b087318beb164c5ea734bd0": [19.5, 27.0], "21ca24b7dd94a28af01e5f10e9a642c5": [23.5, 23.0], "c70b3db130e20cb5358df4b1d7e0d125": [22.5, 26.0], "9dcadb08fa9ad7f4329854d08e1a4dec": [27.5, 35.0], "1eefd10a042a51f56a3540a34d9acde4": [22.75, 27.0], "9bededa751694aa9399e0d2778e3bb8f": [23.25, 25.0], "982dff5547793526c2e2775bbebb0cdb": [25.25, 35.0], "efd34b0bb93097b1fbe078f71706a51f": [30.25, 32.0], "82ab78d61cb0287e6bd59160c6688380": [240.0, 180.0], "cd9994b15a92104688e258e91d0b387c": [240.0, 180.0], "39b9dea705528e898981e68b6f6e343b": [33.75, 36.0], "27f376acd58c6c5a3c89edf6b8df8736": [34.5, 46.0], "f1ad7cc067844a78d01263219e26b8b7": [240.0, 180.0], "2dc0185593d7ecf0e5938dd6f9914700": [240.0, 180.0], "3f97cc334ce553e0a664c5797be34fae": [240.0, 180.0], "45e8ccb2429d8091d990f19cc242cf04": [240.0, 180.0], "40a01465b080b3af0c78d2145a382416": [240.0, 180.0]};
let zipLib = null;
const loadZip = () => zipLib || (zipLib = new Promise((ok, no) => { if (window.JSZip) return ok(window.JSZip); const sc = document.createElement('script'); sc.src = '/js/vendor/jszip.min.js'; sc.onload = () => ok(window.JSZip); sc.onerror = no; document.head.append(sc); }));
export async function fixCenters(buf) {
  const JSZip = await loadZip(), zip = await JSZip.loadAsync(buf), f = zip.file('project.json'); if (!f) return buf;
  const j = JSON.parse(await f.async('string')); let n = 0;
  j.targets.forEach(t => (t.costumes || []).forEach(c => { const w = OUR_ART[c.assetId]; if (w && c.bitmapResolution === 2 && Math.abs(c.rotationCenterX - w[0]) < 0.6 && Math.abs(c.rotationCenterY - w[1]) < 0.6) { c.rotationCenterX = w[0] * 2; c.rotationCenterY = w[1] * 2; n++; } }));
  if (!n) return buf;
  zip.file('project.json', JSON.stringify(j));
  return zip.generateAsync({type: 'arraybuffer'});
}
// Scratch 載入失敗時丟出來的常常不是 Error，要轉成看得懂的文字
export const errText = e => { if (!e) return '不明原因'; if (e.message) return e.message; try { return JSON.stringify(e).slice(0, 500); } catch (x) { return String(e); } };
// 修補常見的壞資料（數字變成 NaN、變數值不是數字或文字、積木資料缺漏……）
const BLANK_SVG = '<svg version="1.1" xmlns="http://www.w3.org/2000/svg" width="2" height="2" viewBox="0 0 2 2"></svg>', BLANK_ID = md5(new TextEncoder().encode(BLANK_SVG));
async function repair(raw) { return (await sanitize(raw, true)).buf; }
// 檢查並修補作品檔；changed 表示有修改到東西
export async function sanitize(raw, force = false) {
  const before = { s: null };
  const JSZip = await loadZip(), zip = await JSZip.loadAsync(raw), pj = zip.file('project.json'); if (!pj) throw new Error('作品檔裡沒有 project.json');
  const txt = await pj.async('string'); before.s = txt;
  const j = JSON.parse(txt), num = (v, d = 0) => (typeof v === 'number' && isFinite(v)) ? v : (isFinite(Number(v)) && v !== '' && v !== null ? Number(v) : d);
  const okVal = v => (typeof v === 'number' && isFinite(v)) || typeof v === 'string' || typeof v === 'boolean' ? v : (v == null ? 0 : String(v));
  j.meta = j.meta || {semver: '3.0.0', vm: '0.2.0', agent: ''}; j.meta.semver = j.meta.semver || '3.0.0';
  j.extensions = Array.isArray(j.extensions) ? j.extensions : []; j.monitors = Array.isArray(j.monitors) ? j.monitors.filter(m => m && typeof m === 'object') : [];
  j.monitors.forEach(m => { if ('value' in m) m.value = Array.isArray(m.value) ? m.value.map(okVal) : okVal(m.value); ['x', 'y', 'width', 'height', 'sliderMin', 'sliderMax'].forEach(k => { if (k in m) m[k] = num(m[k]); }); });
  j.targets = (j.targets || []).filter(t => t && typeof t === 'object');
  if (!j.targets.some(t => t.isStage)) j.targets.unshift({isStage: true, name: 'Stage'});
  j.targets.sort((x, y) => (y.isStage ? 1 : 0) - (x.isStage ? 1 : 0));
  j.targets.forEach((t, i) => {
    t.isStage = !!t.isStage; t.name = String(t.name == null ? (t.isStage ? 'Stage' : '角色' + i) : t.name);
    ['variables', 'lists', 'broadcasts', 'blocks', 'comments'].forEach(k => { if (!t[k] || typeof t[k] !== 'object' || Array.isArray(t[k])) t[k] = {}; });
    Object.entries(t.variables).forEach(([k, v]) => { if (!Array.isArray(v)) { delete t.variables[k]; return; } v[0] = String(v[0]); v[1] = okVal(v[1]); });
    Object.entries(t.lists).forEach(([k, v]) => { if (!Array.isArray(v)) { delete t.lists[k]; return; } v[0] = String(v[0]); v[1] = Array.isArray(v[1]) ? v[1].map(okVal) : []; });
    Object.entries(t.broadcasts).forEach(([k, v]) => { t.broadcasts[k] = String(v); });
    Object.entries(t.blocks).forEach(([k, b]) => { if (!b || typeof b !== 'object') delete t.blocks[k]; else if (!Array.isArray(b)) { b.inputs = b.inputs && typeof b.inputs === 'object' ? b.inputs : {}; b.fields = b.fields && typeof b.fields === 'object' ? b.fields : {}; b.topLevel = !!b.topLevel; } });
    t.costumes = (Array.isArray(t.costumes) ? t.costumes : []).filter(c => c && c.assetId && zip.file(c.md5ext || (c.assetId + '.' + c.dataFormat)));
    t.costumes.forEach(c => { c.name = String(c.name || '造型'); c.rotationCenterX = num(c.rotationCenterX); c.rotationCenterY = num(c.rotationCenterY); if (c.bitmapResolution !== undefined) c.bitmapResolution = num(c.bitmapResolution, 1) || 1; });
    if (!t.costumes.length) { t.costumes = [{name: '造型1', assetId: BLANK_ID, md5ext: BLANK_ID + '.svg', dataFormat: 'svg', rotationCenterX: t.isStage ? 240 : 0, rotationCenterY: t.isStage ? 180 : 0}]; zip.file(BLANK_ID + '.svg', BLANK_SVG); }
    t.sounds = (Array.isArray(t.sounds) ? t.sounds : []).filter(c => c && c.assetId && zip.file(c.md5ext || (c.assetId + '.' + c.dataFormat)));
    t.sounds.forEach(c => { c.name = String(c.name || '聲音'); c.rate = num(c.rate, 44100); c.sampleCount = num(c.sampleCount, 0); });
    t.currentCostume = Math.min(Math.max(0, num(t.currentCostume) | 0), t.costumes.length - 1);
    t.volume = num(t.volume, 100); t.layerOrder = num(t.layerOrder, i);
    if (!t.isStage) { t.x = num(t.x); t.y = num(t.y); t.size = num(t.size, 100); t.direction = num(t.direction, 90); t.visible = t.visible !== false; t.draggable = !!t.draggable; if (!['all around', 'left-right', "don't rotate"].includes(t.rotationStyle)) t.rotationStyle = 'all around'; }
    else { t.tempo = num(t.tempo, 60); t.videoTransparency = num(t.videoTransparency, 50); if (!['on', 'off', 'on-flipped'].includes(t.videoState)) t.videoState = 'off'; }
  });
  const out = JSON.stringify(j);
  if (!force && out === JSON.stringify(JSON.parse(before.s))) return {buf: raw, changed: false};
  zip.file('project.json', out);
  return {buf: await zip.generateAsync({type: 'arraybuffer', compression: 'DEFLATE', compressionOptions: {level: 6}}), changed: true};
}
export async function loadFromBlob(blob) {
  ed.vm.stopAll();
  const raw = await blob.arrayBuffer(), head = new Uint8Array(raw.slice(0, 2));
  if (!(head[0] === 0x50 && head[1] === 0x4b)) throw new Error('下載到的不是作品檔（' + new TextDecoder().decode(new Uint8Array(raw.slice(0, 60))).replace(/\s+/g, ' ') + '）');
  let fixed = raw; try { fixed = await fixCenters(raw); } catch (e) { console.warn('fixCenters', e); }
  const tries = [() => fixed, () => raw, () => repair(raw)];
  let first = null;
  for (const t of tries) {
    try { await ed.vm.loadProject(await t()); first = first ? first + '（已自動修復）' : ''; break; }
    catch (e) { if (first === null) first = errText(e); else if (t === tries[2]) throw new Error(first); }
  }
  ed.lastRepair = first || '';
  const sp = ed.vm.runtime.targets.find(t => !t.isStage && t.isOriginal); if (sp) ed.vm.setEditingTarget(sp.id);
}
// 存檔：先縮小大圖，再檢查有沒有 Scratch 會拒絕打開的資料（例如變數變成 NaN），有的話存檔前就先修好
export const saveBlob = async () => {
  let b = await ed.vm.saveProjectSb3();
  try { b = await shrink(b); } catch (e) { console.warn('shrink', e); }
  try { const r = await sanitize(await b.arrayBuffer()); if (r.changed) { ed.lastSanitize = Date.now(); b = new Blob([r.buf]); } } catch (e) { console.warn('sanitize', e); }
  return b;
};
// 存檔前把太大的圖片縮小（舞台最大也只顯示 480×360，再大也看不出差別），讓存檔和載入都快一點

export async function shrink(blob) {
  if (blob.size < 1_500_000) return blob;
  const JSZip = await loadZip(), zip = await JSZip.loadAsync(blob), pj = zip.file('project.json'); if (!pj) return blob;
  const j = JSON.parse(await pj.async('string')), done = new Map(); let changed = 0;
  for (const t of j.targets) for (const c of (t.costumes || [])) {
    if (!['png', 'jpg', 'jpeg'].includes(c.dataFormat)) continue;
    const key = c.md5ext || (c.assetId + '.' + c.dataFormat);
    if (done.has(key)) { const d = done.get(key); if (d) Object.assign(c, {assetId: d.id, md5ext: d.id + '.' + d.fmt, dataFormat: d.fmt, rotationCenterX: c.rotationCenterX * d.s, rotationCenterY: c.rotationCenterY * d.s}); continue; }
    const f = zip.file(key); if (!f) { done.set(key, null); continue; }
    const raw = await f.async('blob'); if (raw.size < 200_000) { done.set(key, null); continue; }
    const img = await createImageBitmap(raw), res = c.bitmapResolution || 1;
    const s = Math.min(1, 480 * res / img.width, 360 * res / img.height);
    const w = Math.max(1, Math.round(img.width * s)), hh = Math.max(1, Math.round(img.height * s));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = hh; const g = cv.getContext('2d'); g.drawImage(img, 0, 0, w, hh);
    const px = g.getImageData(0, 0, w, hh).data; let alpha = false; for (let k = 3; k < px.length; k += 16) if (px[k] < 250) { alpha = true; break; }
    const fmt = alpha ? 'png' : 'jpg';
    const out = await new Promise(r => cv.toBlob(r, alpha ? 'image/png' : 'image/jpeg', 0.85));
    if (!out || out.size >= raw.size * 0.9) { done.set(key, null); continue; }
    const id = md5(new Uint8Array(await out.arrayBuffer())); zip.file(id + '.' + fmt, out); done.set(key, {id, fmt, s}); changed++;
    Object.assign(c, {assetId: id, md5ext: id + '.' + fmt, dataFormat: fmt, rotationCenterX: c.rotationCenterX * s, rotationCenterY: c.rotationCenterY * s});
  }
  if (!changed) return blob;
  // 沒人用的舊圖拿掉
  const used = new Set(); j.targets.forEach(t => (t.costumes || []).concat(t.sounds || []).forEach(c => used.add(c.md5ext || (c.assetId + '.' + c.dataFormat))));
  Object.keys(zip.files).forEach(n => { if (n !== 'project.json' && !used.has(n)) zip.remove(n); });
  zip.file('project.json', JSON.stringify(j));
  return zip.generateAsync({type: 'blob', compression: 'DEFLATE', compressionOptions: {level: 6}});
}
// 記下範本的大小，第四單元用來判斷學生有沒有加新規則
export function setBaseline(key) {
  const proj = JSON.parse(ed.vm.toJSON());
  const b = {hats: 0, names: 0, vars: 0, blocks: 0};
  proj.targets.forEach(t => { const B = Object.values(t.blocks || {}).filter(x => x && x.opcode); b.blocks += B.length; b.hats += B.filter(x => x.topLevel && HATS.has(x.opcode)).length; if (t.isStage) b.vars = Object.keys(t.variables || {}).length; else b.names++; });
  ed.baseline = b; try { localStorage.setItem(key, JSON.stringify(b)); } catch (e) { }
}
export function loadBaseline(key) { try { ed.baseline = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { ed.baseline = null; } }
export const stopAll = () => ed.vm && ed.vm.stopAll();

/* ---------------- 掃描作品 ---------------- */
const HATS = new Set(['event_whenflagclicked', 'event_whenkeypressed', 'event_whenthisspriteclicked', 'event_whenstageclicked', 'event_whenbroadcastreceived', 'event_whenbackdropswitchesto', 'event_whengreaterthan', 'control_start_as_clone', 'procedures_definition', 'event_whentouchingobject']);
const LOOPS = new Set(['control_forever', 'control_repeat', 'control_repeat_until', 'control_while']);
const KEYS = ['right arrow', 'left arrow', 'up arrow', 'down arrow', 'space'];

export function scan() {
  const proj = JSON.parse(ed.vm.toJSON());
  const T = proj.targets.map(t => {
    const B = {};
    Object.keys(t.blocks || {}).forEach(id => { const b = t.blocks[id]; if (b && typeof b === 'object' && !Array.isArray(b) && b.opcode) B[id] = b; });
    const top = id => { let b = B[id], g = 0; while (b && b.parent && B[b.parent] && g++ < 500) { id = b.parent; b = B[id]; } return id; };
    const ops = {}; Object.values(B).forEach(b => { if (!b.shadow) ops[b.opcode] = (ops[b.opcode] || 0) + 1; });
    return {name: t.isStage ? 'Stage' : t.name, isStage: t.isStage, raw: t, B, top, ops,
      vars: Object.values(t.variables || {}).map(v => String(v[0]).trim()), costumes: (t.costumes || []).map(c => ({id: c.assetId, name: c.name}))};
  });
  const sprites = T.filter(t => !t.isStage), stage = T.find(t => t.isStage);
  // 名字比對時忽略空白和全形半形差異；指定的角色找不到、而且只有一個角色時，就看那一個角色
  const nm = x => String(x == null ? '' : x).normalize('NFKC').replace(/\s+/g, '');
  const pick = n => { if (n === undefined || n === '*') return T; const r = T.filter(t => nm(t.name) === nm(n)); if (r.length || n === 'Stage') return r; const sp = T.filter(t => !t.isStage); return sp.length === 1 ? sp : r; };
  const field = (t, id, f) => { const b = t.B[id]; return b && b.fields && b.fields[f] ? b.fields[f][0] : null; };
  const menuOf = (t, b, inp, f) => { const i = b.inputs && b.inputs[inp]; if (!i) return null; const ref = typeof i[1] === 'string' ? i[1] : null; return ref ? field(t, ref, f) : null; };
  const num = (t, b, inp) => { const i = b.inputs && b.inputs[inp]; if (!i) return 0; if (Array.isArray(i[1])) return Number(i[1][1]) || 0; return NaN; };
  // 一塊積木受哪個按鍵控制（事件積木或「如果 按下某鍵？」）
  const keyOf = (t, id) => {
    let cur = id, g = 0;
    while (cur && t.B[cur] && g++ < 500) {
      const b = t.B[cur], par = b.parent && t.B[b.parent];
      if (b.opcode === 'event_whenkeypressed') return field(t, cur, 'KEY_OPTION');
      if (par && (par.opcode === 'control_if' || par.opcode === 'control_if_else' || par.opcode === 'control_wait_until' || par.opcode === 'control_repeat_until')) {
        const sub = par.inputs.SUBSTACK && par.inputs.SUBSTACK[1];
        // 只有在 SUBSTACK 那條鏈裡才算
        let c = sub, inSub = false, gg = 0; while (c && gg++ < 200) { if (c === cur) { inSub = true; break; } c = t.B[c] && t.B[c].next; }
        if (inSub && par.opcode !== 'control_repeat_until') {
          const cond = par.inputs.CONDITION && par.inputs.CONDITION[1], cb = cond && t.B[cond];
          if (cb && cb.opcode === 'sensing_keypressed') return menuOf(t, cb, 'KEY_OPTION', 'KEY_OPTION');
        }
      }
      // 往上找：先找前一塊，沒有就找外層
      cur = b.parent;
    }
    return null;
  };
  // 一個輸入裡用到哪些變數（遞迴）
  const varsIn = (t, b, seen = new Set()) => {
    const out = [];
    Object.values(b.inputs || {}).forEach(i => {
      [i[1], i[2]].forEach(x => {
        if (Array.isArray(x) && x[0] === 12) out.push(String(x[1]).trim());
        else if (typeof x === 'string' && t.B[x] && !seen.has(x)) { seen.add(x); if (t.B[x].opcode === 'data_variable') out.push(field(t, x, 'VARIABLE')); out.push(...varsIn(t, t.B[x], seen)); }
      });
    });
    return out;
  };
  const chain = (t, first) => { const ids = []; let c = first, g = 0; while (c && t.B[c] && g++ < 300) { ids.push(c); c = t.B[c].next; } return ids; };

  const hats = T.reduce((n, t) => n + Object.values(t.B).filter(b => b.topLevel && HATS.has(b.opcode)).length, 0);
  const condOf = (t, b) => { const c = b.inputs && b.inputs.CONDITION && b.inputs.CONDITION[1]; return c && t.B[c] ? t.B[c] : null; };
  const msgName = (t, b) => { if (b.fields && b.fields.BROADCAST_OPTION) return b.fields.BROADCAST_OPTION[0]; const i = b.inputs && b.inputs.BROADCAST_INPUT; if (!i) return null; if (Array.isArray(i[1])) return i[1][1]; const m = t.B[i[1]]; return m && m.fields && m.fields.BROADCAST_OPTION ? m.fields.BROADCAST_OPTION[0] : null; };
  const varBlocks = (op, name) => T.flatMap(t => Object.values(t.B).filter(b => b.opcode === op && b.fields && b.fields.VARIABLE && String(b.fields.VARIABLE[0]).trim() === name).map(b => ({t, b})));
  const hex = c => { const m = /^#?([0-9a-f]{6})$/i.exec(String(c).trim()); if (!m) return null; const n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const S = {
    names: sprites.map(t => nm(t.name)),
    // 給學生看的現況：有哪些角色、變數、每個角色有幾串程式
    info: () => ({sprites: sprites.map(t => ({name: t.name, scripts: Object.values(t.B).filter(b => b.topLevel && HATS.has(b.opcode)).length, vars: t.vars})), stageScripts: Object.values(stage.B).filter(b => b.topLevel && HATS.has(b.opcode)).length, gvars: stage.vars}),
    backdrop: (stage.raw.costumes[stage.raw.currentCostume] || {}).name,
    backdropCount: stage.raw.costumes.length,
    backdrops: stage.raw.costumes.map(c => c.name),
    hats,
    // 「如果〈某種條件〉那麼」裡面（直接的那一串）有沒有某塊積木
    ifHas: (n, condOp, op) => pick(n).some(t => Object.values(t.B).some(b => (b.opcode === 'control_if' || b.opcode === 'control_if_else') && condOf(t, b) && condOf(t, b).opcode === condOp && b.inputs.SUBSTACK && chain(t, b.inputs.SUBSTACK[1]).some(x => t.B[x].opcode === op))),
    touchColors: n => pick(n).flatMap(t => Object.values(t.B).filter(b => b.opcode === 'sensing_touchingcolor').map(b => { const i = b.inputs.COLOR; return i && Array.isArray(i[1]) ? i[1][1] : (i && t.B[i[1]] && t.B[i[1]].fields && t.B[i[1]].fields.COLOUR ? t.B[i[1]].fields.COLOUR[0] : ''); })),
    near: (a, b2) => { const x = hex(a), y = hex(b2); return !!x && !!y && Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2]) < 60; },
    // 每個廣播出去的訊息，都有人在「當收到訊息」等
    broadcastsMatched: () => { const sent = new Set(), got = new Set(); T.forEach(t => Object.values(t.B).forEach(b => { if (b.opcode === 'event_broadcast' || b.opcode === 'event_broadcastandwait') sent.add(msgName(t, b)); if (b.opcode === 'event_whenbroadcastreceived') got.add(msgName(t, b)); })); return sent.size > 0 && [...sent].every(m => got.has(m)); },
    // 第四單元：和載入時的範本相比，多了新的程式、角色或變數
    newRule: () => { const b0 = ed.baseline; if (!b0) return hats >= 5; return hats > b0.hats || sprites.length > b0.names || stage.vars.length > b0.vars || T.reduce((n, t) => n + Object.keys(t.B).length, 0) >= b0.blocks + 4; },
    // 變數積木：設定幾次、改變的數字、設成哪個變數
    countSetVar: name => varBlocks('data_setvariableto', name).length,
    changeVals: name => varBlocks('data_changevariableby', name).map(({t, b}) => num(t, b, 'VALUE')),
    setFrom: (target, src) => varBlocks('data_setvariableto', target).some(({t, b}) => varsIn(t, b).includes(src)),
    has: (op, n) => pick(n).some(t => (t.ops[op] || 0) > 0),
    cnt: (op, n) => pick(n).reduce((s, t) => s + (t.ops[op] || 0), 0),
    gv: name => stage.vars.includes(name),
    lv: name => sprites.some(t => t.vars.includes(name)),
    anyGlobal: () => stage.vars.length > 0,
    loose: n => pick(n).reduce((s, t) => s + Object.entries(t.B).filter(([, b]) => b.topLevel && !b.shadow && !HATS.has(b.opcode)).length, 0),
    inHat: (n, hat, op) => pick(n).some(t => Object.entries(t.B).some(([id, b]) => b.opcode === op && t.B[t.top(id)] && t.B[t.top(id)].opcode === hat)),
    touches: (n, other) => pick(n).some(t => Object.values(t.B).some(b => b.opcode === 'sensing_touchingobject' && nm(menuOf(t, b, 'TOUCHINGOBJECTMENU', 'TOUCHINGOBJECTMENU')) === nm(other))),
    keys: n => {
      const out = {}; KEYS.forEach(k => { out[k] = {x: 0, y: 0}; });
      pick(n).forEach(t => Object.entries(t.B).forEach(([id, b]) => {
        if (b.opcode !== 'motion_changexby' && b.opcode !== 'motion_changeyby') return;
        const k = keyOf(t, id); if (!k || !out[k]) return;
        let v = num(t, b, b.opcode === 'motion_changexby' ? 'DX' : 'DY'); if (isNaN(v)) v = 1;
        out[k][b.opcode === 'motion_changexby' ? 'x' : 'y'] += v;
      }));
      return out;
    },
    usesVarIn: (op, name) => T.some(t => Object.values(t.B).some(b => b.opcode === op && varsIn(t, b).includes(name))),
    usesVarInMotion: name => ['motion_changeyby', 'motion_changexby', 'motion_movesteps'].some(op => S.usesVarIn(op, name)),
    inLoopWith: (a, b2) => T.some(t => Object.values(t.B).some(b => LOOPS.has(b.opcode) && b.inputs.SUBSTACK && (() => { const ops = chain(t, b.inputs.SUBSTACK[1]).map(x => t.B[x].opcode); return ops.includes(a) && ops.includes(b2); })())),
    hasControl: () => T.some(t => t.ops.event_whenkeypressed || t.ops.sensing_keypressed || t.ops.sensing_mousex || t.ops.sensing_mousey || t.ops.sensing_mousedown || t.ops.event_whenthisspriteclicked || Object.values(t.B).some(b => (b.opcode === 'motion_goto' || b.opcode === 'motion_pointtowards') && Object.values(t.B).some(m => m.fields && (m.fields.TO || m.fields.TOWARDS) && String((m.fields.TO || m.fields.TOWARDS)[0]) === '_mouse_'))),
    customArt: () => T.some(t => t.costumes.some(c => !STARTER_NAMES.has(c.name) || (seenIds[c.name] && !seenIds[c.name].includes(c.id))))
  };
  return S;
}

/* ---------------- 試跑 ---------------- */
export function trial({ms = 3000, keys = []} = {}) {
  const vm = ed.vm, rt = vm.runtime;
  return new Promise(resolve => {
    vm.stopAll();
    const origs = () => rt.targets.filter(t => !t.isStage && t.isOriginal);
    let base = null, maxClones = 0;
    vm.greenFlag();
    const tick = setInterval(() => {
      const n = rt.targets.filter(t => !t.isStage && !t.isOriginal).length; if (n > maxClones) maxClones = n;
    }, 100);
    setTimeout(() => { base = {}; origs().forEach(t => { base[t.sprite.name] = [t.x, t.y]; }); }, 150);
    // 模擬「一直按著」：每 0.1 秒按一下放一下（瀏覽器按住鍵也是連續送出按鍵）
    keys.forEach(([k, at, dur]) => {
      for (let t = at; t < at + dur; t += 100) {
        setTimeout(() => vm.postIOData('keyboard', {key: k, isDown: true}), t);
        setTimeout(() => vm.postIOData('keyboard', {key: k, isDown: false}), t + 70);
      }
    });
    setTimeout(() => {
      clearInterval(tick);
      const dx = {}, dy = {}, vars = {};
      origs().forEach(t => { const b = base[t.sprite.name] || [t.x, t.y]; dx[t.sprite.name] = t.x - b[0]; dy[t.sprite.name] = t.y - b[1]; });
      const st = rt.getTargetForStage(); Object.values(st.variables).forEach(v => { if (v.type === '') vars[v.name] = Number(v.value); });
      vm.stopAll();
      resolve({dx, dy, vars, maxClones});
    }, ms);
  });
}

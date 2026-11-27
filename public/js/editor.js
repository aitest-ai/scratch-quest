// 內嵌的真 Scratch 編輯器：載入、存檔、掃描積木、試跑。
const ed = {vm: null, ready: null, host: null};
export const editor = ed;

// 起始作品裡的造型名稱；學生新增或畫過的造型，用來判斷「有沒有換上自己的美術」
const STARTER_NAMES = new Set(['kaka', 'star', 'basket', '蘋果', '香蕉', '葡萄', '炸彈', 'apple', 'bomb', 'ship', 'meteor', 'back_room', 'back_sky', 'back_space', 'back_over']);
// 載入起始作品時記下每個造型原本的編號；之後編號變了，代表學生改畫過
let seenIds = {}; try { seenIds = JSON.parse(localStorage.getItem('sq-art') || '{}'); } catch (e) { seenIds = {}; }
function rememberStarter() {
  ed.vm.runtime.targets.filter(t => t.isOriginal).forEach(t => t.getCostumes().forEach(c => { (seenIds[c.name] = seenIds[c.name] || []); if (!seenIds[c.name].includes(c.assetId)) seenIds[c.name].push(c.assetId); }));
  try { localStorage.setItem('sq-art', JSON.stringify(seenIds)); } catch (e) { }
}

function loadScript(src) {
  return new Promise((res, rej) => {
    if (window.GUI) return res();
    const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('編輯器載入失敗，請重新整理網頁'));
    document.head.append(s);
  });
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
  }));
  return ed.ready;
}

export async function loadFromUrl(url) {
  const buf = await (await fetch(url, {cache: 'no-store'})).arrayBuffer();
  ed.vm.stopAll();
  await ed.vm.loadProject(buf);
  if (url.startsWith('/projects/')) rememberStarter();
  // 第一個角色當作編輯中的角色，學生比較不會迷路
  const sp = ed.vm.runtime.targets.find(t => !t.isStage && t.isOriginal);
  if (sp) ed.vm.setEditingTarget(sp.id);
}
export async function loadFromBlob(blob) { ed.vm.stopAll(); await ed.vm.loadProject(await blob.arrayBuffer()); const sp = ed.vm.runtime.targets.find(t => !t.isStage && t.isOriginal); if (sp) ed.vm.setEditingTarget(sp.id); }
export const saveBlob = () => ed.vm.saveProjectSb3();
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
  const pick = n => n === undefined || n === '*' ? T : T.filter(t => t.name === n);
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

  const S = {
    names: sprites.map(t => t.name),
    has: (op, n) => pick(n).some(t => (t.ops[op] || 0) > 0),
    cnt: (op, n) => pick(n).reduce((s, t) => s + (t.ops[op] || 0), 0),
    gv: name => stage.vars.includes(name),
    lv: name => sprites.some(t => t.vars.includes(name)),
    anyGlobal: () => stage.vars.length > 0,
    loose: n => pick(n).reduce((s, t) => s + Object.entries(t.B).filter(([, b]) => b.topLevel && !b.shadow && !HATS.has(b.opcode)).length, 0),
    inHat: (n, hat, op) => pick(n).some(t => Object.entries(t.B).some(([id, b]) => b.opcode === op && t.B[t.top(id)] && t.B[t.top(id)].opcode === hat)),
    touches: (n, other) => pick(n).some(t => Object.values(t.B).some(b => b.opcode === 'sensing_touchingobject' && menuOf(t, b, 'TOUCHINGOBJECTMENU', 'TOUCHINGOBJECTMENU') === other)),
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

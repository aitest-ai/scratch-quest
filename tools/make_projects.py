#!/usr/bin/env python3
"""產生各單元關卡用的 Scratch 專案檔（.sb3），輸出到 public/projects/。

每一關都有「起始檔」：學生沒有上一關作品時，就從這裡開始。
u1_start        練習場：卡卡＋星星，沒有積木
u2_start        接水果：籃子＋水果，沒有積木
u2_l3 / u2_l4   接水果到上一關為止的進度
u2_bug_a/b/c    接水果壞掉版本（抓 Bug 用）
u2_done         接水果完成版（強化關起始、第四單元範本）
u3_start ...    躲隕石同上
"""
import hashlib, json, os, zipfile

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'projects')
os.makedirs(OUT, exist_ok=True)

SVG = {
 'kaka': '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="90" viewBox="0 0 80 90"><rect x="10" y="8" width="60" height="70" rx="10" fill="#5b8def" stroke="#23408f" stroke-width="3"/><rect x="18" y="16" width="44" height="30" rx="6" fill="#dff3ff" stroke="#23408f" stroke-width="2"/><circle cx="30" cy="31" r="5" fill="#23408f"/><circle cx="50" cy="31" r="5" fill="#23408f"/><path d="M31 39 Q40 45 49 39" stroke="#23408f" stroke-width="3" fill="none" stroke-linecap="round"/><rect x="20" y="56" width="18" height="14" rx="3" fill="#ffd23f" stroke="#23408f" stroke-width="2"/><circle cx="52" cy="60" r="5" fill="#ff6b9d" stroke="#23408f" stroke-width="2"/><rect x="24" y="78" width="10" height="9" fill="#23408f"/><rect x="46" y="78" width="10" height="9" fill="#23408f"/></svg>',
 'star': '<svg xmlns="http://www.w3.org/2000/svg" width="50" height="48" viewBox="0 0 50 48"><path d="M25 2 L31 17 L48 18 L35 29 L39 46 L25 37 L11 46 L15 29 L2 18 L19 17 Z" fill="#ffd23f" stroke="#b07a00" stroke-width="3" stroke-linejoin="round"/></svg>',
 'basket': '<svg xmlns="http://www.w3.org/2000/svg" width="90" height="60" viewBox="0 0 90 60"><path d="M6 8 H84 L74 52 Q73 56 68 56 H22 Q17 56 16 52 Z" fill="#c98a4b" stroke="#6b4423" stroke-width="3"/><path d="M24 10 L28 54 M45 10 V56 M66 10 L62 54" stroke="#6b4423" stroke-width="2.5" fill="none"/><rect x="3" y="4" width="84" height="9" rx="4" fill="#e0a566" stroke="#6b4423" stroke-width="3"/></svg>',
 'apple': '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="54" viewBox="0 0 80 90"><path d="M40 14 C 12 10, 4 40, 10 60 C 16 82, 34 86, 40 80 C 46 86, 64 82, 70 60 C 76 40, 68 10, 40 14 Z" fill="#e8483a" stroke="#7a1f16" stroke-width="3"/><path d="M40 14 C 40 6, 44 2, 50 2" fill="none" stroke="#5a3a1a" stroke-width="4" stroke-linecap="round"/><path d="M44 10 C 54 0, 66 4, 66 4 C 64 14, 52 16, 44 10 Z" fill="#3ea34a" stroke="#1f6a2b" stroke-width="2"/></svg>',
 'bomb': '<svg xmlns="http://www.w3.org/2000/svg" width="50" height="54" viewBox="0 0 50 54"><circle cx="24" cy="32" r="19" fill="#333" stroke="#000" stroke-width="3"/><rect x="20" y="8" width="10" height="8" fill="#666"/><path d="M25 8 Q30 0 38 4" stroke="#b07a00" stroke-width="3" fill="none"/><circle cx="39" cy="4" r="4" fill="#ff7b00"/><circle cx="17" cy="25" r="4" fill="#888"/></svg>',
 'ship': '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="70" viewBox="0 0 64 70"><path d="M32 4 C 44 16, 46 36, 44 52 H20 C 18 36, 20 16, 32 4 Z" fill="#e9eef7" stroke="#34405a" stroke-width="3"/><circle cx="32" cy="28" r="7" fill="#7fd3ff" stroke="#34405a" stroke-width="2.5"/><path d="M20 40 L6 58 L20 54 Z M44 40 L58 58 L44 54 Z" fill="#ff6b6b" stroke="#34405a" stroke-width="3" stroke-linejoin="round"/><path d="M24 54 L32 68 L40 54 Z" fill="#ffb13b"/></svg>',
 'meteor': '<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56" viewBox="0 0 56 56"><path d="M28 4 C 42 4, 52 14, 52 28 C 52 42, 42 52, 28 52 C 14 52, 4 42, 6 26 C 8 12, 16 4, 28 4 Z" fill="#9a7b62" stroke="#4d3a2b" stroke-width="3"/><circle cx="20" cy="22" r="6" fill="#7b604b"/><circle cx="35" cy="34" r="8" fill="#7b604b"/><circle cx="36" cy="16" r="3.5" fill="#7b604b"/></svg>',
 'back_room': '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360"><rect width="480" height="360" fill="#fff6e5"/><rect y="280" width="480" height="80" fill="#f0d9b5"/><g fill="none" stroke="#f3e3c7" stroke-width="2"><path d="M0 60 H480 M0 120 H480 M0 180 H480 M0 240 H480"/></g></svg>',
 'back_sky': '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe4ff"/><stop offset="1" stop-color="#f1faff"/></linearGradient></defs><rect width="480" height="360" fill="url(#g)"/><rect y="320" width="480" height="40" fill="#7cc27c"/></svg>',
 'back_space': '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360"><rect width="480" height="360" fill="#141a3a"/><g fill="#fff"><circle cx="40" cy="50" r="2"/><circle cx="120" cy="200" r="1.5"/><circle cx="300" cy="80" r="2"/><circle cx="420" cy="260" r="1.5"/><circle cx="210" cy="320" r="2"/><circle cx="380" cy="30" r="1.5"/><circle cx="60" cy="300" r="1.5"/><circle cx="460" cy="150" r="2"/></g><circle cx="400" cy="90" r="34" fill="#ffb86b" opacity=".85"/></svg>',
 'back_over': '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360"><rect width="480" height="360" fill="#1d1033"/><text x="240" y="190" font-size="56" font-family="sans-serif" font-weight="bold" fill="#ff6b9d" text-anchor="middle">GAME OVER</text></svg>',
}
SIZE = {'kaka': (40, 45), 'star': (25, 24), 'basket': (45, 30), 'apple': (24, 27), 'bomb': (25, 30), 'ship': (32, 36),
        'meteor': (28, 28)}


class P:
    """一個專案：舞台＋角色。"""
    def __init__(self, backs):
        self.assets, self.sprites, self.svars, self.monitors, self.bcasts = {}, [], {}, [], {}
        self.stage_blocks = None
        art = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'art')
        def back(n):
            label, f = n if isinstance(n, tuple) else (n, n)
            for ext in ('.png', '.jpg'):
                if os.path.exists(os.path.join(art, f + ext)):
                    return self.costume_png(label, os.path.join(art, f + ext))
            return self.costume(label, SVG[f], 240, 180)
        self.backs = [back(n) for n in backs]

    def costume(self, name, svg, cx, cy):
        data = svg.encode()
        md5 = hashlib.md5(data).hexdigest()
        self.assets[md5 + '.svg'] = data
        return {'assetId': md5, 'name': name, 'md5ext': md5 + '.svg', 'dataFormat': 'svg', 'rotationCenterX': cx,
                'rotationCenterY': cy, 'bitmapResolution': 1}

    def var(self, name, show=True, y=5):
        vid = 'v_' + hashlib.md5(name.encode()).hexdigest()[:8]
        self.svars[vid] = [name, 0]
        if show:
            self.monitors.append({'id': vid, 'mode': 'default', 'opcode': 'data_variable', 'params': {'VARIABLE': name},
                                  'spriteName': None, 'value': 0, 'width': 0, 'height': 0, 'x': 5, 'y': y, 'visible': True})
        return [name, vid]

    def bc(self, name):
        bid = 'b_' + hashlib.md5(name.encode()).hexdigest()[:8]
        self.bcasts[bid] = name
        return [name, bid]

    def costume_png(self, name, path):
        data = open(path, 'rb').read()
        md5 = hashlib.md5(data).hexdigest()
        ext = 'jpg' if path.endswith('.jpg') else 'png'
        self.assets[md5 + '.' + ext] = data
        from PIL import Image
        w, h = Image.open(path).size
        return {'assetId': md5, 'name': name, 'md5ext': md5 + '.' + ext, 'dataFormat': ext, 'rotationCenterX': w / 4,
                'rotationCenterY': h / 4, 'bitmapResolution': 2}

    def sprite(self, name, art, x, y, blocks=None, visible=True, local_vars=None, label=None, extra=(), size=100):
        png = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'art', art + '.png')
        if os.path.exists(png):
            c = [self.costume_png(label or art, png)] + [self.costume_png(lb, os.path.join(os.path.dirname(png), a + '.png')) for a, lb in extra]
            self.sprites.append({'isStage': False, 'name': name, 'variables': local_vars or {}, 'lists': {}, 'broadcasts': {},
                                 'blocks': blocks.d if blocks else {}, 'comments': {}, 'currentCostume': 0, 'costumes': c,
                                 'sounds': [], 'volume': 100, 'layerOrder': len(self.sprites) + 1, 'visible': visible, 'x': x,
                                 'y': y, 'size': size, 'direction': 90, 'draggable': False, 'rotationStyle': 'all around'})
            return
        cx, cy = SIZE[art]
        self.sprites.append({'isStage': False, 'name': name, 'variables': local_vars or {}, 'lists': {}, 'broadcasts': {},
                             'blocks': blocks.d if blocks else {}, 'comments': {}, 'currentCostume': 0,
                             'costumes': [self.costume(label or art, SVG[art], cx, cy)], 'sounds': [], 'volume': 100,
                             'layerOrder': len(self.sprites) + 1, 'visible': visible, 'x': x, 'y': y, 'size': 100,
                             'direction': 90, 'draggable': False, 'rotationStyle': 'all around'})

    def write(self, fname):
        stage = {'isStage': True, 'name': 'Stage', 'variables': self.svars, 'lists': {}, 'broadcasts': self.bcasts,
                 'blocks': self.stage_blocks.d if self.stage_blocks else {}, 'comments': {}, 'currentCostume': 0,
                 'costumes': self.backs, 'sounds': [], 'volume': 100, 'layerOrder': 0, 'tempo': 60,
                 'videoTransparency': 50, 'videoState': 'on', 'textToSpeechLanguage': None}
        proj = {'targets': [stage] + self.sprites, 'monitors': self.monitors, 'extensions': [],
                'meta': {'semver': '3.0.0', 'vm': '0.2.0', 'agent': 'scratch-quest'}}
        with zipfile.ZipFile(os.path.join(OUT, fname + '.sb3'), 'w', zipfile.ZIP_DEFLATED) as z:
            z.writestr('project.json', json.dumps(proj, ensure_ascii=False))
            for k, v in self.assets.items():
                z.writestr(k, v)
        print('wrote', fname)


class B:
    """積木產生器。stack([...]) 把積木接成一串；C 型積木的內層用 sub=[...]。"""
    def __init__(self, p):
        self.d, self.n, self.p, self.y = {}, 0, p, 30

    def _id(self):
        self.n += 1
        return '%s%d' % (self.p, self.n)

    def mk(self, op, inputs=None, fields=None, shadow=False, sub=None, sub2=None):
        bid = self._id()
        inputs = dict(inputs or {})
        if sub:
            inputs['SUBSTACK'] = [2, self._link(sub, bid)]
        if sub2:
            inputs['SUBSTACK2'] = [2, self._link(sub2, bid)]
        self.d[bid] = {'opcode': op, 'next': None, 'parent': None, 'inputs': inputs, 'fields': fields or {},
                       'shadow': shadow, 'topLevel': False}
        for k, v in inputs.items():
            if k.startswith('SUBSTACK'):
                continue
            for item in v[1:]:
                if isinstance(item, str) and item in self.d:
                    self.d[item]['parent'] = bid
        return bid

    def _link(self, ids, parent):
        for a, b in zip(ids, ids[1:]):
            self.d[a]['next'] = b
            self.d[b]['parent'] = a
        self.d[ids[0]]['parent'] = parent
        return ids[0]

    def stack(self, ids):
        for a, b in zip(ids, ids[1:]):
            self.d[a]['next'] = b
            self.d[b]['parent'] = a
        top = self.d[ids[0]]
        # 每一串積木放在不同欄，避免重疊
        self.col = getattr(self, 'col', 0)
        top.update(topLevel=True, x=30 + 420 * self.col, y=30)
        self.col += 1
        return ids[0]

    # ----- 常用積木 -----
    def flag(self): return self.mk('event_whenflagclicked')
    def key(self, k): return self.mk('event_whenkeypressed', fields={'KEY_OPTION': [k, None]})
    def pressed(self, k):
        m = self.mk('sensing_keyoptions', fields={'KEY_OPTION': [k, None]}, shadow=True)
        return self.mk('sensing_keypressed', {'KEY_OPTION': [1, m]})
    def touching(self, name):
        m = self.mk('sensing_touchingobjectmenu', fields={'TOUCHINGOBJECTMENU': [name, None]}, shadow=True)
        return self.mk('sensing_touchingobject', {'TOUCHINGOBJECTMENU': [1, m]})
    def clone(self):
        m = self.mk('control_create_clone_of_menu', fields={'CLONE_OPTION': ['_myself_', None]}, shadow=True)
        return self.mk('control_create_clone_of', {'CLONE_OPTION': [1, m]})
    def when_clone(self): return self.mk('control_start_as_clone')
    def forever(self, sub): return self.mk('control_forever', sub=sub)
    def if_(self, cond, sub): return self.mk('control_if', {'CONDITION': [2, cond]}, sub=sub)
    def until(self, cond, sub): return self.mk('control_repeat_until', {'CONDITION': [2, cond]}, sub=sub)
    def wait(self, s): return self.mk('control_wait', {'DURATION': [1, [5, str(s)]]})
    def goto(self, x, y): return self.mk('motion_gotoxy', {'X': self.v(x), 'Y': self.v(y)})
    def cx(self, d): return self.mk('motion_changexby', {'DX': self.v(d)})
    def cy(self, d): return self.mk('motion_changeyby', {'DY': self.v(d)})
    def movesteps(self, n): return self.mk('motion_movesteps', {'STEPS': self.v(n)})
    def hide(self): return self.mk('looks_hide')
    def show(self): return self.mk('looks_show')
    def say(self, t, s): return self.mk('looks_sayforsecs', {'MESSAGE': [1, [10, t]], 'SECS': [1, [4, str(s)]]})
    def delete(self): return self.mk('control_delete_this_clone')
    def stop_all(self): return self.mk('control_stop', fields={'STOP_OPTION': ['all', None]})
    def setv(self, var, val): return self.mk('data_setvariableto', {'VALUE': [1, [10, str(val)]]}, {'VARIABLE': var})
    def chv(self, var, val): return self.mk('data_changevariableby', {'VALUE': self.v(val)}, {'VARIABLE': var})
    def getv(self, var): return self.mk('data_variable', fields={'VARIABLE': var})
    def rnd(self, a, b): return self.mk('operator_random', {'FROM': self.v(a), 'TO': self.v(b)})
    def ypos(self): return self.mk('motion_yposition')
    def lt(self, a, b): return self.mk('operator_lt', {'OPERAND1': self.v(a), 'OPERAND2': self.v(b)})
    def sub_(self, a, b): return self.mk('operator_subtract', {'NUM1': self.v(a), 'NUM2': self.v(b)})
    def broadcast(self, m):
        s = self.mk('event_broadcast_menu', fields={'BROADCAST_OPTION': m}, shadow=True)
        return self.mk('event_broadcast', {'BROADCAST_INPUT': [1, s]})
    def when_bc(self, m): return self.mk('event_whenbroadcastreceived', fields={'BROADCAST_OPTION': m})
    def switch_back(self, name):
        m = self.mk('looks_backdrops', fields={'BACKDROP': [name, None]}, shadow=True)
        return self.mk('looks_switchbackdropto', {'BACKDROP': [1, m]})
    def mousex(self): return self.mk('sensing_mousex')
    def setx(self, v): return self.mk('motion_setx', {'X': self.v(v)})

    def clicked(self): return self.mk('event_whenthisspriteclicked')
    def goto_random(self):
        m = self.mk('motion_goto_menu', fields={'TO': ['_random_', None]}, shadow=True)
        return self.mk('motion_goto', {'TO': [1, m]})
    def say_(self, t): return self.mk('looks_say', {'MESSAGE': [1, [10, t]]})
    def touch_color(self, hexc): return self.mk('sensing_touchingcolor', {'COLOR': [1, [9, hexc]]})
    def next_back(self): return self.mk('looks_nextbackdrop')
    def eq(self, a, b): return self.mk('operator_equals', {'OPERAND1': self.v(a), 'OPERAND2': self.v(b)})

    def v(self, x):
        """數字或積木 id 都可以放進輸入格。"""
        if isinstance(x, str) and x in self.d:
            return [3, x, [4, '0']]
        if isinstance(x, list):  # 變數
            return [3, [12, x[0], x[1]], [4, '0']]
        return [1, [4, str(x)]]



WALL = '#a24dff'
BLANK = ('空白', 'back_blank')
SVG['back_blank'] = '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360"><rect width="480" height="360" fill="#ffffff"/></svg>'


# ===================== 第一單元：抓 Bug 怪（點擊遊戲） =====================
def u1(stage, bug=None):
    """0 素材起始、1 素材備好、2 點擊加分、3 倒數結束（完成）。"""
    p = P([BLANK, 'back_room', 'back_sky', 'back_space'] if stage == 0 else ['back_room', BLANK, 'back_sky', 'back_space'])
    name = '角色1' if stage == 0 else 'Bug怪'
    score = p.var('分數') if stage >= 1 else None
    timev = p.var('時間', y=32) if stage >= 1 else None
    b = B('g'); local = {}
    if bug == 'a':
        n, vid = score; del p.svars[vid]; p.monitors[0]['spriteName'] = 'Bug怪'; local = {vid: [n, 0]}
    if stage >= 2:
        b.stack([b.flag(), b.setv(score, 0), b.goto(0, 0)])
        b.stack([b.clicked(), b.chv(score, 1)] + ([] if bug == 'c' else [b.goto_random()]))
    if stage >= 3:
        loop = [b.chv(timev, -1)] if bug == 'b' else [b.wait(1), b.chv(timev, -1)]
        b.stack([b.flag(), b.setv(timev, 30), b.until(b.lt(b.getv(timev), 1), loop), b.say('時間到！遊戲結束', 2), b.stop_all()])
    p.sprite(name, 'bug', 0, 0, b, local_vars=local, label='Bug怪', extra=[('bug_hit', '被抓到')])
    return p


# ===================== 第二單元：接水果（一顆水果掉下來，接到或漏接就回到上面） =====================
def u2(stage, bug=None):
    """0 素材起始、1 素材備好、2 籃子會動、3 水果會掉、4 接到加分漏接扣命（完成）。"""
    p = P([BLANK, 'back_sky', 'back_room'] if stage == 0 else ['back_sky', BLANK, 'back_room'])
    nb, nf = ('角色1', '角色2') if stage == 0 else ('籃子', '水果')
    score = p.var('分數') if stage >= 1 else None
    life = p.var('生命', y=32) if stage >= 1 else None
    kb = B('k')
    if stage >= 2:
        axis = kb.cy if bug == 'a' else kb.cx
        kb.stack([kb.flag(), kb.goto(0, -140), kb.forever([
            kb.if_(kb.pressed('left arrow'), [axis(-10)]),
            kb.if_(kb.pressed('right arrow'), [axis(10)])])])
    p.sprite(nb, 'basket', 0, -140, kb, label='籃子')
    fb = B('f'); local = {}
    if bug == 'b':
        n, vid = score; del p.svars[vid]; p.monitors[0]['spriteName'] = '水果'; local = {vid: [n, 0]}
    if stage >= 3:
        init = [fb.flag()] + ([fb.setv(score, 0), fb.setv(life, 3)] if stage >= 4 else []) + [fb.goto(fb.rnd(-200, 200), 170)]
        miss = [fb.goto(fb.rnd(-200, 200), 170)] + ([fb.chv(life, -1)] if stage >= 4 else [])
        loop = [fb.cy(-5), fb.if_(fb.lt(fb.ypos(), -160), miss)]
        if stage >= 4:
            catch = [fb.chv(score, 1)] + ([] if bug == 'c' else [fb.goto(fb.rnd(-200, 200), 170)])
            loop += [fb.if_(fb.touching(nb), catch), fb.if_(fb.lt(fb.getv(life), 1), [fb.say('遊戲結束', 2), fb.stop_all()])]
        fb.stack(init + [fb.forever(loop)])
    p.sprite(nf, 'apple', 0, 170, fb, local_vars=local, label='蘋果', extra=[('banana', '香蕉'), ('grape', '葡萄'), ('bomb', '炸彈')])
    return p


# ===================== 第三單元：太空迷宮（顏色碰撞、廣播、換背景） =====================
def u3(stage, bug=None):
    """0 素材起始、1 素材備好、2 方向鍵移動、3 撞牆回起點、4 到終點過關換下一關（完成）。"""
    mazes = [('迷宮1', 'maze1'), ('迷宮2', 'maze2'), ('恭喜過關', 'maze_win')]
    p = P([BLANK] + mazes if stage == 0 else mazes + [BLANK])
    ns, ng = ('角色1', '角色2') if stage == 0 else ('太空船', '終點')
    hits = p.var('撞牆次數') if stage >= 1 else None
    win = p.bc('過關') if stage >= 4 else None
    sb = B('s')
    if stage >= 2:
        init = [sb.flag(), sb.goto(-195, -140)] + ([sb.setv(hits, 0)] if stage >= 3 else [])
        if stage >= 3:
            back = [sb.goto(-195, -140), sb.chv(hits, 1)]
            if bug == 'a': back = [sb.chv(hits, 1)]
            color = '#000000' if bug == 'b' else WALL
            loop = [sb.if_(sb.touch_color(color), back)]
            if stage >= 4:
                loop.append(sb.if_(sb.touching(ng), [sb.broadcast(p.bc('過關了') if bug == 'c' else win), sb.wait(0.5)]))
            init.append(sb.forever(loop))
        sb.stack(init)
        for k, ax, d in (('right arrow', 'x', 4), ('left arrow', 'x', -4), ('up arrow', 'y', 4), ('down arrow', 'y', -4)):
            sb.stack([sb.key(k), (sb.cx if ax == 'x' else sb.cy)(d)])
        if stage >= 4:
            sb.stack([sb.when_bc(win), sb.goto(-195, -140)])
    p.sprite(ns, 'ship', -195, -140, sb, label='太空船', size=40)
    p.sprite(ng, 'star', 210, 140, None, label='終點')
    if stage >= 4:
        st = B('t')
        st.stack([st.flag(), st.switch_back('迷宮1')])
        st.stack([st.when_bc(win), st.next_back()])
        p.stage_blocks = st
    return p


# ===================== 第四單元：我的遊戲（空白起點） =====================
def u4_blank():
    p = P([BLANK, 'back_room', 'back_sky', 'back_space'])
    p.sprite('角色1', 'bug', 0, 0, None, label='Bug怪', extra=[('bug_hit', '被抓到')])
    return p


if __name__ == '__main__':
    import glob
    for f in glob.glob(os.path.join(OUT, '*.sb3')):
        os.remove(f)
    for u, fn in (('u1', u1), ('u2', u2), ('u3', u3)):
        last = {'u1': 3, 'u2': 4, 'u3': 4}[u]
        fn(0).write(f'{u}_assets')            # 素材起始
        for st in range(1, last):
            fn(st).write(f'{u}_s{st}')          # 進度檔：s1 素材備好、s2…
        fn(last).write(f'{u}_done')
        for b in 'abc':
            fn(last, b).write(f'{u}_bug_{b}')
    u4_blank().write('u4_blank')

"""測試用：第一單元的參考答案（不放進網站）。"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
import make_projects as M
M.OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/sq-test'
os.makedirs(M.OUT, exist_ok=True)
def l4():
    p = M.P(['back_room']); b = M.B('a')
    b.stack([b.flag(), b.goto(0, 0), b.say('你好', 0.5), b.movesteps(100)])
    p.sprite('卡卡', 'kaka', 0, 0, b); p.sprite('星星', 'star', 150, 100); p.write('u1_l4_sol')
def l5():
    p = M.P(['back_room']); b = M.B('a')
    b.stack([b.flag(), b.goto(0, 0), b.say('你好', 0.5), b.movesteps(100)])
    for k, ax, v in (('right arrow', 'x', 10), ('left arrow', 'x', -10), ('up arrow', 'y', 10), ('down arrow', 'y', -10)):
        b.stack([b.key(k), (b.cx if ax == 'x' else b.cy)(v)])
    p.sprite('卡卡', 'kaka', 0, 0, b); p.sprite('星星', 'star', 150, 100); p.write('u1_l5_sol')
def l6():
    p = M.P(['back_room']); sc = p.var('分數'); b = M.B('a')
    for k, ax, v in (('right arrow', 'x', 10), ('left arrow', 'x', -10), ('up arrow', 'y', 10), ('down arrow', 'y', -10)):
        b.stack([b.key(k), (b.cx if ax == 'x' else b.cy)(v)])
    s = M.B('s')
    m = s.mk('motion_goto_menu', fields={'TO': ['_random_', None]}, shadow=True)
    go = s.mk('motion_goto', {'TO': [1, m]})
    s.stack([s.flag(), s.setv(sc, 0), s.forever([s.if_(s.touching('卡卡'), [s.chv(sc, 1), go])])])
    p.sprite('卡卡', 'kaka', 0, 0, b); p.sprite('星星', 'star', 150, 100, s); p.write('u1_l6_sol')
l4(); l5(); l6()

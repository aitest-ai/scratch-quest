"""測試用：強化模組的參考答案（不放進網站）。"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
import make_projects as M
M.OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/sq-test'
os.makedirs(M.OUT, exist_ok=True)
# 第一單元：越抓越小
p = M.u1(3); spr = p.sprites[0]; b = M.B('z')
b.stack([b.clicked(), b.mk('looks_changesizeby', {'CHANGE': b.v(-5)})]); spr['blocks'].update(b.d); p.write('u1_power')
# 第二單元：每次換一種水果
p = M.u2(4); spr = p.sprites[1]; b = M.B('z')
b.stack([b.flag(), b.mk('looks_nextcostume')]); spr['blocks'].update(b.d); p.write('u2_power')
# 第三單元：計時挑戰
p = M.u3(4); b = M.B('z'); b.stack([b.flag(), b.mk('sensing_resettimer')]); p.stage_blocks.d.update(b.d); p.write('u3_power')

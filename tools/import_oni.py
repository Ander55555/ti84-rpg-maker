#!/usr/bin/env python3
"""One-time import: turns the Blade of the Nine Oni sources (Python stage
specs, tile and sprite art, engine texts) into an RPG Maker project file.

usage: python3 tools/import_oni.py PATH_TO_ti84-samurai-rpg OUT.json
"""
import json, os, sys, re, importlib

oni = os.path.abspath(sys.argv[1])
sys.path.insert(0, os.path.join(oni, 'tools'))
import art, tiles, sprites, stages  # noqa

def rows(a, w=8):
    return art.rows(a, w)

FLAGS = ['solid', 'cut', 'slow', 'ice', 'hurt', 'door', 'checkpoint', 'switch']
BEH = ['hop', 'float', 'walk', 'charge', 'turret', 'teleport', 'dive']
EFL = {1: 'armor', 2: 'fly', 4: 'shoot'}
BFL = {1: 'stun', 2: 'trail', 4: 'fly'}
PAT = ['stalk', 'charge', 'shoot', 'ring', 'hide', 'summon', 'leap', 'wait']
ENT = {1: 'enemy1', 2: 'enemy2', 3: 'enemy3', 4: 'enemy4', 5: 'boss', 9: 'key', 10: 'vessel',
       14: 'boulder', 15: 'stash', 7: 'heart', 8: 'gem'}

def flaglist(v, table):
    return [table[b] for b in sorted(table) if v & b]

def bitnames(v):
    return [FLAGS[i] for i in range(8) if v & (1 << i)]

proj = dict(format=1)
proj['game'] = dict(title='Blade of the Nine Oni', logo='BLADE', author='Andrew',
                    program='ONIBLADE', prefix='ONI', combat='realtime')
# ---- art library
lib_sprites = {}
for k, v in sprites.S.items():
    r = [l.strip() for l in v.strip().splitlines()]
    lib_sprites[k] = dict(size=len(r[0]), rows=r)
lib_tiles = {k: rows(v) for k, v in tiles.T.items()}

# engine sprites come from gen.py: run it with a capturing emit
gen_src = open(os.path.join(oni, 'tools', 'gen.py')).read()
captured = {}
class Cap:
    pass
ns = {'__file__': os.path.join(oni, 'tools', 'gen.py'), '__name__': 'gen_import'}
# stop before writing data.inc
gen_src = gen_src.replace("open(OUT, 'w')", "(lambda *a: type('W', (), {'write': lambda s, x: None})())(OUT, 'w')")
gen_src = gen_src.replace("def sprite(name, art, outline=True):",
                          "def sprite(name, art, outline=True):\n    captured[name] = (art, outline)")
ns['captured'] = captured
cwd = os.getcwd()
os.chdir(os.path.join(oni, 'tools'))
exec(compile(gen_src, 'gen.py', 'exec'), ns)
os.chdir(cwd)
engine_art = {}
for name, (a, outline) in captured.items():
    lib_sprites['oni_' + name] = dict(size=8, rows=rows(a))
    engine_art[name] = 'oni_' + name
proj['sprites'] = lib_sprites
proj['tiles'] = lib_tiles
proj['engineArt'] = engine_art
texts = dict(ns['TEXT'])
ms = [(15, 'sword', 0), (35, 'heart', 1), (60, 'throw', 2), (90, 'heart', 1), (125, 'sword', 3), (165, 'heart', 1), (210, 'throw', 4)]
proj['milestones'] = [dict(gems=g, reward=r, text=texts['txt_ms%d' % k]) for (g, r, k) in ms]
for k in range(5):
    del texts['txt_ms%d' % k]
proj['texts'] = texts
proj['rules'] = dict(startHearts=3, maxHearts=9, stashGems=10, touchDamage=1, pitDamage=1, invincibleTime=40,
                     knockback=6, swordDamage=1, throwRange=36, throwRangeUp=30)
# ---- stages
proj['stages'] = []
for n in range(1, 10):
    mod = importlib.import_module('stage%d' % n)
    sp = mod.SPEC
    st = stages.Stage(sp)
    W, H = st.w * 12, st.h * 7
    grid = [[0] * W for _ in range(H)]
    for r in range(st.n):
        rx, ry = r % st.w, r // st.w
        for y in range(7):
            for x in range(12):
                grid[ry * 7 + y][rx * 12 + x] = st.rooms[r][y][x]
    things = []
    for r in range(st.n):
        rx, ry = r % st.w, r // st.w
        for (t, x, y) in st.ents[r]:
            things.append(dict(type=ENT[t], x=rx * 12 + x, y=ry * 7 + y))
    sr, sx, sy = st.start
    tl = []
    for (c, a, f) in sp['tiles']:
        tl.append(dict(art=a, flags=bitnames(f)))
    en = []
    for e in sp['enemies']:
        en.append(dict(name=e.get('name', e['art'][0].rstrip('0')).upper(), art=list(e['art']), behavior=BEH[e['beh']],
                       hp=e['hp'], speed=e.get('spd', 0), flags=flaglist(e.get('flags', 0), EFL)))
    b = sp['boss']
    boss = dict(name=b.get('name', b['art'][0].rstrip('0')).upper(), art=list(b['art']), hp=b['hp'], phase2=b.get('ph2', 0),
                phase3=b.get('ph3', 0), flags=flaglist(b.get('flags', 0), BFL), summon=b.get('summon', 1),
                speed=b.get('spd', 1),
                scripts=[[[PAT[p], v] for (p, v) in s] for s in b['scripts']])
    stage = dict(name=sp['name'], intro=sp['intro'], bossText=sp['boss_text'], clear=sp['clear'],
                 w=st.w, h=st.h, tiles=tl, shut=st.char2tile[sp['shut']], pulse=sp.get('pulse', 0),
                 dark=list(sp.get('dark', [])), wind={str(k): v for k, v in sp.get('wind', {}).items()},
                 start=dict(x=(sr % st.w) * 12 + sx, y=(sr // st.w) * 7 + sy),
                 map=[''.join('%x' % t for t in row) for row in grid],
                 things=things, talkers=[], enemies=en, boss=boss)
    proj['stages'].append(stage)

json.dump(proj, open(sys.argv[2], 'w'), indent=1)
print('wrote', sys.argv[2])

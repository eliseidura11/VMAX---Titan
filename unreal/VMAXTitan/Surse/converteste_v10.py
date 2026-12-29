# Converteste kartul si pilotul V10 (repo kart-vmax-recreat) in modelele GLB pe care le importa Unreal.
# Rulare:  python converteste_v10.py <dosarul kart-vmax-recreat/assets/v10>     (cere numpy si Pillow)
import io, json, os, struct, sys
import numpy as np
from PIL import Image

SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'Modele')
ACC = 0xca0c19          # rosul costumului kartului 10
HEL = 0xf1f1ef          # casca


def lin(c):
    c = np.asarray(c, np.float32)
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)


def hexlin(h):
    return lin(np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255.0)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def deschide(f, n=None):
    im = Image.open(os.path.join(SRC, f)).convert('RGB')
    if n:
        im = im.resize((n, n), Image.LANCZOS)
    return np.asarray(im, np.float32) / 255.0


def jpg(a, q=92):
    b = io.BytesIO()
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(b, 'JPEG', quality=q, subsampling=0)
    return b.getvalue()


def relief(rg, tarie):
    n = (rg * 2 - 1) * tarie
    z = np.sqrt(np.maximum(.05, 1 - (n ** 2).sum(-1, keepdims=True)))
    return np.concatenate([n, z], -1) * .5 + .5


def rosu_inchis(c):                                   # ca in joc: rosul tesaturii nu "arde" in lumina
    r = smooth(.06, .25, c[..., 0] - np.maximum(c[..., 1], c[..., 2]) * 1.6)[..., None]
    return c * (1 + r * (np.array([.30, .18, .24]) - 1))


# ---------------------------------------------------------------- citirea modelului
def citeste():
    b = open(os.path.join(SRC, 'v10_hi.bin'), 'rb').read()
    L = struct.unpack('<I', b[:4])[0]
    J, o = json.loads(b[4:4 + L]), 4 + L
    parti = {}
    for m in J['parts']:
        c = m['c']
        q = np.frombuffer(b, '<i2', c * 4, o + m['p']).reshape(c, 4)
        nb = np.frombuffer(b, 'i1', c * 4, o + m['nn']).reshape(c, 4).astype(np.float32) / 127
        n = nb[:, :3] / np.maximum(np.linalg.norm(nb[:, :3], axis=1, keepdims=True), 1e-6)
        p = dict(p=q[:, :3].astype(np.float32) / 30000, n=n, o=np.array(m['o'], np.float32),
                 i=np.frombuffer(b, '<u4' if m['w'] else '<u2', m['t'], o + m['i']).astype(np.uint32).reshape(-1, 3))
        # ocluzia calculata dinainte intra in culoarea varfurilor (blanda, Lumen face restul)
        p['ao'] = .5 + .5 * smooth(0, .85, np.clip(nb[:, 3], 0, 1))
        if m['k']:
            p['uv'] = np.frombuffer(b, '<u2', c * 2, o + m['u']).reshape(c, 2).astype(np.float32) / 65535
        else:
            p['uv'] = np.frombuffer(b, '<i2', c * 2, o + m['u']).reshape(c, 2).astype(np.float32) / 4096
            p['kind'] = q[:, 3].astype(np.int32)
            p['j'] = np.frombuffer(b, 'u1', c * 4, o + m['j']).reshape(c, 4)
            w = np.frombuffer(b, 'u1', c * 4, o + m['wt']).reshape(c, 4).astype(np.float32)
            p['wt'] = w / np.maximum(w.sum(1, keepdims=True), 1)
        parti[m['n']] = p
    return parti, J['bones']


# ---------------------------------------------------------------- scrierea GLB
class Glb:
    def __init__(self):
        self.bin = bytearray()
        self.j = dict(asset=dict(version='2.0', generator='VMAX V10'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[],
                      materials=[], textures=[], images=[], samplers=[dict(wrapS=10497, wrapT=10497, magFilter=9729, minFilter=9987)],
                      accessors=[], bufferViews=[])
        self.tex, self.mat = {}, {}

    def view(self, data, target=None):
        while len(self.bin) % 4:
            self.bin.append(0)
        v = dict(buffer=0, byteOffset=len(self.bin), byteLength=len(data))
        if target:
            v['target'] = target
        self.bin += data
        self.j['bufferViews'].append(v)
        return len(self.j['bufferViews']) - 1

    def acc(self, a, tip, comp, target=34962, minmax=False):
        d = dict(bufferView=self.view(a.tobytes(), target), componentType=comp, count=len(a), type=tip)
        if minmax:
            d.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        self.j['accessors'].append(d)
        return len(self.j['accessors']) - 1

    def textura(self, nume, date):
        if nume not in self.tex:
            self.j['images'].append(dict(name=nume, mimeType='image/jpeg', bufferView=self.view(date)))
            self.j['textures'].append(dict(name=nume, sampler=0, source=len(self.j['images']) - 1))
            self.tex[nume] = len(self.j['textures']) - 1
        return self.tex[nume]

    def material(self, nume, culoare=(1, 1, 1), rug=1.0, met=0.0, c=None, orm=None, nor=None, emis=None, doua=False):
        if nume not in self.mat:
            pbr = dict(baseColorFactor=[float(x) for x in culoare] + [1.0], roughnessFactor=float(rug), metallicFactor=float(met))
            m = dict(name=nume, pbrMetallicRoughness=pbr, doubleSided=doua)
            if c is not None:
                pbr['baseColorTexture'] = dict(index=c)
            if orm is not None:
                pbr['metallicRoughnessTexture'] = dict(index=orm)
                m['occlusionTexture'] = dict(index=orm)
            if nor is not None:
                m['normalTexture'] = dict(index=nor)
            if emis is not None:
                m['emissiveTexture'] = dict(index=emis)
                m['emissiveFactor'] = [1, 1, 1]
            self.j['materials'].append(m)
            self.mat[nume] = len(self.j['materials']) - 1
        return self.mat[nume]

    def primitiva(self, p, tris, mat, muta=(0, 0, 0), skin=False):
        v, inv = np.unique(tris, return_inverse=True)
        ao = p['ao'][v].astype(np.float32)
        at = dict(POSITION=self.acc((p['p'][v] + np.float32(muta)).astype(np.float32), 'VEC3', 5126, minmax=True),
                  NORMAL=self.acc(p['n'][v].astype(np.float32), 'VEC3', 5126),
                  TEXCOORD_0=self.acc(p['uv'][v].astype(np.float32), 'VEC2', 5126),
                  COLOR_0=self.acc(np.stack([ao, ao, ao, np.ones_like(ao)], 1), 'VEC4', 5126))
        if skin:
            at['JOINTS_0'] = self.acc(np.where(p['wt'][v] > 0, p['j'][v], 0).astype(np.uint8), 'VEC4', 5121)
            at['WEIGHTS_0'] = self.acc(p['wt'][v].astype(np.float32), 'VEC4', 5126)
        return dict(attributes=at, indices=self.acc(inv.astype(np.uint32).reshape(-1), 'SCALAR', 5125, 34963), material=mat)

    def model(self, nume, prim, radacina=True, **nod):
        self.j['meshes'].append(dict(name=nume, primitives=prim))
        self.j['nodes'].append(dict(name=nume, mesh=len(self.j['meshes']) - 1, **nod))
        if radacina:
            self.j['scenes'][0]['nodes'].append(len(self.j['nodes']) - 1)

    def scrie(self, nume):
        while len(self.bin) % 4:
            self.bin.append(0)
        self.j['buffers'] = [dict(byteLength=len(self.bin))]
        for k in ('textures', 'images', 'samplers'):
            if not self.j['images']:
                self.j.pop(k, None)
        js = json.dumps(self.j, separators=(',', ':')).encode()
        js += b' ' * (-len(js) % 4)
        with open(os.path.join(OUT, nume), 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(self.bin)))
            f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
            f.write(struct.pack('<II', len(self.bin), 0x004E4942) + bytes(self.bin))
        print(nume, os.path.getsize(os.path.join(OUT, nume)) // 1024, 'KB')


# ---------------------------------------------------------------- materialele pilotului (ca in joc, kart.js)
def materiale_pilot(g):
    acc, hel = hexlin(ACC), hexlin(HEL)

    def tesatura(nume, fisier, factor, tarie):
        c = lin(deschide(fisier + '.webp', 1024)) * factor
        q = deschide(fisier + '_nr.jpg', 1024)
        if fisier == 'knit':
            r = smooth(.05, .25, c[..., 0] / factor - np.maximum(c[..., 1], c[..., 2]) / factor * 1.5)[..., None]
            c = c + r * (acc * c[..., :1] / factor * 1.7 - c)
        orm = np.stack([np.ones(q.shape[:2]), q[..., 2], np.zeros(q.shape[:2])], -1)
        return g.material(nume, c=g.textura(nume + '_C', jpg(srgb(np.maximum(rosu_inchis(c), .006)))), orm=g.textura(nume + '_ORM', jpg(orm)),
                          nor=g.textura(nume + '_N', jpg(relief(q[..., :2], tarie), 95)), doua=True)

    def plin(nume, c, rug, met=0.0):
        c = rosu_inchis(np.asarray(c, np.float32)[None, None])[0, 0]
        return g.material(nume, culoare=np.maximum(c, .006), rug=rug, met=met, doua=True)

    def desen(nume, fisier, rug, casca):
        p = lin(deschide(fisier + '.webp', 1024))
        if casca:
            r = smooth(.1, .4, p[..., 0] - p[..., 1] * 1.5)[..., None]
            w = smooth(.2, .7, p[..., 1])[..., None]
            c = .006 + w * (hel - .006)
            c = c + r * (acc - c)
        else:
            r = smooth(.1, .4, p[..., 0] - np.maximum(p[..., 1], p[..., 2]) * 1.5)[..., None]
            c = p + r * (acc - p)
        return g.material(nume, rug=rug, c=g.textura(nume + '_C', jpg(srgb(np.maximum(rosu_inchis(c), .006)))), doua=True)

    def fa(k):
        if k in (0, 13):
            return tesatura('M_V10_Piele', 'suede', 1.25, 1.2)
        if k == 3:
            return tesatura('M_V10_Flex', 'flex', 1.25, 1.2)
        if k == 6:
            return tesatura('M_V10_Matlasat', 'quilt', 1.25, 1.5)
        if k == 8:
            return tesatura('M_V10_Tricot', 'knit', 1.25, 1.4)
        if k == 1:
            return desen('M_V10_Sigla', 'mark', .56, False)
        if k == 12:
            return desen('M_V10_Casca_Desen', 'print', .21, True)
        if k == 2:
            return plin('M_V10_Accent', acc * .95, .58)
        if k == 4:
            return plin('M_V10_Gri_Deschis', (.55, .55, .55), .6)
        if k == 5:
            return plin('M_V10_Metal', (.325, .344, .379), .29, .8)
        if k == 7:
            return plin('M_V10_Gri', (.194, .194, .194), .82)
        if k == 9:
            return plin('M_V10_Casca', hel, .22)
        if k == 10:
            return plin('M_V10_Viziera', (.010, .014, .022), .07, .4)
        if k == 11:
            return plin('M_V10_Negru_Lucios', (.004, .004, .004), .26)
        raise ValueError('material necunoscut %d' % k)

    return fa


def pe_materiale(g, fa, p, tris, muta=(0, 0, 0), skin=False):
    kind = p['kind'][tris[:, 0]]
    return [g.primitiva(p, tris[kind == k], fa(int(k)), muta, skin) for k in np.unique(kind)]


# ---------------------------------------------------------------- kartul
parti, oase = citeste()
g = Glb()
nor = relief(deschide('kart_n.jpg')[..., :2], .31)
kart = g.material('M_Kart_RSX2', c=g.textura('T_RSX2_BaseColor', jpg(deschide('kart_4k.webp'))), orm=g.textura('T_RSX2_ORM', jpg(deschide('kart_orm.jpg'))),
                  nor=g.textura('T_RSX2_Normal', jpg(nor, 95)), emis=g.textura('T_RSX2_Emissive', jpg(deschide('kart_e.webp'))), met=1.0, doua=True)
for nume, part in (('Kart_Caroserie', 'Root'), ('Kart_Roata_FS', 'Wheel_FL'), ('Kart_Roata_FD', 'Wheel_FR'),
                   ('Kart_Roata_SS', 'Wheel_RL'), ('Kart_Roata_SD', 'Wheel_RR'), ('Kart_Volan', 'Steering')):
    g.model(nume, [g.primitiva(parti[part], parti[part]['i'], kart)])      # varfurile sunt deja fata de pivotul piesei
g.scrie('VMAX_Kart.glb')

# ---------------------------------------------------------------- pilotul
CASCA = next(o['h'] for o in oase if o['n'] == 'Helmet')                   # pivotul castii = PozitieCasca din C++
nume_os = [o['n'].replace('.', '_') for o in oase]
limbs = parti['limbs']
dom = limbs['j'][np.arange(len(limbs['p'])), limbs['wt'].argmax(1)]
picior = np.array([nume_os[k].split('_')[0] in ('Thigh', 'Shin', 'Boot') for k in dom])
tp = picior[limbs['i'][:, 0]]

g = Glb()
fa = materiale_pilot(g)
g.model('Pilot_Trunchi', pe_materiale(g, fa, parti['torso'], parti['torso']['i']))
g.model('Pilot_Picioare', pe_materiale(g, fa, limbs, limbs['i'][tp]))
casca = parti['helmet']
g.model('Pilot_Casca', pe_materiale(g, fa, casca, casca['i'], muta=casca['o'] - np.float32(CASCA)))
g.scrie('VMAX_Pilot_Static.glb')

g = Glb()
fa = materiale_pilot(g)
PARINTE = dict(Chest='Pelvis', Helmet='Chest', Arm='Chest', Forearm='Arm', Hand='Forearm', Thigh='Pelvis', Shin='Thigh', Boot='Shin')
cap = {nume_os[i]: np.array(o['h'], np.float32) for i, o in enumerate(oase)}
for n in nume_os:
    g.j['nodes'].append(dict(name=n))
for i, n in enumerate(nume_os):
    baza, _, parte = n.partition('_')
    if baza in PARINTE:
        par = PARINTE[baza] + ('_' + parte if parte and PARINTE[baza] in ('Arm', 'Forearm', 'Thigh', 'Shin') else '')
        g.j['nodes'][nume_os.index(par)].setdefault('children', []).append(i)
        g.j['nodes'][i]['translation'] = (cap[n] - cap[par]).tolist()
    else:
        g.j['nodes'][i]['translation'] = cap[n].tolist()
g.j['nodes'].append(dict(name='Pilot_Schelet', children=[nume_os.index('Pelvis')]))
g.j['scenes'][0]['nodes'].append(len(g.j['nodes']) - 1)
ibm = np.array([np.eye(4, dtype=np.float32) for _ in nume_os])
for i, n in enumerate(nume_os):
    ibm[i, 3, :3] = -cap[n]                                               # pe coloane, cum cere glTF
g.j['skins'] = [dict(joints=list(range(len(nume_os))), skeleton=nume_os.index('Pelvis'),
                     inverseBindMatrices=g.acc(ibm.reshape(len(nume_os), 16), 'MAT4', 5126, None))]
g.model('Pilot_Brate', pe_materiale(g, fa, limbs, limbs['i'][~tp], skin=True), skin=0)
g.scrie('VMAX_Pilot_Brate.glb')

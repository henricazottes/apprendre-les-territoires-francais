import re, os
from shapely.geometry import Polygon, MultiPolygon
from shapely.ops import unary_union

SRC = 'node_modules/@svg-maps/france.departments/france.departments.svg'
s = open(SRC, encoding='utf-8').read()
paths = re.findall(r'<path\s+id="([^"]+)"\s+aria-label="([^"]+)"\s+d="([^"]+)"', s)

def parse(d):
    toks = re.findall(r'[mzMZ]|-?\d*\.?\d+(?:e-?\d+)?', d)
    rings, cur, x, y, sx, sy, i = [], [], 0.0, 0.0, 0.0, 0.0, 0
    nums = []
    while i < len(toks):
        t = toks[i]
        if t in 'mM':
            if cur: rings.append(cur)
            cur = []; i += 1
            first = True
            while i < len(toks) and toks[i] not in 'mzMZ':
                dx, dy = float(toks[i]), float(toks[i+1]); i += 2
                x, y = x + dx, y + dy
                if first: sx, sy = x, y; first = False
                cur.append((x, y))
        elif t in 'zZ':
            if cur: rings.append(cur)
            cur = []; x, y = sx, sy; i += 1
        else:
            i += 1
    if cur: rings.append(cur)
    return rings

REG = {
 'ARA': '01 03 07 15 26 38 42 43 63 69 73 74', 'BFC': '21 25 39 58 70 71 89 90',
 'BRE': '22 29 35 56', 'CVL': '18 28 36 37 41 45', 'COR': '2A 2B',
 'GES': '08 10 51 52 54 55 57 67 68 88', 'HDF': '02 59 60 62 80',
 'IDF': '75 77 78 91 92 93 94 95', 'NOR': '14 27 50 61 76',
 'NAQ': '16 17 19 23 24 33 40 47 64 79 86 87',
 'OCC': '09 11 12 30 31 32 34 46 48 65 66 81 82', 'PDL': '44 49 53 72 85',
 'PAC': '04 05 06 13 83 84'}
D2R = {c: r for r, cs in REG.items() for c in cs.split()}
REGCOL = {'ARA': '#FFD6A5', 'BFC': '#FDFFB6', 'BRE': '#CAFFBF', 'CVL': '#9BF6FF',
          'COR': '#A0C4FF', 'GES': '#BDB2FF', 'HDF': '#FFC6FF', 'IDF': '#FFADAD',
          'NOR': '#B9FBC0', 'NAQ': '#FBE7C6', 'OCC': '#FFCFD2', 'PDL': '#CFBAF0', 'PAC': '#90DBF4'}
PREF = dict(x.split(':') for x in """01:Bourg-en-Bresse|02:Laon|03:Moulins|04:Digne-les-Bains|05:Gap|06:Nice|07:Privas|08:Charleville-Mézières|09:Foix|10:Troyes|11:Carcassonne|12:Rodez|13:Marseille|14:Caen|15:Aurillac|16:Angoulême|17:La Rochelle|18:Bourges|19:Tulle|2A:Ajaccio|2B:Bastia|21:Dijon|22:Saint-Brieuc|23:Guéret|24:Périgueux|25:Besançon|26:Valence|27:Évreux|28:Chartres|29:Quimper|30:Nîmes|31:Toulouse|32:Auch|33:Bordeaux|34:Montpellier|35:Rennes|36:Châteauroux|37:Tours|38:Grenoble|39:Lons-le-Saunier|40:Mont-de-Marsan|41:Blois|42:Saint-Étienne|43:Le Puy-en-Velay|44:Nantes|45:Orléans|46:Cahors|47:Agen|48:Mende|49:Angers|50:Saint-Lô|51:Châlons-en-Champagne|52:Chaumont|53:Laval|54:Nancy|55:Bar-le-Duc|56:Vannes|57:Metz|58:Nevers|59:Lille|60:Beauvais|61:Alençon|62:Arras|63:Clermont-Ferrand|64:Pau|65:Tarbes|66:Perpignan|67:Strasbourg|68:Colmar|69:Lyon|70:Vesoul|71:Mâcon|72:Le Mans|73:Chambéry|74:Annecy|75:Paris|76:Rouen|77:Melun|78:Versailles|79:Niort|80:Amiens|81:Albi|82:Montauban|83:Toulon|84:Avignon|85:La Roche-sur-Yon|86:Poitiers|87:Limoges|88:Épinal|89:Auxerre|90:Belfort|91:Évry|92:Nanterre|93:Bobigny|94:Créteil|95:Cergy""".split('|'))

DEP = {}
for code, name, d in paths:
    rings = parse(d)
    polys = [Polygon(r).buffer(0) for r in rings if len(r) >= 3]
    geom = unary_union(polys)
    big = max(geom.geoms, key=lambda g: g.area) if isinstance(geom, MultiPolygon) else geom
    p = big.representative_point() if not big.contains(big.centroid) else big.centroid
    DEP[code] = dict(name=name, rings=rings, geom=geom, cx=p.x, cy=p.y, area=geom.area)

def dstr(rings):
    out = []
    for r in rings:
        out.append('M' + ' '.join(f'{x:.1f} {y:.1f}' for x, y in r) + 'Z')
    return ''.join(out)

def geomd(g):
    gs = g.geoms if hasattr(g, 'geoms') else [g]
    return dstr([list(p.exterior.coords) for p in gs if p.area > 2])

REGGEOM = {r: unary_union([DEP[c]['geom'].buffer(0.3) for c in cs.split()]).buffer(-0.3).simplify(0.4) for r, cs in REG.items()}

def esc(t): return t.replace('&', '&amp;')

def svg(fill=lambda c: REGCOL[D2R[c]], stroke='#ffffff', sw=0.8, labels=None, vb=(0, 0, 613, 585),
        regions=False, region_sw=2.2, extra='', dots=False, fs=None, opacity=lambda c: 1, outline_codes=()):
    x0, y0, w, h = vb
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0} {y0} {w} {h}" width="{w*2:.0f}" height="{h*2:.0f}">']
    for c, D in DEP.items():
        op = opacity(c)
        o.append(f'<path d="{dstr(D["rings"])}" fill="{fill(c)}" stroke="{stroke}" stroke-width="{sw}" stroke-linejoin="round"' + (f' opacity="{op}"' if op != 1 else '') + '/>')
    if regions:
        for r, g in REGGEOM.items():
            o.append(f'<path d="{geomd(g)}" fill="none" stroke="#3a2d5c" stroke-width="{region_sw}" stroke-linejoin="round"/>')
    for c in outline_codes:
        o.append(f'<path d="{dstr(DEP[c]["rings"])}" fill="none" stroke="#1d1442" stroke-width="2.2" stroke-linejoin="round"/>')
    if dots:
        for c, D in DEP.items():
            o.append(f'<circle cx="{D["cx"]:.1f}" cy="{D["cy"]+ (3 if labels=="full" else 0):.1f}" r="{1.6 if labels=="full" else 1.1}" fill="#1d1442"/>')
    if labels:
        for c, D in DEP.items():
            if labels == 'num':
                if c in ('75', '92', '93', '94'): continue
                f = fs or 8
                o.append(f'<text x="{D["cx"]:.1f}" y="{D["cy"]+f*0.35:.1f}" font-family="Arial, sans-serif" font-weight="700" font-size="{f}" text-anchor="middle" fill="#1d1442">{c}</text>')
            elif labels == 'full':
                if not (x0 < D['cx'] < x0 + w and y0 < D['cy'] < y0 + h): continue
                o.append(f'<text x="{D["cx"]:.1f}" y="{D["cy"]-4:.1f}" font-family="Arial, sans-serif" font-weight="700" font-size="4.6" text-anchor="middle" fill="#1d1442">{c} · {esc(D["name"])}</text>')
                o.append(f'<text x="{D["cx"]:.1f}" y="{D["cy"]+9:.1f}" font-family="Arial, sans-serif" font-size="3.8" text-anchor="middle" fill="#3a2d5c">{esc(PREF[c])}</text>')
    o.append(extra)
    o.append('</svg>')
    return '\n'.join(o)

def bbox(codes, pad=12):
    g = unary_union([DEP[c]['geom'] for c in codes])
    a, b, c_, d = g.bounds
    return (round(a - pad), round(b - pad), round(c_ - a + 2 * pad), round(d - b + 2 * pad))

os.makedirs('out', exist_ok=True)
def W(n, t): open(f'out/{n}.svg', 'w', encoding='utf-8').write(t)

GREY = '#E6E3EF'
# 1 Explorer: numbers, region colors
W('explorer_numeros', svg(labels='num', regions=True, region_sw=1.4))
# 2 Explorer zoom on Auvergne-Rhone-Alpes area (names + prefectures)
vb = bbox(['69', '42', '01', '38'], pad=26)
W('explorer_zoom', svg(labels='full', regions=True, region_sw=1.6, vb=vb, dots=True, sw=0.6))
# 3 Explorer with 69 selected (fiche)
W('explorer_selection', svg(fill=lambda c: '#FF5D8F' if c == '69' else REGCOL[D2R[c]], opacity=lambda c: 1 if c == '69' else 0.55,
                             regions=True, region_sw=1.4, outline_codes=['69'],
                             extra=f'<circle cx="{DEP["69"]["cx"]:.1f}" cy="{DEP["69"]["cy"]:.1f}" r="3.2" fill="#1d1442" stroke="#fff" stroke-width="1.2"/>'))
# 4 Region selection: Bretagne chosen
W('selection_region', svg(fill=lambda c: '#FFB627' if D2R[c] == 'BRE' else REGCOL[D2R[c]], opacity=lambda c: 1 if D2R[c] == 'BRE' else 0.5,
                           regions=True, region_sw=1.8, sw=0.5))
# 5 Training: lieu as starting point (21 highlighted, no labels)
W('question_lieu_depart', svg(fill=lambda c: '#FF5D8F' if c == '21' else GREY, outline_codes=['21'], sw=0.7))
# 6 Training: answer by clicking map, zoomed on Bretagne + neighbours (region scope)
vb = bbox(REG['BRE'].split() + ['44', '53', '50'], pad=6)
mk = f'<g transform="translate({DEP["35"]["cx"]:.1f},{DEP["35"]["cy"]-2:.1f})"><circle r="5" fill="#FF5D8F" stroke="#fff" stroke-width="1.4"/></g>'
W('question_lieu_reponse', svg(fill=lambda c: '#CAFFBF' if D2R[c] == 'BRE' else GREY, vb=vb, sw=0.9,
                                extra=mk, opacity=lambda c: 1 if D2R[c] == 'BRE' else 0.6))
# 7 Profile: learned / in progress / new
learned = set(REG['BRE'].split() + REG['PDL'].split() + ['75', '92', '93', '94', '69', '13', '33', '59'])
prog = set(REG['NOR'].split() + ['77', '78', '91', '95', '38', '42', '01', '31', '06'])
regress = {'27', '42'}
def pf(c):
    if c in regress: return '#FF9F1C'
    if c in learned: return '#2EC4B6'
    if c in prog: return '#FFD166'
    return GREY
W('profil_carte', svg(fill=pf, regions=True, region_sw=1.2, sw=0.5))
# 8 Paris inset
vb = bbox(['75', '92', '93', '94'], pad=1.5)
inset = svg(fill=lambda c: '#FFADAD' if c in ('75', '92', '93', '94') else '#F4F1FA', vb=vb, sw=0.25)
inset = inset.replace('</svg>', ''.join(
    f'<text x="{DEP[c]["cx"]:.1f}" y="{DEP[c]["cy"]+1:.1f}" font-family="Arial, sans-serif" font-weight="700" font-size="2.8" text-anchor="middle" fill="#1d1442">{c}</text>'
    for c in ('75', '92', '93', '94')) + '</svg>')
W('encart_paris', inset)
# 9 small map for quiz settings: whole France with Occitanie chosen
W('mini_occitanie', svg(fill=lambda c: '#FF5D8F' if D2R[c] == 'OCC' else GREY, sw=0.5, regions=True, region_sw=1))
for f in sorted(os.listdir('out')):
    print(f, os.path.getsize('out/' + f))

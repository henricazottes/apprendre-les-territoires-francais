import gen, re
from gen import *
bre=set(REG['BRE'].split())
xs=[DEP[c]['cx'] for c in bre]; ys=[DEP[c]['cy'] for c in bre]
cx=sum(xs)/len(xs)-5; cy=sum(ys)/len(ys)+45
h=340; w=h*390/640
x0,y0=cx-w/2, cy-h/2
o=[f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0} {y0} {w} {h}" width="390" height="640">',
   f'<rect x="{x0}" y="{y0}" width="{w}" height="{h}" fill="#DDF3FF"/>']
# hors jeu : blanc, sans contour (trait blanc pour masquer les jointures)
for c,D in DEP.items():
    if c in bre: continue
    o.append(f'<path d="{dstr(D["rings"])}" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="0.6" stroke-linejoin="round"/>')
for c in bre:
    col='#FF5D8F' if c=='35' else '#E6E3EF'
    o.append(f'<path d="{dstr(DEP[c]["rings"])}" fill="{col}" stroke="#FFFFFF" stroke-width="0.7" stroke-linejoin="round"/>')
o.append(f'<path d="{geomd(REGGEOM["BRE"])}" fill="none" stroke="#9A94AE" stroke-width="1.4" stroke-linejoin="round"/>')
o.append(f'<path d="{dstr(DEP["35"]["rings"])}" fill="none" stroke="#D6336C" stroke-width="1.4" stroke-linejoin="round"/>')
o.append('</svg>')
open('out/zoomq8.svg','w').write(''.join(o))

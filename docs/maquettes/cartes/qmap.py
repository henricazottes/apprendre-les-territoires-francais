import gen, sys
from gen import *
bre=set(REG['BRE'].split())
def make(out, W, H, sel, hscale, fillc='#FF5D8F', linec='#D6336C'):
    xs=[DEP[c]['cx'] for c in bre]; ys=[DEP[c]['cy'] for c in bre]
    cx=sum(xs)/len(xs)-2; cy=sum(ys)/len(ys)+4
    h=hscale; w=h*W/H
    x0,y0=cx-w/2, cy-h/2
    o=[f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0} {y0} {w} {h}" width="{W}" height="{H}">',
       f'<rect x="{x0}" y="{y0}" width="{w}" height="{h}" fill="#DDF3FF"/>']
    for c,D in DEP.items():
        if c in bre: continue
        o.append(f'<path d="{dstr(D["rings"])}" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="0.6" stroke-linejoin="round"/>')
    for c in bre:
        col=fillc if c==sel else '#E6E3EF'
        o.append(f'<path d="{dstr(DEP[c]["rings"])}" fill="{col}" stroke="#FFFFFF" stroke-width="0.7" stroke-linejoin="round"/>')
    o.append(f'<path d="{geomd(REGGEOM["BRE"])}" fill="none" stroke="#9A94AE" stroke-width="1.4" stroke-linejoin="round"/>')
    if sel: o.append(f'<path d="{dstr(DEP[sel]["rings"])}" fill="none" stroke="{linec}" stroke-width="1.4" stroke-linejoin="round"/>')
    o.append('</svg>')
    open(out,'w').write(''.join(o))
make('out/qcarte_sel.svg',330,300,'35',200)
make('out/qcarte_vide.svg',330,300,None,200)
make('out/qcarte_sel_q.svg',330,300,'35',200,'#FFD166','#B07D00')

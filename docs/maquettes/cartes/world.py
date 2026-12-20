import json, math
exec(open('gen.py').read().split("os.makedirs('out'")[0])
exec(open('geo.py').read().split("import numpy as np")[0].split("exec(open('gen.py')")[1].split('\n',1)[1])
from shapely.geometry import shape, box, Point
from shapely.ops import transform as T2, unary_union
import numpy as np
W=json.load(open('world50.json'))
# world pixel projection
H=844; LAT_T=84; LAT_B=-80
def m(lat): return np.log(np.tan(np.pi/4+np.radians(lat)/2))
k=H/(m(LAT_T)-m(LAT_B)); Wd=2*np.pi*k
def px(lon,lat): return ((np.array(lon)+180)/360*Wd, (m(LAT_T)-m(np.clip(np.array(lat),-85,85)))*k)
def P(g): return T2(lambda x,y: px(x,y), g)
def d_of(g, mn=0.3):
    gs=g.geoms if hasattr(g,'geoms') else [g]
    out=''
    for p in gs:
        if p.geom_type!='Polygon' or p.area<mn: continue
        out+='M'+' '.join(f'{x:.1f} {y:.1f}' for x,y in p.exterior.coords)+'Z'
    return out
OM={'Guadeloupe':('971',-61.5,16.2),'Martinique':('972',-61.0,14.6),'Guyane':('973',-53.2,4.0),'La Réunion':('974',55.5,-21.1),'Mayotte':('976',45.15,-12.8),
    'SPM':('975',-56.3,46.9),'StBarth':('977',-62.83,17.9),'StMartin':('978',-63.05,18.07),'Wallis':('986',-176.2,-13.3),'Polynesie':('987',-149.4,-17.6),'NC':('988',165.6,-21.3)}
DROM_COL='#A0C4FF'; COM_COL='#CDB4DB'
from shapely.affinity import translate
from shapely.geometry import Polygon, MultiPolygon
def fixam(g):
    gs=g.geoms if hasattr(g,'geoms') else [g]
    out=[]
    for p in gs:
        xs=[x for x,y in p.exterior.coords]
        if max(xs)-min(xs)>180:
            q=Polygon([(x+360 if x<0 else x,y) for x,y in p.exterior.coords]).buffer(0)
            out.append(q.intersection(box(-180,-90,180,90)))
            out.append(translate(q.intersection(box(180,-90,540,90)),-360))
        else: out.append(p.buffer(0))
    return unary_union(out)
parts=[f'<rect x="0" y="0" width="{Wd:.0f}" height="{H}" fill="#DDF3FF"/>']
fr_names={'France','St. Pierre and Miquelon','Wallis and Futuna Is.','St-Martin','St-Barthélemy','Fr. Polynesia','New Caledonia'}
for f in W['features']:
    n=f['properties']['name']
    if n=='Antarctica':
        dd=''
        for p in shape(f['geometry']).geoms:
            rings=[list(r.coords) for r in p.interiors] if p.interiors else [list(p.exterior.coords)]
            for cs in rings:
                lons=[c_[0] for c_ in cs]
                if max(lons)-min(lons)>300:
                    cs=sorted(cs,key=lambda t:t[0]) if False else cs
                    # open ring spanning the globe: close along the bottom
                    i=max(range(len(cs)),key=lambda j: abs(cs[j][0]-cs[j-1][0]))
                    cs=cs[i:]+cs[1:i]
                    cs=cs+[(cs[-1][0],-90),(cs[0][0],-90)]
                xs,ys=px([c_[0] for c_ in cs],[c_[1] for c_ in cs])
                dd+='M'+' '.join(f'{x:.1f} {y:.1f}' for x,y in zip(xs,ys))+'Z'
        parts.append(f'<path d="{dd}" fill="#FFFFFF" fill-rule="nonzero"/>')
        continue
    g=fixam(shape(f['geometry']))
    if n=='France':
        g=g.difference(box(-6,41,10,52))  # mainland drawn from departments
        col=DROM_COL
    elif n in fr_names: col=COM_COL
    else: col='#FFFFFF'
    gp=P(g).simplify(0.15)
    dd=d_of(gp, 0.05 if n in fr_names else 0.3)
    if dd: parts.append(f'<path d="{dd}" fill="{col}" stroke="{"#FFFFFF" if col=="#FFFFFF" else col}" stroke-width="{0.6 if col=="#FFFFFF" else 0.8}" stroke-linejoin="round"/>')
# mainland departments: inverse svg->lonlat
def inv(x,y):
    lon=(np.array(x)-b)/a; mm=(np.array(y)-d)/c
    lat=np.degrees(2*np.arctan(np.exp(mm))-np.pi/2)
    return px(lon,lat)
for code,D in DEP.items():
    g=T2(inv, D['geom'])
    parts.append(f'<path d="{d_of(g,0)}" fill="{REGCOL[D2R[code]]}" stroke="{REGCOL[D2R[code]]}" stroke-width="0.4"/>')
# markers + labels
lab=[]
for k_,(code,lon,lat) in OM.items():
    x,y=px(lon,lat)
    col=DROM_COL if code in ('971','972','973','974','976') else COM_COL
    parts.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="7" fill="none" stroke="#2F86C4" stroke-width="1.6"/>')
def label(x,y,t,anchor='start'):
    return f'<text x="{x:.1f}" y="{y:.1f}" font-family="Nunito, Arial, sans-serif" font-weight="800" font-size="10" text-anchor="{anchor}" fill="#1d1442" stroke="#ffffff" stroke-width="3" paint-order="stroke">{t}</text>'
for code,lon,lat,dx,dy,anc in [('973',-53.2,4.0,9,4,'start'),('974',55.5,-21.1,9,4,'start'),('976',45.15,-12.8,-9,4,'end'),('975',-56.3,46.9,9,4,'start'),('986',-176.2,-13.3,9,4,'start'),('987',-149.4,-17.6,9,4,'start'),('988',165.6,-21.3,9,4,'start')]:
    x,y=px(lon,lat); parts.append(label(x+dx,y+dy,code,anc))
x,y=px(-62.5,16.5); parts.append(label(x-11,y-10,'971 · 972','end')); parts.append(label(x-11,y-22,'977 · 978','end'))
svg_out=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {Wd:.0f} {H}" width="{Wd:.0f}" height="{H}">'+'\n'.join(parts)+'</svg>'
open('out/monde.svg','w').write(svg_out)
print(Wd, px(2,46))

import json, math
exec(open('gen.py').read().split("os.makedirs('out'")[0])
from shapely.geometry import shape, box
from shapely.ops import unary_union, transform as shp_transform
eu=json.load(open('eu.json'))
G={f['properties']['name']:shape(f['geometry']).buffer(0) for f in eu}
fr=G['France'].intersection(box(-6,41.2,8.3,52))  # mainland without Corsica
svgmain=unary_union([D['geom'] for c,D in DEP.items() if c not in ('2A','2B')])
def merc(lat): return math.log(math.tan(math.pi/4+math.radians(lat)/2))
def proj(lon,lat,P): a,b,c,d=P; return (a*lon+b, c*merc(lat)+d)
lx0,ly0,lx1,ly1=fr.bounds; sx0,sy0,sx1,sy1=svgmain.bounds
a=(sx1-sx0)/(lx1-lx0); b=sx0-a*lx0
c=(sy1-sy0)/(merc(ly0)-merc(ly1)); d=sy0-c*merc(ly1)
P=(a,b,c,d)
def T(g): return shp_transform(lambda x,y,z=None:(a*x+b, c*math.log(math.tan(math.pi/4+math.radians(y)/2)) if False else None), g)

import numpy as np
def tr(g):
    return shp_transform(lambda x,y: (np.array(x)*a+b, c*np.log(np.tan(np.pi/4+np.radians(np.array(y))/2))+d), g)
def geo_svg(vb, highlight=None, labels='full', sea='#BFE3FA', land='#D3CFDD'):
    x0,y0,w,h=vb
    clip=box(x0-20,y0-20,x0+w+20,y0+h+20)
    parts=[]
    for n,g in G.items():
        if n=='France': 
            g=g.intersection(box(-6,41.2,10,52))  # mainland france under departments
        gp=tr(g.intersection(box(-30,25,40,62))).intersection(clip).simplify(0.25)
        if gp.is_empty: continue
        gs=gp.geoms if hasattr(gp,'geoms') else [gp]
        dd=''.join('M'+' '.join(f'{x:.1f} {y:.1f}' for x,y in p.exterior.coords)+'Z' for p in gs if p.geom_type=='Polygon' and p.area>0.5)
        if dd: parts.append(f'<path d="{dd}" fill="{land}" stroke="#FFFFFF" stroke-width="0.6" stroke-linejoin="round"/>')
    fill=(lambda c: '#FF5D8F' if c==highlight else REGCOL[D2R[c]])
    base=svg(fill=fill, labels=labels, regions=True, region_sw=1.4, vb=vb, dots=True, sw=0.6, outline_codes=[highlight] if highlight else ())
    head,rest=base.split('\n',1)
    return head+f'\n<rect x="{x0-50}" y="{y0-50}" width="{w+100}" height="{h+100}" fill="{sea}"/>\n'+'\n'.join(parts)+'\n'+rest

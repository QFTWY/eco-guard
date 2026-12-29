"""Optional, offline Sense8 plot comparison. No EDA project parsing."""
from pathlib import Path
import sys, json, zipfile, warnings, io, hashlib, itertools
from gerbonara import GerberFile, ExcellonFile
from PIL import Image, ImageChops
from resvg_py import svg_to_bytes

bounds = ((-2, -2), (40, 28))
names = ['GTL','GBL','GTS','GBS','GTP','GTO','GBO','GKO','Through.DRL','Via.DRL']

def load(folder):
    layers = {}
    with zipfile.ZipFile(folder / 'Gerber.zip') as z:
        for n in names:
            entries = [f for f in z.infolist() if f.filename.endswith(n)]
            if len(entries)!=1 or entries[0].file_size>2000000:
                raise ValueError(n)
            data = z.read(entries[0]).decode('utf8')
            parser = ExcellonFile if n.endswith('DRL') else GerberFile
            with warnings.catch_warnings(record=True) as emitted:
                f = parser.from_string(data)
            msg = sorted(set(str(w.message) for w in emitted))
            layers[n] = (f,msg)
    return layers

def svg(f,color):
    return str(f.to_svg(force_bounds=bounds,fg=color,bg='none'))

def render(f):
    data = svg_to_bytes(dpi=96,svg_string=svg(f,'black').replace('width="42mm" height="30mm"','width="3360" height="2400"'),width=3360,background='white',skip_system_fonts=True)
    img=Image.open(io.BytesIO(data)).convert('L')
    if img.size!=(3360,2400) or (f.objects and img.getextrema()[0]==255):
        raise ValueError('blank or incorrectly scaled plot')
    return img

def overlaps(layer):
    # Conservative aperture bounding boxes, intentionally scoped to Sense8.
    results=[]
    if not 1<=len(layer.objects)<=500:
        raise ValueError('unexpected aperture count')
    for a,b in itertools.combinations(layer.objects,2):
        (x,y),(r,t)=a.bounding_box()
        (u,v),(s,w)=b.bounding_box()
        dx,dy=min(r,s)-max(x,u),min(t,w)-max(y,v)
        if dx>0 and dy>0:
            results.append(dict(x=max(x,u),y=max(y,v),width=dx,height=dy))
    return results

def main(run,out):
    if out.exists():
        raise FileExistsError(out)
    out.mkdir(parents=True)
    pre,post = [load(run / name) for name in ('baseline','reopened')]
    report = {}
    for name in names:
        first,last = pre[name][0],post[name][0]
        a,b = render(first),render(last)
        diff = ImageChops.difference(a,b)
        pixels = a.width*a.height - diff.histogram()[0]
        record = dict(before=len(first.objects),after=len(last.objects),changedPixels=pixels,
            boundsMM=last.bounding_box(),warnings=sorted(set(pre[name][1]+post[name][1])),
            beforeSHA256=hashlib.sha256(a.tobytes()).hexdigest(),afterSHA256=hashlib.sha256(b.tobytes()).hexdigest())
        if name in ('GTS','GTP'):
            record['beforeBBoxIntersectionsMM']=overlaps(first)
            record['afterBBoxIntersectionsMM']=overlaps(last)
        report[name] = record
        print(name,record['before'],record['after'],pixels)
        if pixels:
            diff.save(out / (name+'.png'))
    (out/'comparison.json').write_text(json.dumps(dict(boundsMM=bounds,pixelsPerMM=80,layers=report),indent=2),encoding='utf8')
    parts = ['<svg xmlns="http://www.w3.org/2000/svg" width="1680" height="1200" viewBox="-2 -2 42 30">']
    parts.append('<rect x="0" y="0.6" width="38.1" height="25.4" fill="#17474b"/>')
    for layer,color in [('GBL','#4f869c'),('GTL','#49c3ae'),('GTS','#f4c875'),('GTO','#f3f8ee'),('GKO','#7ce0d3'),('Through.DRL','#071721'),('Via.DRL','#071721')]:
        markup=svg(post[layer][0],color)
        parts.append(markup[markup.index('<g '):markup.rindex('</svg>')])
    parts.append('</svg>')
    (out/'layers.png').write_bytes(svg_to_bytes(dpi=96,svg_string=''.join(parts),width=1680,background='#0b202b',skip_system_fonts=True))
    if any(r.get('afterBBoxIntersectionsMM') or r.get('beforeBBoxIntersectionsMM') for r in report.values()):
        sys.exit(3)
    if any(row['changedPixels'] or row['before']!=row['after'] for row in report.values()):
        sys.exit(2)

if __name__=='__main__':
    main(Path(sys.argv[1]),Path(sys.argv[2]))


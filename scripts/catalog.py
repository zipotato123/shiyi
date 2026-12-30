"""Build the standalone local catalog preview. No network or build dependencies."""
import hashlib,json,re,struct,zlib
from pathlib import Path
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED

base=Path(__file__).resolve().parents[1]
ext=base/'catalog'
out=base/'dist'
out.mkdir(exist_ok=True)
tag='shiyi-v'+json.loads((ext/'manifest.json').read_text(encoding='utf8'))['version']
files='manifest.json LICENSE app.css app.mjs core.mjs find.mjs demo.mjs icons.mjs transfer.mjs library.html popup.html popup.mjs 16.png 32.png 48.png 128.png'.split()
def icon(n):
    def chunk(k,data):
        return struct.pack('>I',len(data))+k+data+struct.pack('>I',zlib.crc32(k+data))
    def pixel(x,y):
        if max(0,abs(x-16)-7)**2+max(0,abs(y-16)-7)**2>81:return bytes(4)
        if (5<=x<=27 and (15.5<=y+x/2<=22.5 or 22.9<=y+x/2<=29.9) and 5<y<27 and abs(y-x*.6)<14):
            return bytes([255]*4)
        return bytes([97,89,220,255])
    data=b''.join(b'\0'+b''.join(pixel((x+.5)*32/n,(y+.5)*32/n) for x in range(n)) for y in range(n))
    return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',n,n,8,6,0,0,0))+chunk(b'IDAT',zlib.compress(data))+chunk(b'IEND',b'')
for n in (16,32,48,128):(ext/f'{n}.png').write_bytes(icon(n))
(ext/'LICENSE').write_bytes((base/'LICENSE').read_bytes())
def read(name):return (ext/name).read_text(encoding='utf8')
html=read('library.html').replace('<link rel="stylesheet" href="app.css">','<style>'+read('app.css')+'</style>')
scripts='\n'.join(read(name+'.mjs') for name in ('core','icons','demo','transfer','find','app'))
scripts=re.sub(r'^import .*$', '',scripts,flags=re.M).replace('export ','').replace('const ext=!!globalThis.chrome?.runtime?.id','const ext=false')
html=html.replace('<script type="module" src="app.mjs"></script>','<script type="module">'+scripts+'</script>')
preview=out/'拾遗体验版.html'
preview.write_text(html,encoding='utf8')
def package(name,root,names):
    path=out/(tag+name+'.zip')
    with ZipFile(path,'w') as z:
        for f in sorted(names):
            z.writestr(ZipInfo(f,(2026,1,1,0,0,0)),(root/f).read_bytes(),compress_type=ZIP_DEFLATED)
    with ZipFile(path) as z:assert z.testzip() is None
    return path
binary=package('',ext,files)
source=package('-source',base,['catalog/'+n for n in files]+['LICENSE','README.md','scripts/catalog.py','tests/browser.py','tests/catalog.py','tests/catalog.mjs'])
sums=[]
for p in [binary,source,preview]:
    print(p.name,p.stat().st_size)
    sums.append(hashlib.sha256(p.read_bytes()).hexdigest()+'  '+p.name)
(out/(tag+'-SHA256SUMS.txt')).write_text('\n'.join(sums)+'\n',encoding='utf8',newline='\n')

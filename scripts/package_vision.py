"""Build the optional RapidOCR launcher. Usage: python scripts/package_vision.py cache"""
from pathlib import Path
import hashlib,json,sys
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED
from urllib.request import urlopen
from assistant import inputs,base

cache=Path(sys.argv[1])
cache.mkdir(parents=True,exist_ok=True)
wheel='pip-25.3-py3-none-any.whl'
def obtain(name,url,digest):
    f=cache/name
    if not f.exists():
        with urlopen(url,timeout=180) as r:f.write_bytes(r.read())
    if hashlib.sha256(f.read_bytes()).hexdigest()!=digest:raise ValueError('Invalid '+name)
    return f

runtime=obtain('py.zip',*inputs['py.zip'])
url=None
if not (cache/wheel).exists():
    with urlopen('https://pypi.org/pypi/pip/25.3/json',timeout=45) as r:
        url=next(row['url'] for row in json.load(r)['urls'] if row['filename']==wheel)
pip=obtain(wheel,url,
    '9655943313a94722b7774661c21049070f6bbb0a1516bf02f7c8d5d9201514cd')
version=json.loads((base/'extension/manifest.json').read_text(encoding='utf8'))['version']
dest=base/'dist'/f'shiyi-v{version}-vision-win-x64.zip'
dest.parent.mkdir(exist_ok=True)
with ZipFile(dest,'w') as z:
    def add(name,data):
        info=ZipInfo(name,(2026,1,1,0,0,0))
        info.create_system=3
        info.external_attr=0o100644 << 16
        z.writestr(info,data,compress_type=ZIP_DEFLATED,compresslevel=6)
    for name in ['start-vision.cmd','bridge.py','setup_vision.py','vision.py','画面助手.txt']:
        add(name,(base/'local'/name).read_bytes())
    add('LICENSE',(base/'LICENSE').read_bytes())
    add(wheel,pip.read_bytes())
    with ZipFile(runtime) as src:
        for name in src.namelist():add('runtime/'+name,src.read(name))
with ZipFile(dest) as z:assert z.testzip() is None
print(dest.name,dest.stat().st_size)

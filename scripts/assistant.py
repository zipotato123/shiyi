"""Package the optional Windows x64 assistant from verified upstream files."""
from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import sys
import json

base = Path(__file__).resolve().parents[1]
inputs = {
    "py.zip": ("https://www.python.org/ftp/python/3.14.3/python-3.14.3-embed-amd64.zip",
               "ad4961a479dedbeb7c7d113253f8db1b1935586b73c27488712beec4f2c894e6"),
    "win.zip": ("https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip",
                "ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b"),
    "ggml-base-q5_1.bin": ("https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base-q5_1.bin",
                           "422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898"),
    "LICENSE.cpp": ("https://raw.githubusercontent.com/ggml-org/whisper.cpp/b5907/LICENSE",
                    "94f29bbed6a22c35b992c5c6ebf0e7c92f13b836b90f36f461c9cf2f0f1d010d"),
    "LICENSE.model": ("https://raw.githubusercontent.com/openai/whisper/main/LICENSE",
                      "b5d65a59060e68c4ff940e1eddfa6f94b2d68fdf58ed7f4dd57721c997e35e9d"),
}

def build(folder):
    folder.mkdir(exist_ok=True, parents=True)
    for name,(url,digest) in inputs.items():
        path=folder/name
        if not path.exists():
            with urlopen(url,timeout=180) as response:
                path.write_bytes(response.read())
        if sha256(path.read_bytes()).hexdigest()!=digest:
            raise ValueError("SHA256 mismatch: "+name)
    (base/'dist').mkdir(exist_ok=True)
    version=json.loads((base/'extension/manifest.json').read_text(encoding='utf8'))['version']
    output=base/'dist'/f'shiyi-v{version}-ai-win-x64.zip'
    with ZipFile(output,'w') as z:
        def add(name,data):
            info=ZipInfo(name,(2026,1,1,0,0,0))
            info.create_system=3
            info.external_attr=0o100644 << 16
            z.writestr(info,data,compress_type=ZIP_DEFLATED,compresslevel=6)
        for path in ['bridge.py','start.cmd','使用说明.txt']:
            add(path,(base/'local'/path).read_bytes())
        add('LICENSE',(base/'LICENSE').read_bytes())
        for name in ['LICENSE.cpp','LICENSE.model']:
            add('engine/'+name,(folder/name).read_bytes())
        add('engine/model.bin',(folder/'ggml-base-q5_1.bin').read_bytes())
        with ZipFile(folder/'py.zip') as src:
            for name in src.namelist():
                add('runtime/'+name,src.read(name))
        with ZipFile(folder/'win.zip') as src:
            for path in src.namelist():
                name=Path(path).name
                if name.startswith('ggml') or name in ('whisper.dll','whisper-cli.exe'):
                    add('engine/'+name,src.read(path))
    with ZipFile(output) as z:
        if z.testzip(): raise ValueError('Archive validation failed')
    print(output.name,output.stat().st_size,sha256(output.read_bytes()).hexdigest())

if __name__=='__main__':
    build(Path(sys.argv[1]))

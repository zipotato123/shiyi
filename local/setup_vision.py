"""Install opt-in OCR packages into the assistant folder, never the system interpreter."""
from pathlib import Path
import hashlib
import sys

root=Path(__file__).resolve().parent
wheel=root/'pip-25.3-py3-none-any.whl'
if hashlib.sha256(wheel.read_bytes()).hexdigest()!='9655943313a94722b7774661c21049070f6bbb0a1516bf02f7c8d5d9201514cd':
    raise SystemExit('Invalid pip wheel')
sys.path.insert(0,str(wheel))
from pip._internal.cli.main import main
dest=root/'packages'
ready=dest/'.shiyi-vision-3.10.1'
if not ready.exists():
    print('首次启动需要从 PyPI 安装本机画面识别组件，请保持联网。',flush=True)
    result=main(['--isolated','--disable-pip-version-check','install','--only-binary=:all:',
                 '--target',str(dest),'--upgrade','--no-compile','--no-cache-dir',
                 'rapidocr==3.10.1','onnxruntime==1.32.0'])
    if result:raise SystemExit(result)
    ready.touch()

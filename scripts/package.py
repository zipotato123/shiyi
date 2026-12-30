"""Build deterministic release archives using only the Python standard library."""
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

base = Path(__file__).resolve().parents[1]
ext = base / "extension"
out = base / "dist"
out.mkdir(exist_ok=True)
version = json.loads((ext / "manifest.json").read_text(encoding="utf8"))["version"]
name = "shiyi-v" + version
extension_files = """
manifest.json LICENSE 16.png 32.png 48.png 128.png folio.svg
library.html popup.html style.css backup.mjs capture.mjs editor.mjs
media.mjs studio.mjs transcript.mjs bili.mjs audio.mjs demux.mjs MPL.txt
library.mjs model.mjs popup.mjs storage.mjs transfer.mjs ui.mjs
guide.mjs guide-view.mjs compare.mjs frames.mjs
""".split()
source_files = """
LICENSE README.md CONTRIBUTING.md docs/DATA.md docs/PRIVACY.md docs/TESTS.md
.github/ISSUE_TEMPLATE/bug.md .github/ISSUE_TEMPLATE/feature.md
scripts/assistant.py local/bridge.py local/start.cmd local/使用说明.txt
scripts/package_vision.py local/vision.py local/setup_vision.py local/start-vision.cmd local/画面助手.txt
tests/guide.py tests/guide.test.mjs
tests/video.py tests/player.py tests/upgrade.py tests/transcript.test.mjs
scripts/package.py tests/browser.py tests/performance.mjs tests/model.test.mjs
""".split()
if (ext/"LICENSE").read_bytes() != (base/"LICENSE").read_bytes():
    raise ValueError("LICENSE copies differ")

def package(filename, root, files):
    dest = out / filename
    with ZipFile(dest, "w") as z:
        for path in sorted(files):
            info = ZipInfo(path, (2026, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            z.writestr(info, (root/path).read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)
    with ZipFile(dest) as z:
        if z.testzip() or any(z.read(n) != (root/n).read_bytes() for n in files):
            raise ValueError("Verification failed")
    print(filename, dest.stat().st_size, "bytes")
    return hashlib.sha256(dest.read_bytes()).hexdigest() + "  " + filename

if __name__ == "__main__":
    binary = package(name+".zip", ext, extension_files)
    if (out/(name+".zip")).stat().st_size > 1024*1024:
        raise ValueError("Extension exceeds 1 MiB")
    source = package(name+"-source.zip", base, source_files+["extension/"+n for n in extension_files])
    sums = [binary, source]
    for kind in ("ai","vision"):
        assistant=out/(name+"-"+kind+"-win-x64.zip")
        if assistant.is_file():
            sums.append(hashlib.sha256(assistant.read_bytes()).hexdigest()+"  "+assistant.name)
    (out/(name+"-SHA256SUMS.txt")).write_text("\n".join(sums)+"\n", encoding="ascii", newline="\n")

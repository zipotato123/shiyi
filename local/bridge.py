"""A single-user, loopback-only bridge. Never accepts a file path or a command from a client."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import io
import json
import os
import re
import secrets
import subprocess
import threading
import wave

ROOT = Path(__file__).resolve().parent
ENGINE = ROOT / 'engine'
CLI = ENGINE / ('whisper-cli.exe' if os.name == 'nt' else 'whisper-cli')
MODEL = ENGINE / 'model.bin'
HOST, PORT = '127.0.0.1', 17643
MAX_PCM = 2 * 60 * 60 * 16000 * 2
CODE = secrets.token_hex(6)
LOCK = threading.Lock()


def transcribe(pcm, language):
    audio = io.BytesIO()
    with wave.open(audio, 'wb') as writer:
        writer.setparams((1, 2, 16000, 0, 'NONE', ''))
        writer.writeframes(pcm)
    cmd = [str(CLI), '-m', 'model.bin', '-l', language, '-t', '6',
           '-ml', '16' if language in ('zh','ja') else '54',
           '-np', '-osrt', '-of', '-', '-f', '-']
    result = subprocess.run(cmd, cwd=ENGINE, input=audio.getvalue(), capture_output=True, timeout=3600)
    if result.returncode:
        raise RuntimeError('Check model.bin and CPU dependencies, error '+str(result.returncode))
    return result.stdout.decode('utf8').replace('\r', '').strip()


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(60)

    def log_message(self, *args):
        pass

    def valid(self):
        return (self.headers.get('Host') == f'{HOST}:{PORT}'
                and re.fullmatch(r'chrome-extension://[a-p]{32}', self.headers.get('Origin',''))
                and self.path in ['/pair','/speech'])

    def reply(self, code, **obj):
        data = json.dumps(obj).encode('utf8') if obj else b''
        self.send_response(code)
        if self.valid():
            self.send_header('Access-Control-Allow-Origin', self.headers['Origin'])
            self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS')
            self.send_header('Access-Control-Allow-Headers', 'Content-Type, X-Shiyi-Code, X-Language')
            self.send_header('Access-Control-Allow-Private-Network', 'true')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        self.reply(204 if self.valid() else 403)

    def do_POST(self):
        code = self.headers.get('X-Shiyi-Code', '')
        if not (self.valid() and code.isascii() and secrets.compare_digest(code, CODE)):
            return self.reply(403, error='请核对转写助手窗口里的本次连接码')
        if self.path == '/pair':
            return self.reply(200, ready=True)
        size = self.headers.get('Content-Length','')
        lang = self.headers.get('X-Language')
        if (not re.fullmatch('[0-9]{1,9}',size) or not 16000 <= int(size) <= MAX_PCM
                or int(size)%2 or lang not in ['zh','en','ja','auto']
                or self.headers.get('Content-Type') != 'application/octet-stream'
                or self.headers.get('Transfer-Encoding')):
            return self.reply(400, error='需要 0.5 秒至 2 小时的单声道音频')
        if not LOCK.acquire(blocking=False):
            return self.reply(409, error='助手正在转写另一段音频，请稍后重试')
        try:
            pcm = self.rfile.read(int(size))
            if len(pcm) != int(size):
                return self.reply(400, error='音频传输中断')
            print('Transcribing %.1f seconds on this computer ...' % (len(pcm)/32000), flush=True)
            text = transcribe(pcm,lang)
            print('Done.', flush=True)
            self.reply(200, srt=text)
        except (BrokenPipeError, ConnectionResetError):
            pass
        except (OSError,RuntimeError,subprocess.TimeoutExpired) as e:
            print('Transcription failed:', e, flush=True)
            self.reply(500, error='转写失败，请检查助手窗口和模型，或拆分媒体后重试')
        finally:
            LOCK.release()


class LocalServer(ThreadingHTTPServer):
    # Windows permits multiple listeners with SO_REUSEADDR, confusing pairing.
    allow_reuse_address = os.name != 'nt'


if __name__ == '__main__':
    if not CLI.is_file() or not MODEL.is_file():
        raise SystemExit('Missing engine files. Please extract the entire ZIP.')
    try:
        server = LocalServer((HOST,PORT),Handler)
    except OSError:
        raise SystemExit('Port 17643 is busy. Close the previous assistant before starting a new one.')
    print('Shiyi 0.2.1  |  Whisper local  |  127.0.0.1:17643')
    print('Connection code / 连接码: '+CODE,flush=True)
    print('Keep this window open. Press Ctrl+C to stop.',flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()

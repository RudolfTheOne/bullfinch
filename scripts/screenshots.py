#!/usr/bin/env python3
"""Make the website's pictures of the interface: python3 scripts/screenshots.py

Serves web/ on a free port, opens it in headless Chrome (CHROME=path to use another), drives the interface
through the Chrome DevTools Protocol and writes PNGs at twice the size into site/img/. Then it records in
site/img/made-from.txt a fingerprint of the interface they were made from (every file under web/ but the tests);
scripts/release-check.mjs refuses a release while that fingerprint is not the interface's own.

Every picture starts from the built-in example song (?fresh=1), so the same interface gives the same pictures.
Look at them after a change: a picture can be made without error and still show the wrong thing.
"""
import base64, functools, hashlib, http.server, json, os, shutil, socket, struct, subprocess, sys, tempfile, threading, time, urllib.request

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
WEB, IMG = os.path.join(ROOT, 'web'), os.path.join(ROOT, 'site', 'img')
CHROME = os.environ.get('CHROME') or next((p for p in [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', shutil.which('google-chrome') or '',
    shutil.which('chromium') or '', shutil.which('chromium-browser') or ''] if p and os.path.exists(p)), None)

# ------------------------------------------------------------------ what is pictured
WAIT = 'const w = ms => new Promise(r => setTimeout(r, ms));'
def run(js):  # an async step in the page
    return {'eval': f'(async () => {{ {WAIT} {js} }})()'}
def box(sel, pad=0, max_h=None, dy=0):  # the rectangle of an element
    h = f'Math.min({max_h}, r.height + {2 * pad - dy})' if max_h else f'r.height + {2 * pad - dy}'
    return f'(() => {{ const r = document.querySelector({json.dumps(sel)}).getBoundingClientRect(); return {{ x: r.x - {pad}, y: r.y - {pad} + {dy}, width: r.width + {2 * pad}, height: {h} }}; }})()'
# The side panel with its tabs, at most MAXH high.
SIDE = "(() => { const r = document.querySelector('#sidePanel').getBoundingClientRect(); return { x: r.x - 4, y: r.y - 50, width: r.width + 8, height: Math.min(MAXH, r.height + 50) }; })()"

SESSIONS = [
    # The verse with a chord selected: the whole window, its replacements, the bar under the stage, the stage, scales.
    [
        run("document.querySelector('#stage .gem[data-part=\"body\"][data-idx=\"2\"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); await w(700); document.querySelector('#tip').hidden = true;"),
        {'shot': 'app.png'},
        {'shot': 'pop.png', 'clip': "(() => { const s = document.querySelector('#stageScroll').getBoundingClientRect(), p = document.querySelector('#chordPop').getBoundingClientRect(); return { x: s.x, y: s.y + 60, width: s.width, height: p.bottom - s.y - 50 }; })()"},
        {'shot': 'editor.png', 'clip': box('#editor', 4)},
        run("(await import('/ui/commands.js')).closeGhosts(); await w(500);"),
        {'shot': 'stage.png', 'clip': box('#stageScroll')},
        run("document.querySelector('#modeBtn').click(); await w(500);"),
        {'shot': 'scales.png', 'clip': box('.mode-pop', 10)},
    ],
    # + chord at the end: the suggestions on the stage and in the panel, the palette, patterns, keys, the song map.
    [
        run("(await import('/ui/commands.js')).openAppend(); await w(900); document.querySelector('#tip').hidden = true;"),
        {'shot': 'ghosts.png', 'clip': "(() => { const r = document.querySelector('#stageScroll').getBoundingClientRect(); const g = [...document.querySelectorAll('#stage [data-act=ghost]')].map(e => e.getBoundingClientRect()); const right = Math.max(...g.map(b => b.right)) + 100; const x = r.x + r.width * 0.36; return { x, y: r.y + 90, width: Math.min(r.right, right) - x, height: r.height - 130 }; })()"},
        {'shot': 'suggestions.png', 'clip': SIDE.replace('MAXH', '520')},
        run("document.querySelector('.side-tab[data-tab=\"palette\"]').click(); await w(400); document.querySelector('[data-palview=\"circle\"]').click(); await w(600);"),
        {'shot': 'circle.png', 'clip': SIDE.replace('MAXH', '640')},
        run("(await import('/ui/commands.js')).closeGhosts(); document.querySelector('[data-mainview=\"patterns\"]').click(); await w(600); document.querySelector('[data-kind=\"arp\"]').click(); await w(700);"),
        {'shot': 'patterns.png', 'clip': "(() => { const cols = [...document.querySelectorAll('#patterns .busy-col')].filter(c => c.querySelector('[data-pattern]')); const a = cols[0].getBoundingClientRect(), b = cols[Math.min(2, cols.length - 1)].getBoundingClientRect(); return { x: a.x - 8, y: a.y - 8, width: b.right - a.x + 16, height: Math.min(520, 900 - a.y) }; })()"},
        run("document.querySelector('[data-mainview=\"chords\"]').click(); await w(300); const st = await import('/ui/state.js'); document.querySelector('#keysPill [data-keys=\"toggle\"]').click(); await w(300); st.host.playKey(50, 0.8); st.host.playKey(64, 0.7); await w(500);"),
        {'shot': 'keys.png', 'clip': box('#keysBar')},
        # The clips to drag exist only in the plugin; the picture shows them as the plugin does.
        run("const st = await import('/ui/state.js'), v = await import('/ui/view.js'); st.host.playKey(64, 0); st.host.playKey(50, 0); st.host.isPlugin = true; document.querySelector('#mapBtn').click(); await w(800); v.render(); await w(800);"),
        {'shot': 'map.png', 'clip': box('#sectionMap')},
    ],
    # How the chorus comes in.
    [
        run("(await import('/ui/commands.js')).switchSection(4); await w(500); document.querySelector('.trans-btn').click(); await w(800); document.querySelector('#tip').hidden = true;"),
        {'shot': 'transition.png', 'clip': box('#transPop', 10)},
    ],
    # The piano roll with one chord arranged by hand: the top note of the third one dragged to its highest place.
    [
        run("const so = await import('/engine/song.js'), { S } = await import('/ui/state.js'), { SEMITONE } = await import('/ui/pianoroll.js'); const up = so.voiceSong(S.song)[S.si].body[2].upper, k = up.length - 1, to = so.notePlaces(S.song, S.si, 2, k).at(-1); if (to <= up[k]) throw new Error('the top note cannot go up'); const el = document.querySelector(`#roll [data-idx=\"2\"] [data-voice=\"${k}\"]`), y = el.getBoundingClientRect().y + 4; const send = (on, type, y) => on.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, buttons: 1, clientX: 0, clientY: y })); send(el, 'pointerdown', y); send(document, 'pointermove', y - (to - up[k]) * SEMITONE); send(document, 'pointerup', y); await w(600); (await import('/ui/commands.js')).closeGhosts(); await w(400); if (!S.song.sections[S.si].chords[2].voicing?.locked) throw new Error('nothing was arranged'); document.querySelector('#tip').hidden = true;"),
        {'shot': 'roll.png', 'clip': "(() => { const r = document.querySelector('#roll').getBoundingClientRect(), b = [...document.querySelectorAll('#roll [data-idx]')].map(e => e.getBoundingClientRect()); const x = Math.min(...b.map(c => c.left)) - 90, right = Math.max(...b.map(c => c.right)) + 14; return { x, y: r.y, width: right - x, height: Math.min(r.height, 900 - r.y) }; })()"},
    ],
]

# ------------------------------------------------------------------ the fingerprint
def interface_files():
    out = []
    for d, dirs, files in os.walk(WEB):
        dirs[:] = sorted(x for x in dirs if os.path.join(d, x) != os.path.join(WEB, 'test'))
        out += [os.path.join(d, f) for f in files if not f.startswith('.')]
    return sorted(out, key=lambda p: os.path.relpath(p, WEB).replace(os.sep, '/'))

def fingerprint():
    """sha256 over path, NUL, contents, NUL of every interface file in path order (scripts/release-check.mjs: the same)."""
    h = hashlib.sha256()
    for p in interface_files():
        h.update(os.path.relpath(p, WEB).replace(os.sep, '/').encode() + b'\0')
        with open(p, 'rb') as f: h.update(f.read())
        h.update(b'\0')
    return h.hexdigest()

# ------------------------------------------------------------------ the browser
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store'); super().end_headers()

def free_port():
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); return s.getsockname()[1]

class Page:
    def __init__(self, url, debug_port, profile):
        self.chrome = subprocess.Popen([CHROME, '--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars',
            '--autoplay-policy=no-user-gesture-required', f'--remote-debugging-port={debug_port}', f'--user-data-dir={profile}',
            '--window-size=1440,900', 'about:blank'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(100):
            try: tabs = json.load(urllib.request.urlopen(f'http://127.0.0.1:{debug_port}/json')); break
            except Exception: time.sleep(0.2)
        ws = next(t for t in tabs if t['type'] == 'page')['webSocketDebuggerUrl']
        host, path = ws[len('ws://'):].split('/', 1)
        h, p = host.split(':')
        self.s = socket.create_connection((h, int(p)))
        key = base64.b64encode(os.urandom(16)).decode()
        self.s.send(f'GET /{path} HTTP/1.1\r\nHost: {host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n'.encode())
        self.buf = b''
        while b'\r\n\r\n' not in self.buf: self.buf += self.s.recv(4096)
        self.buf = self.buf.split(b'\r\n\r\n', 1)[1]
        self.id = 0
        self.call('Emulation.setDeviceMetricsOverride', {'width': 1440, 'height': 900, 'deviceScaleFactor': 2, 'mobile': False})
        self.call('Page.navigate', {'url': url})

    def send(self, obj):
        data = json.dumps(obj).encode(); mask = os.urandom(4)
        n = len(data)
        head = bytes([0x81]) + (bytes([0x80 | n]) if n < 126 else bytes([0x80 | 126]) + struct.pack('>H', n) if n < 65536 else bytes([0x80 | 127]) + struct.pack('>Q', n))
        self.s.send(head + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))

    def recv(self):
        def need(k):
            while len(self.buf) < k: self.buf += self.s.recv(1 << 16)
        need(2); n = self.buf[1] & 0x7f; off = 2
        if n == 126: need(4); n = struct.unpack('>H', self.buf[2:4])[0]; off = 4
        elif n == 127: need(10); n = struct.unpack('>Q', self.buf[2:10])[0]; off = 10
        need(off + n); msg = self.buf[off:off + n]; self.buf = self.buf[off + n:]
        return json.loads(msg)

    def call(self, method, params=None):
        self.id += 1; self.send({'id': self.id, 'method': method, 'params': params or {}})
        while True:
            m = self.recv()
            if m.get('id') == self.id:
                if 'error' in m: raise RuntimeError(f'{method}: {m["error"]}')
                return m.get('result', {})

    def eval(self, expr):
        r = self.call('Runtime.evaluate', {'expression': expr, 'returnByValue': True, 'awaitPromise': True})
        if 'exceptionDetails' in r: raise RuntimeError(r['exceptionDetails'].get('exception', {}).get('description', r['exceptionDetails']))
        return r.get('result', {}).get('value')

    def close(self): self.chrome.kill(); self.chrome.wait()

def main():
    if not CHROME: sys.exit('screenshots: Google Chrome or Chromium is needed (CHROME=/path/to/chrome)')
    port = free_port()
    server = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Quiet, directory=WEB))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    made = []
    try:
        for steps in SESSIONS:
            with tempfile.TemporaryDirectory() as profile:
                page = Page(f'http://127.0.0.1:{port}/?fresh=1', free_port(), profile)
                try:
                    for _ in range(100):
                        if page.eval("!!document.querySelector('#stage .gem')"): break
                        time.sleep(0.1)
                    # Moving dashes and glows would be caught at another moment each time: the same interface must give
                    # the same pictures, so nothing moves while they are made.
                    page.eval("document.head.insertAdjacentHTML('beforeend', '<style>*, *::before, *::after { animation: none !important; transition: none !important; }</style>')")
                    time.sleep(1.5)
                    for step in steps:
                        if 'eval' in step: page.eval(step['eval'])
                        else:
                            params = {'format': 'png'}
                            if 'clip' in step: params.update(clip={**page.eval(step['clip']), 'scale': 1})   # within the 1440 × 900 window: a fixed pop-up stays put
                            with open(os.path.join(IMG, step['shot']), 'wb') as f: f.write(base64.b64decode(page.call('Page.captureScreenshot', params)['data']))
                            made.append(step['shot'])
                finally: page.close()
    finally: server.shutdown()
    with open(os.path.join(IMG, 'made-from.txt'), 'w') as f:
        f.write(f'{fingerprint()}\n# The interface these pictures were made from (scripts/screenshots.py); not served.\n')
    print(f'{len(made)} pictures in site/img: {", ".join(made)}')

if __name__ == '__main__': main()

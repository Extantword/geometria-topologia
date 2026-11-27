#!/usr/bin/env python3
"""Sirve una carpeta por HTTPS en la red local (WebXR en el Quest exige HTTPS).

Uso:  python3 servir-https.py [carpeta] [puerto]
Por defecto sirve 3-dimensional-space/examples en el puerto 8443.
"""
import http.server, ssl, subprocess, sys, os, functools, re

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(here, '3-dimensional-space', 'examples')
port = int(sys.argv[2]) if len(sys.argv) > 2 else 8443
cert_dir = os.path.join(here, '.cert')
cert, key = os.path.join(cert_dir, 'cert.pem'), os.path.join(cert_dir, 'key.pem')
if not os.path.exists(cert):
    os.makedirs(cert_dir, exist_ok=True)
    subprocess.run(['openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '825',
                    '-subj', '/CN=localhost', '-keyout', key, '-out', cert], check=True)

class Handler(http.server.SimpleHTTPRequestHandler):
    # "/" opens the scene menu (escenas.html) when there is one; the original index stays at /index.html
    def do_GET(self):
        if self.path in ('/', '') and os.path.exists(os.path.join(root, 'escenas.html')):
            self.send_response(302); self.send_header('Location', '/escenas.html'); self.end_headers(); return
        path = self.path.split('?')[0]
        if path == '/perf-vr.js':
            return self.send_file(os.path.join(here, 'perf-vr.js'), 'text/javascript')
        local = os.path.join(root, path.lstrip('/'))
        if path.endswith('.html') and os.path.isfile(local):
            with open(local, encoding='utf-8', errors='replace') as f:
                page = f.read()
            m = re.search(r'<script[^>]*type="importmap"[^>]*>.*?</script>', page, re.S)
            if m and '"3ds"' in m.group(0):
                # performance patches run before the scene's own module
                page = page[:m.end()] + '\n<script type="module" src="/perf-vr.js"></script>' + page[m.end():]
            return self.send_bytes(page.encode('utf-8'), 'text/html; charset=utf-8')
        super().do_GET()

    def send_bytes(self, data, ctype):
        self.send_response(200)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-cache')
        self.end_headers()
        self.wfile.write(data)

    def send_file(self, file, ctype):
        with open(file, 'rb') as f:
            self.send_bytes(f.read(), ctype)

handler = functools.partial(Handler, directory=root)
httpd = http.server.ThreadingHTTPServer(('0.0.0.0', port), handler)
ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
ctx.load_cert_chain(cert, key)
httpd.socket = ctx.wrap_socket(httpd.socket, server_side=True)
print(f'Sirviendo {root}\n  Menú de escenas: https://<IP-del-PC>:{port}/   (en el PC: https://localhost:{port}/)')
httpd.serve_forever()

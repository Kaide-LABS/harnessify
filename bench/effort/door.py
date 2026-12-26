#!/usr/bin/env python3
"""The one door of the sandbox: a CONNECT proxy on a unix socket that lets through api.anthropic.com:443 and nothing else."""
import sys, os, socket, threading
ALLOWED = 'api.anthropic.com:443'
def pump(a, b):
    try:
        while (d := a.recv(65536)): b.sendall(d)
    except OSError: pass
    for s in (a, b):
        try: s.shutdown(socket.SHUT_RDWR)
        except OSError: pass
def serve(c):
    h = b''
    while b'\r\n\r\n' not in h:
        d = c.recv(4096)
        if not d: return c.close()
        h += d
    p = h.split(b'\r\n')[0].decode('latin1').split()
    if len(p) < 2 or p[0] != 'CONNECT' or p[1] != ALLOWED:
        print('refused', p[:2], flush=True); c.sendall(b'HTTP/1.1 403 Forbidden\r\n\r\n'); return c.close()
    try: u = socket.create_connection(('api.anthropic.com', 443), 30); u.settimeout(None)
    except OSError as e: print('no connection', e, flush=True); c.sendall(b'HTTP/1.1 502 Bad Gateway\r\n\r\n'); return c.close()
    c.sendall(b'HTTP/1.1 200 OK\r\n\r\n')
    threading.Thread(target=pump, args=(u, c), daemon=True).start(); pump(c, u)
path = sys.argv[1]
if os.path.exists(path): os.unlink(path)
s = socket.socket(socket.AF_UNIX); s.bind(path); s.listen(128)
while True: threading.Thread(target=serve, args=(s.accept()[0],), daemon=True).start()

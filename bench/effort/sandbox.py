#!/usr/bin/env python3
"""Runs one command on a work folder with the repositories, the session records and the network out of reach.
  sandbox.py [--api SOCKET] [--keep HOSTDIR=INSIDE ...] WORKDIR -- COMMAND...
The command sees the work folder as /home/user/work, an empty home and an empty /tmp. No network but the
loopback; with --api a door that leads to api.anthropic.com:443 only (see door.py)."""
import os, sys, socket, struct, fcntl, threading, subprocess, signal

def relay(a, b):
    try:
        while (d := a.recv(65536)): b.sendall(d)
    except OSError: pass
    for s in (a, b):
        try: s.shutdown(socket.SHUT_RDWR)
        except OSError: pass

def inside(api, keeps, work, cmd):
    m = lambda *a: subprocess.run(['mount', *a], check=True)
    m('--make-rprivate', '/')
    # everything needed from hidden places is first bound to a place that stays
    os.makedirs('/mnt/sb', exist_ok=True); m('-t', 'tmpfs', 'tmpfs', '/mnt/sb')
    held = []
    for i, (src, dst) in enumerate([(work, '/home/user/work'), *keeps]):
        p = f'/mnt/sb/{i}'; os.mkdir(p); m('--bind', src, p); held.append((p, dst))
    if api:
        os.mkdir('/mnt/sb/api'); m('--bind', os.path.dirname(api), '/mnt/sb/api')
    for d in ('/home/user', '/tmp', '/var/tmp', '/root/.claude', '/dev/shm'):
        if os.path.isdir(d): m('-t', 'tmpfs', '-o', 'mode=1777', 'tmpfs', d)
    for p, dst in held:
        os.makedirs(dst, exist_ok=True); m('--bind', p, dst)
    os.makedirs('/tmp/home', exist_ok=True)
    s = socket.socket(); r = struct.pack('16sH14s', b'lo', 0x1 | 0x40, b''); fcntl.ioctl(s, 0x8914, r)
    env = {'PATH': '/opt/node22/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', 'HOME': '/tmp/home', 'LANG': 'C.UTF-8',
           'TERM': 'dumb', 'SHELL': '/bin/bash', 'USER': 'root', 'GIT_AUTHOR_NAME': 'dev', 'GIT_AUTHOR_EMAIL': 'dev@example.invalid',
           'GIT_COMMITTER_NAME': 'dev', 'GIT_COMMITTER_EMAIL': 'dev@example.invalid'}
    if api:
        srv = socket.socket(); srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); srv.bind(('127.0.0.1', 3128)); srv.listen(64)
        def loop():
            while True:
                c, _ = srv.accept()
                u = socket.socket(socket.AF_UNIX)
                try: u.connect('/mnt/sb/api/' + os.path.basename(api))
                except OSError: c.close(); continue
                threading.Thread(target=relay, args=(c, u), daemon=True).start()
                threading.Thread(target=relay, args=(u, c), daemon=True).start()
        threading.Thread(target=loop, daemon=True).start()
        env.update(HTTPS_PROXY='http://127.0.0.1:3128', DISABLE_AUTOUPDATER='1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC='1')
    p = subprocess.Popen(['setpriv', '--bounding-set', '-sys_admin,-sys_ptrace', '--inh-caps', '-all', *cmd], cwd='/home/user/work', env=env)
    signal.signal(signal.SIGTERM, lambda *_: os._exit(143))
    while True:  # first process of its own process space: also collects orphans, as an init does
        pid, st = os.wait()
        if pid == p.pid: sys.stdout.flush(); os._exit(os.waitstatus_to_exitcode(st) % 256)

a = sys.argv[1:]
if a[0] == '--inside':
    import json; inside(*json.loads(a[1]))
api = None; keeps = []
while a[0].startswith('--'):
    if a[0] == '--api': api = os.path.abspath(a[1])
    elif a[0] == '--keep': s, d = a[1].split('='); keeps.append((os.path.abspath(s), d))
    a = a[2:]
import json
work = os.path.abspath(a[0]); assert a[1] == '--'
os.execvp('unshare', ['unshare', '--mount', '--pid', '--net', '--ipc', '--fork', '--kill-child', '--mount-proc',
                      sys.executable, os.path.abspath(__file__), '--inside', json.dumps([api, keeps, work, a[2:]])])

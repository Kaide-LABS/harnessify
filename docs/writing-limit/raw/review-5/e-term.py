# The same in the terminal form of Claude Code: what a person sees. Usage: e-term.py <url> <home> <dir> <seconds> <text...>
import os, pty, sys, time, select, re, struct, fcntl, termios, signal
url, home, d, secs = sys.argv[1:5]; texts = sys.argv[5:]
env = {k: v for k, v in os.environ.items() if k == "PATH"}
env.update(HOME=home, ANTHROPIC_BASE_URL=url, ANTHROPIC_API_KEY="none", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC="1", HTTPS_PROXY="http://127.0.0.1:9", HTTP_PROXY="http://127.0.0.1:9", NO_PROXY="127.0.0.1", TERM="xterm-256color")
pid, fd = pty.fork()
if pid == 0:
    os.chdir(d); os.execvpe("claude", ["claude", "--permission-mode", "acceptEdits"], env)
fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack("HHHH", 60, 150, 0, 0))
out = b""
def read(t):
    global out
    end = time.time() + t
    while time.time() < end:
        r, _, _ = select.select([fd], [], [], 0.2)
        if r:
            try: out += os.read(fd, 65536)
            except OSError: return
read(4)
for t in texts:
    if t.startswith("key:"): os.write(fd, {"enter": b"\r", "down": b"\x1b[B", "up": b"\x1b[A"}[t[4:]])
    elif t.startswith("wait:"): read(float(t[5:]))
    else: os.write(fd, t.encode()); read(0.5); os.write(fd, b"\r")
    read(1)
read(float(secs))
os.kill(pid, signal.SIGTERM); os.waitpid(pid, 0)
s = out.decode("utf8", "replace")
s = re.sub(r"\x1b\[(\d*)C", " ", s); s = re.sub(r"\x1b\[[0-9;?<>=]*[A-Za-z]", "\n", s); s = re.sub(r"\x1b\][^\x07]*\x07", "", s)
print("\n".join(dict.fromkeys(l.strip() for l in s.split("\n") if l.strip() and len(l.strip()) > 3)))

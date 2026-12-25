# Finding 9: does host-test.sh clean up when it is stopped (Ctrl-C: the whole group; or the end of the session)?
# Usage: python3 stop.py <host-test.sh> <new empty folder>       Only processes started here are stopped.
import os, signal, subprocess, sys, time

for sig in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP):
    p = subprocess.Popen(["sh", sys.argv[1], "sleep", "15"], env={**os.environ, "TMPDIR": sys.argv[2]}, start_new_session=True)
    for _ in range(50):
        time.sleep(0.1)
        if os.listdir(sys.argv[2]):
            break
    time.sleep(1.5)
    during = len(os.listdir(sys.argv[2]))
    os.killpg(p.pid, sig)
    code = p.wait(20)
    print(sig.name, "folders while it ran:", during, "| after:", len(os.listdir(sys.argv[2])), "| exit", code)

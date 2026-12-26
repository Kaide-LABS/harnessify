#!/bin/sh
# Runs claude.test.ts in a network of its own that has no way out, so that Claude Code can reach nobody but the listener of the test. Linux only; needs root (or sudo) for that.
set -e
here=$(cd "$(dirname "$0")" && pwd)
# without it every test would be skipped, and the job would be green for nothing
if [ ! -e "$ADAPT_CLAUDE" ]; then echo "ADAPT_CLAUDE has to name the program of Claude Code" >&2; exit 1; fi
# by name, because sudo does not hand on the other variables everywhere
if [ "$(id -u)" != 0 ]; then exec sudo env "PATH=$PATH" "ADAPT_CLAUDE=$ADAPT_CLAUDE" sh "$0"; fi
if [ "$ADAPT_INSIDE" != $$ ]; then ADAPT_INSIDE=$$ exec unshare -n sh "$0"; fi
ip link set lo up 2>/dev/null || python3 -c 'import fcntl,socket,struct; s=socket.socket(); fcntl.ioctl(s,0x8914,struct.pack("16sH22x",b"lo",0x49))'
exec node --no-warnings --test --test-reporter=spec "$here/claude.test.ts" "$here/../layer/servers.claude.test.ts"

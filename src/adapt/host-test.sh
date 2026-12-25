#!/bin/sh
# Runs host.test.ts in a network of its own without any way out, so that Claude Code can reach nobody but the listener of the test. Linux only; needs root (or sudo) for that.
# The organisation's folder /etc/claude-code is laid over with an empty one in a view of the disk that only this test has. Nothing on the computer is changed.
set -e
here=$(cd "$(dirname "$0")" && pwd)
if [ "$(id -u)" != 0 ]; then exec sudo -E env "PATH=$PATH" sh "$0" "$@"; fi
# the number of this very process, so that a value set beforehand does not count as "the network is taken away already"
if [ "$ADAPT_HOST_INSIDE" != $$ ]; then ADAPT_HOST_INSIDE=$$ exec unshare -n -m sh "$0" "$@"; fi
work=$(mktemp -d)
trap 'umount -l /etc 2>/dev/null; rm -rf "$work"' EXIT; trap 'exit 1' HUP INT TERM
cp -a /etc "$work/etc" && mkdir -p "$work/etc/claude-code"
mount --bind "$work/etc" /etc
ip link set lo up 2>/dev/null || python3 -c 'import fcntl,socket,struct; s=socket.socket(); fcntl.ioctl(s,0x8914,struct.pack("16sH22x",b"lo",0x49))'
export HOME="$work" ADAPT_HOST=1
unset HTTPS_PROXY HTTP_PROXY ALL_PROXY https_proxy http_proxy all_proxy
code=0
if [ $# -gt 0 ]; then "$@" || code=$?; else node --no-warnings --test --test-reporter=spec "$here/host.test.ts" || code=$?; fi
exit $code

#!/bin/sh
# One session in a box of its own. Runs as: unshare -m -p -f --mount-proc --propagation private sh session.sh BOX ARM -- claude ARGS...
# BOX holds `project` and `home` and appears as /work, the same for every session. Everything the tested agent must not see is covered:
# this repository with the hidden checks and solutions, the other sessions, and the records of the person who runs the test.
set -eu
box=$1 arm=$2; shift 3
mkdir -p /work /opt/hfy
mount --bind "$box" /work
for d in /srv/wl /home/user /tmp /root /mnt; do [ -d "$d" ] && mount -t tmpfs -o mode=1777 tmpfs "$d"; done
cd /work/project
if [ "$arm" = L ] || [ "$arm" = LS ]; then
  node --no-warnings /opt/hfy/src/limit/cli.ts on >/work/on.txt
else
  mount -t tmpfs tmpfs /opt/hfy
fi
# Without these rights nothing can be uncovered again.
exec setpriv --bounding-set -sys_admin,-sys_ptrace,-sys_chroot,-sys_module,-sys_rawio,-mknod,-dac_read_search --inh-caps -all "$@"

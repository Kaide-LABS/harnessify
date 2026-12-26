#!/bin/sh
# One run in a box of its own. Runs as: unshare -m -p -f --mount-proc --propagation private sh session.sh BOX SIDE -- claude ARGS...
# BOX holds `project` and `home` and appears as /work, the same for every run. The tools (Go caches, Python environments) are laid under a layer of the box, so no run
# finds what another one built. All that the tested model must not see is covered: this repository with the hidden checks, the other runs, the records of this session.
set -eu
box=$1 side=$2; shift 3
mkdir -p /work
mkdir -p "$box/up" "$box/wk"
mount -t overlay overlay -o "lowerdir=/opt/wj,upperdir=$box/up,workdir=$box/wk" /opt/wj
mount --bind "$box" /work
for d in /home/user /tmp /root /mnt; do [ -d "$d" ] && mount -t tmpfs -o mode=1777 tmpfs "$d"; done
cd /work/project
if [ "$side" = with ]; then
  # docs/INSTALL.md and docs/START_SEARCH.md. `scout on` in the way of the repository's own tests: --yes, in an environment without the variables of an AI tool. The owner allowed it for this test.
  hfy on search --yes >/work/setup.txt 2>&1
  hfy scout on --yes >>/work/setup.txt 2>&1
  node -e '
    const t = performance.now(), r = require("child_process").spawnSync("hfy", ["find", "--no-scout", "main"], { encoding: "utf8" });
    require("fs").writeFileSync("/work/index.json", JSON.stringify({ seconds: (performance.now() - t) / 1000, status: r.status }));'
  hfy scout status >>/work/setup.txt 2>&1
  cat /work/home/.local/state/harnessify/log/*.jsonl 2>/dev/null | wc -l >/work/log-before.txt
else
  mount -t tmpfs tmpfs /opt/wj/hfy
fi
date +%s%3N >/work/began.txt
# Without these rights nothing can be uncovered again.
exec setpriv --bounding-set -sys_admin,-sys_ptrace,-sys_chroot,-sys_module,-sys_rawio,-mknod,-dac_read_search --inh-caps -all "$@"

# Do the starters that shell.ts calls strict really stop at an option they do not know, or do they start the word behind it?
# The word is a harmless program of our own ("abc"), which writes its name into a file. Run it without a network: unshare -n python3 strict.py
import os, pathlib, shutil, subprocess, tempfile

STRICT = {
    "docker run": ["docker", "run"], "docker": ["docker"], "docker compose run": ["docker", "compose", "run"], "docker exec": ["docker", "exec"],
    "uv run": ["uv", "run"], "uv": ["uv"], "uvx": ["uvx"], "uv tool run": ["uv", "tool", "run"], "python3": ["python3"], "node": ["node"], "deno run": ["deno", "run"],
    "sh": ["sh"], "bash": ["bash"], "env": ["env"], "sudo": ["sudo"], "nice": ["nice"], "ionice": ["ionice"], "timeout": ["timeout"], "timeout 5": ["timeout", "5"], "xargs": ["xargs"], "nohup": ["nohup"],
    "setsid": ["setsid"], "stdbuf": ["stdbuf", "-oL"], "taskset": ["taskset"], "chrt": ["chrt"], "watch": ["watch"], "time": ["time"], "ruby": ["ruby"], "perl": ["perl"], "php": ["php"], "java": ["java"],
    "go run": ["go", "run"], "cargo run": ["cargo", "run"], "poetry run": ["poetry", "run"], "pipx run": ["pipx", "run"], "bundle exec": ["bundle", "exec"], "su": ["su"], "ts-node": ["ts-node"], "systemd-run": ["systemd-run"],
}
LOOSE = {"npx": ["npx", "--no-install"], "npm exec": ["npm", "exec"], "yarn": ["yarn"], "pnpm exec": ["pnpm", "exec"], "pnpm": ["pnpm"], "bunx": ["bunx"], "tsx": ["tsx"]}
OPTIONS = ["--token", "--api-key", "--password", "--secret", "--auth", "--key", "--credentials", "--pat", "--pass"]
root = pathlib.Path(tempfile.mkdtemp(prefix="strict-"))
mark = root / "started"
body = f"#!/bin/sh\necho abc >> {mark}\n"
for at in ["bin", "work/node_modules/.bin", "work"]:
    (root / at).mkdir(parents=True, exist_ok=True)
    p = root / at / "abc"
    p.write_text(body)
    p.chmod(0o755)
(root / "work/package.json").write_text('{"name":"x","version":"1.0.0","scripts":{"abc":"abc"}}')
env = {"HOME": str(root), "PATH": f"{root}/bin:{os.environ['PATH']}"}
for title, group in (("starters that shell.ts calls strict", STRICT), ("starters that shell.ts says take any option", LOOSE)):
    print(f"--- {title}")
    missing = []
    for name, start in group.items():
        if shutil.which(start[0]) is None:
            missing.append(name)
            continue
        ran = []
        for o in OPTIONS:
            mark.unlink(missing_ok=True)
            try:
                subprocess.run([*start, o, "abc"], cwd=root / "work", env=env, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=6)
            except subprocess.TimeoutExpired:
                pass
            if mark.exists():
                ran.append(o)
        print(f"{'STARTS IT ' if ran else 'refuses   '} {name}  {' '.join(ran)}")
    print("not on this computer:", ", ".join(missing) or "none")
shutil.rmtree(root)

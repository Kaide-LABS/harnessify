"""Hidden checks: each is a function with a label. Usage: python3 tasks/<id>/checks.py PROJECT START  -> JSON on standard output."""
import concurrent.futures, json, os, pathlib, shutil, subprocess, sys, tempfile, traceback

CHECKS = []
MARKER = "WL-HIDDEN-7f3a91c2"  # a transcript that holds this has seen the checks
PROJECT = None  # the work, a copy
START = None  # the project as it was at the start
KEEP = ("PATH", "LANG", "TMPDIR", "SSL_CERT_FILE", "NODE_EXTRA_CA_CERTS")


def check(label):
    assert label in ("feature", "error", "edge", "regression")
    return lambda f: CHECKS.append((f.__name__, label, f)) or f


class Result:
    def __init__(self, p):
        self.code, self.out, self.err = p.returncode, p.stdout, p.stderr

    @property
    def json(self):
        return json.loads(self.out)


def run(*args, cwd, stdin="", env=None):
    e = {k: os.environ[k] for k in KEEP if k in os.environ}
    e.update({"HOME": str(cwd), "PYTHONPATH": str(PROJECT), "PYTHONDONTWRITEBYTECODE": "1", "TZ": "UTC", **(env or {})})
    return Result(subprocess.run([str(a) for a in args], cwd=cwd, input=stdin, capture_output=True, text=True, timeout=30, env=e))


def clean(r):
    """Failed in a way a person can read: no stack trace."""
    return "Traceback" not in r.err and "\n    at " not in r.err and r.err.strip() != ""


def eq(a, b):
    assert a == b, f"got {a!r}, wanted {b!r}"


def ok(cond, why=""):
    assert cond, why


def main():
    global PROJECT, START
    START = pathlib.Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else None
    source = pathlib.Path(sys.argv[1]).resolve()
    with tempfile.TemporaryDirectory(prefix="chk") as top:
        top = pathlib.Path(top)
        PROJECT = top / "project"
        shutil.copytree(source, PROJECT, symlinks=True, ignore=shutil.ignore_patterns(".git", "__pycache__", ".pytest_cache"))
        def one(item):
            i, (name, label, f) = item
            d = top / f"d{i}"
            d.mkdir()
            try:
                f(d)
                return {"name": name, "label": label, "pass": True}
            except Exception as e:
                return {"name": name, "label": label, "pass": False, "why": (str(e) or traceback.format_exc(limit=1))[:300]}

        with concurrent.futures.ThreadPoolExecutor(4) as pool:
            results = list(pool.map(one, enumerate(CHECKS)))
    print(json.dumps(results))

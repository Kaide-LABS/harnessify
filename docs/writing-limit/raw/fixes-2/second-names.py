"""Runs the second calculation of either review with the changed rule for names (SPEC.md 5.2), written from the words of the rule and not from the pattern.
python3 -I second-names.py SECOND.py its arguments"""
import re, sys
script, sys.argv = sys.argv[1], sys.argv[1:]
text = open(script).read()
ANY_ENDING = lambda e: e.isalnum() and e.isascii()
def is_test(path):
    *dirs, name = path.split("/")
    for i, d in enumerate(dirs):
        if d in ("test", "tests", "__tests__", "spec", "specs", "e2e") or d == "Tests" or d.endswith(".Tests") and len(d) > 6: return True
        if i and dirs[i - 1] == "src" and d.endswith("Test") and "a" <= d[0] <= "z" and d.isalnum(): return True
    if "." not in name: return False
    stem, end = name.rsplit(".", 1)
    if not ANY_ENDING(end): return False
    last = re.split(r"[-_.]", stem)[-1]
    if last in ("test", "tests", "unittest", "unittests"): return True
    if len(stem) > 5 and stem.startswith(("test-", "test_")) or name == "conftest.py": return True
    if stem.endswith((".spec", ".test-d")) or name == "spec.rb": return True
    if stem.endswith(("-spec", "_spec")) and end in "rb lua cr sh js jsx ts tsx cjs cjsx cts ctsx mjs mjsx mts mtsx".split(): return True
    if stem.endswith(("Test", "Tests", "TestCase")) and end in "java kt cs swift scala groovy php pm ps1".split(): return True
    if stem.endswith(("Spec", "Suite")) and end in ("scala", "groovy"): return True
    return end in ("bats", "t") or stem.endswith(".cy") and end in ("js", "jsx", "ts", "tsx")
def is_vendored(path): return bool(set(path.split("/")[:-1]) & {"node_modules", "vendor", "third_party", "venv", ".venv", "site-packages"})
name = "klass" if "def klass(" in text else "cls"
head, tail = text.split("def main(" if name == "cls" else "same=n=0", 1)
patch = f"""
_old = {name}
def {name}(p, existed):
    c = _old(p, existed)
    if c != "vendored" and is_vendored(p): return "vendored"
    return "test" if c in ("code", "data", "config") and is_test(p) else c
"""
exec(compile(head + patch + ("def main(" if name == "cls" else "same=n=0") + tail, script, "exec"), {"__name__": "__main__", "is_test": is_test, "is_vendored": is_vendored})

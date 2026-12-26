"""Splits the 12 projects into a part to develop on and a part that is scored once at the end. Run before any experiment.
Strata: size and question set. In each stratum the order is that of sha256("find-80:" + project); the first ones are held back.
actual goes to the development part without a draw: docs/results/FIND_MISSES.md describes its misses one by one."""
import hashlib
key = lambda p: hashlib.sha256(("find-80:" + p).encode()).hexdigest()
strata = [(["fd", "sqlite-utils"], 1), (["jsoup", "miniflux", "lobsters"], 2), (["fineract", "medplum"], 1), (["atuin", "ntfy", "kanboard", "livebook"], 2)]
held = [p for s, n in strata for p in sorted(s, key=key)[:n]]
dev = ["actual"] + [p for s, n in strata for p in sorted(s, key=key)[n:]]
print("develop:", *dev); print("held back:", *held)

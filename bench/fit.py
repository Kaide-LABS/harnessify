#!/usr/bin/env python3
"""Fits the ranking model (logistic regression, L2) on the dump of bench/features.ts and tests it with one repo group left out at a time.
   python3 -I bench/fit.py features.json [--drop a,b] [--l2 3] [--print]      needs numpy
Every number under "left out" comes from a model that never saw that repo group. Groups: osa, mizan (hms and mizan), express, caddy, django."""
import json, sys
import numpy as np
A = sys.argv[1:]
opt = lambda n, d: A[A.index('--' + n) + 1] if '--' + n in A else d
D = json.load(open(A[0])); F = D['features']; Q = D['questions']
drop = set(filter(None, opt('drop', '').split(','))); only = set(filter(None, opt('only', '').split(',')))
keep = [i for i, f in enumerate(F) if f not in drop and (not only or f in only)]
L2 = float(opt('l2', '3')); ALPHA = float(opt('alpha', '0')); NEG = '--neg' in A
CUTS = [1000, 1500, 2000, 3000, 4000, 8000]
for q in Q:
    c = q['cands']; E = q['expect']
    q['X'] = np.array([[x['x'][i] for i in keep] for x in c], float).reshape(len(c), len(keep))
    q['over'] = np.array([x['over'] for x in c], float).reshape(len(c), len(E))
    q['tok'] = np.array([x['tokens'] for x in c], float); q['good'] = np.array([x['good'] for x in c], float)
    ln = np.array([x['end'] - x['start'] + 1 for x in c], float)
    q['y'] = np.array([any(o >= .5 * min(l, e) and o > 0 for o, e in zip(row, E)) for row, l in zip(q['over'], ln)], float) if E else np.zeros(len(c))
pos = [q for q in Q if q['expect']]; neg = [q for q in Q if not q['expect']]
def fit(qs):
    X = np.vstack([q['X'] for q in qs]); y = np.concatenate([q['y'] for q in qs])
    X1 = np.hstack([X, np.ones((len(X), 1))]); w = np.zeros(X1.shape[1]); w[-1] = -4
    R = np.eye(len(w)) * L2; R[-1, -1] = 1e-6
    for _ in range(40):
        p = 1 / (1 + np.exp(-np.clip(X1 @ w, -30, 30)))
        g = X1.T @ (p - y) + R @ w; H = (X1 * (p * (1 - p))[:, None]).T @ X1 + R
        d = np.linalg.solve(H, g); w -= d
        if abs(d).max() < 1e-6: break
    return w
def fit_list(qs):
    # listwise: the chance that a random draw by exp(score) within one question gives a right chunk; every question counts the same
    w = np.zeros(len(keep)); R = np.eye(len(keep)) * L2 * .05; qs = [q for q in qs if q['y'].sum() > 0]
    for _ in range(60):
        g = R @ w; H = R.copy()
        for q in qs:
            s = q['X'] @ w; p = np.exp(s - s.max()); p /= p.sum(); t = q['y'] / q['y'].sum(); m = p @ q['X']
            g += m - t @ q['X']; H += (q['X'] * p[:, None]).T @ q['X'] - np.outer(m, m)
        d = np.linalg.solve(H, g); w -= d * min(1, 2 / max(1e-9, abs(d).max()))
        if abs(d).max() < 1e-6: break
    return np.append(w, 0)
if '--list' in A: fit = fit_list
def prob(q, w): z = q['X'] @ w[:-1] + w[-1]; return np.exp(z - z.max()) if '--list' in A else 1 / (1 + np.exp(-z))
def pack(q, p, budget, floor=0.0, ratio=0.0, cap=999):
    s = p / (q['tok'] ** ALPHA); o = np.argsort(-s, kind='stable'); used = 0; take = []
    for i in o:
        if len(take) >= cap or p[i] < floor or p[i] < ratio * p.max(): break
        if used + q['tok'][i] > budget: continue
        used += q['tok'][i]; take.append(i)
    return take
def found(q, take): return int((q['over'][take].sum(0) * 2 >= np.array(q['expect'])).sum()) if take else 0
def measure(ps, **kw):
    f = n = g = t = 0
    for q, p in ps:
        k = pack(q, p, 8000, **kw); f += found(q, k); n += len(q['expect']); g += q['good'][k].sum(); t += q['tok'][k].sum()
    return 100 * f / n, 100 * g / max(t, 1), t / len(ps)
def curve(ps): n = sum(len(q['expect']) for q, _ in ps); return [100 * sum(found(q, pack(q, p, c)) for q, p in ps) / n for c in CUTS]
G = sorted({q['repo'] for q in pos}); out = []
for g in G:
    w = fit([q for q in pos + (neg if NEG else []) if q['repo'] != g]); out += [(q, prob(q, w)) for q in pos + neg if q['repo'] == g]
P = [(q, p) for q, p in out if q['expect']]
c = curve(P); W = fit(pos + (neg if NEG else [])); ci = curve([(q, prob(q, W)) for q in pos])
tag = opt('name', f"drop={','.join(drop) or '-'} l2={L2} alpha={ALPHA} neg={NEG}")
if '--brief' not in A: print('setting | left out: ' + ' '.join(f'@{x/1000:g}k' for x in CUTS) + ' mean | per group mean | fitted on all: mean')
print(f"{tag} | {' '.join('%.1f' % x for x in c)} mean {np.mean(c):.1f} | {' '.join(g + ' %.0f' % np.mean(curve([x for x in P if x[0]['repo'] == g])) for g in G)} | {np.mean(ci):.1f}")
if '--ops' in A:
    for kw in [dict(floor=f) for f in (.02, .03, .05, .07, .1, .15, .2, .3)] + [dict(ratio=r) for r in (.05, .1, .15, .2, .3, .4, .5, .7)] + [dict(cap=k) for k in (3, 5, 8, 10, 15)]:
        print('  ', kw, 'left out: recall %.1f precision %.1f tokens %.0f' % measure(P, **kw))
if '--print' in A: print(json.dumps({**{F[i]: round(float(x), 2) for i, x in zip(keep, W)}, 'bias': round(float(W[-1]), 2)}))
